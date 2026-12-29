import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { getDb, type Transaction } from "@/db";
import { audits, checkoutSessions, subscriptions, users, websites, type Website } from "@/db/schema";
import { enqueueAudit } from "./audits";
import { AUTOMATION_STATUSES, isUuid, LIVE_SUBSCRIPTION_STATUSES, type PlanId, type WebsiteStatus } from "./constants";
import { getDodo, isFreeWebsite, planForProductId } from "./dodo";
import { automationStartedEmail, paymentIssueEmail, sendEmailSafely } from "./email";
import { isPlanId, PLANS } from "./plans";
import { normalizeWebsiteUrl } from "./url";

/** The subset of a Dodo subscription we rely on. Webhook payloads and API responses both satisfy it. */
export interface SubscriptionSnapshot {
  subscription_id: string;
  status: string;
  product_id: string;
  customer: { customer_id: string; email: string; name?: string | null };
  metadata?: Record<string, string | number | boolean> | null;
  next_billing_date?: string | null;
  previous_billing_date?: string | null;
  scheduled_change?: { product_id: string } | null;
  cancel_at_next_billing_date?: boolean | null;
  recurring_pre_tax_amount?: number | null;
  currency?: string | null;
}

export interface PaymentSnapshot {
  payment_id: string;
  subscription_id?: string | null;
  checkout_session_id?: string | null;
  metadata?: Record<string, string | number | boolean> | null;
}

export interface SyncResult {
  websiteId: string | null;
  linked: boolean;
  duplicate: boolean;
  previousStatus: WebsiteStatus | null;
  status: WebsiteStatus | null;
  /** True the first time automation is switched on for the website, or when it's upgraded from Free. */
  activatedNow: boolean;
  /** The Free subscription an upgrade replaced. It still has to be cancelled at Dodo. */
  replacedFreeSubscriptionId?: string;
}

const WEBSITE_STATUS_BY_SUBSCRIPTION_STATUS: Record<string, WebsiteStatus> = {
  pending: "pending_payment",
  active: "active",
  past_due: "past_due",
  on_hold: "on_hold",
  paused: "paused",
  cancelled: "cancelled",
  expired: "expired",
  failed: "payment_failed",
};

export const ENDED_SUBSCRIPTION_STATUSES = new Set(["cancelled", "expired", "failed"]);

export function websiteStatusFor(subscriptionStatus: string): WebsiteStatus {
  return WEBSITE_STATUS_BY_SUBSCRIPTION_STATUS[subscriptionStatus] ?? "pending_payment";
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Re-creates a website row from checkout metadata (set by our server, not editable by
 * the customer). If the customer has since re-added the same URL, that row is used.
 */
async function restoreRemovedWebsite(
  tx: Transaction,
  websiteId: string,
  sub: SubscriptionSnapshot,
): Promise<Website | undefined> {
  // Nothing was paid for a Free website, so removing it is final.
  if (planForProductId(sub.product_id) === "free") return undefined;
  const userId = sub.metadata?.user_id;
  const rawUrl = sub.metadata?.website_url ?? sub.metadata?.website_domain;
  if (!isUuid(userId) || typeof rawUrl !== "string") return undefined;
  const normalized = normalizeWebsiteUrl(rawUrl);
  if (!normalized.ok) return undefined;
  const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!owner) return undefined;

  const [sameUrl] = await tx
    .select()
    .from(websites)
    .where(and(eq(websites.userId, userId), eq(websites.url, normalized.url)))
    .for("update");
  if (sameUrl) return sameUrl;

  const metadataPlan = sub.metadata?.plan;
  const [restored] = await tx
    .insert(websites)
    .values({
      id: websiteId,
      userId,
      url: normalized.url,
      domain: normalized.domain,
      plan: planForProductId(sub.product_id) ?? (isPlanId(metadataPlan) ? metadataPlan : "starter"),
      status: "pending_payment",
    })
    .onConflictDoNothing()
    .returning();
  if (restored) console.warn("[billing] restored a removed website for a paid subscription", { websiteId });
  return restored;
}

/**
 * Writes a billing-driven update to one website and starts or stops its automation
 * when the status crosses into or out of an automated state. Returns true the
 * first time automation is switched on for the website, or when it leaves Free.
 */
async function applyWebsiteUpdate(
  tx: Transaction,
  website: Website,
  update: Partial<typeof websites.$inferInsert>,
  now: Date,
): Promise<boolean> {
  const next = { ...update };
  const newStatus = next.status ?? website.status;
  const wasAutomated = AUTOMATION_STATUSES.includes(website.status);
  const isAutomated = AUTOMATION_STATUSES.includes(newStatus);

  let activatedNow = false;
  if (isAutomated && isFreeWebsite(website) && next.plan && next.plan !== "free") {
    // Upgraded from Free, which was already automated: audit again with the paid plan's limits.
    next.activatedAt = now;
    next.nextAuditAt = now;
    activatedNow = true;
  } else if (isAutomated && !wasAutomated) {
    if (!website.activatedAt) {
      next.activatedAt = now;
      activatedNow = true;
    }
    if (!website.lastAuditAt) {
      await enqueueAudit(tx, website.id, "initial");
    } else if (!website.nextAuditAt || website.nextAuditAt < now) {
      next.nextAuditAt = now;
    }
  }
  if (!isAutomated) {
    await tx
      .update(audits)
      .set({ status: "cancelled", finishedAt: now, error: "Subscription is not active" })
      .where(and(eq(audits.websiteId, website.id), eq(audits.status, "queued")));
  }

  await tx.update(websites).set(next).where(eq(websites.id, website.id));
  return activatedNow;
}

/**
 * Adds a website to one of the user's live subscriptions on `plan` that still has
 * a free website slot, so it's covered without a second checkout. Returns false
 * when no such subscription exists (the caller then starts a checkout).
 */
export async function joinSharedSubscription(tx: Transaction, websiteId: string, plan: PlanId): Promise<boolean> {
  const capacity = PLANS[plan].maxWebsites;
  if (capacity < 2) return false;

  const [site] = await tx.select().from(websites).where(eq(websites.id, websiteId)).for("update");
  if (!site || site.agencyId || (LIVE_SUBSCRIPTION_STATUSES.includes(site.status) && !isFreeWebsite(site))) return false;

  const candidates = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, site.userId),
        inArray(subscriptions.status, ["active", "past_due"]),
        eq(subscriptions.cancelAtPeriodEnd, false),
        eq(subscriptions.isDuplicate, false),
        isNotNull(subscriptions.websiteId),
      ),
    )
    .orderBy(asc(subscriptions.createdAt));

  for (const candidate of candidates) {
    // Locking the subscription row serializes concurrent joins, so the count below can't go stale.
    await tx.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.id, candidate.id)).for("update");
    const covered = await tx
      .select()
      .from(websites)
      .where(and(eq(websites.subscriptionId, candidate.id), inArray(websites.status, AUTOMATION_STATUSES)))
      .orderBy(asc(websites.createdAt));
    const source = covered[0];
    if (!source || source.plan !== plan || covered.length >= capacity) continue;

    const now = new Date();
    await applyWebsiteUpdate(
      tx,
      site,
      {
        subscriptionId: source.subscriptionId,
        subscriptionStatus: source.subscriptionStatus,
        status: source.status,
        plan,
        productId: source.productId,
        nextBillingDate: source.nextBillingDate,
        cancelAtPeriodEnd: false,
        updatedAt: now,
      },
      now,
    );
    return true;
  }
  return false;
}

/**
 * When the website rides on a subscription that was bought for another of the
 * customer's websites (it fills one of that plan's extra slots), returns that website.
 */
export async function sharedSeatOwner(
  site: Pick<Website, "id" | "subscriptionId">,
): Promise<{ id: string; domain: string } | null> {
  if (!site.subscriptionId) return null;
  const [owner] = await getDb()
    .select({ id: websites.id, domain: websites.domain })
    .from(subscriptions)
    .innerJoin(websites, eq(websites.id, subscriptions.websiteId))
    .where(eq(subscriptions.id, site.subscriptionId));
  return owner && owner.id !== site.id ? owner : null;
}

export async function isSharedSeat(site: Pick<Website, "id" | "subscriptionId">): Promise<boolean> {
  return (await sharedSeatOwner(site)) !== null;
}

/**
 * Applies the latest state of a Dodo subscription to our database. Idempotent and
 * safe to call concurrently (row locks), so it can be driven by webhooks, the
 * post-checkout sync and API responses alike.
 *
 * The subscription is matched to a website by, in order: an existing link, the
 * caller-verified `trustedWebsiteId` (derived from our own checkout session), or
 * the `website_id` metadata we attached to the checkout session.
 */
export async function syncSubscription(
  sub: SubscriptionSnapshot,
  options: { trustedWebsiteId?: string } = {},
): Promise<SyncResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const now = new Date();
    const [existing] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, sub.subscription_id))
      .for("update");

    let candidateId: string | null = existing?.websiteId ?? null;
    let matchedByMetadataOnly = false;
    if (!candidateId) {
      const [linkedWebsite] = await tx
        .select({ id: websites.id })
        .from(websites)
        .where(eq(websites.subscriptionId, sub.subscription_id))
        .limit(1);
      candidateId = linkedWebsite?.id ?? null;
    }
    if (!candidateId && options.trustedWebsiteId) candidateId = options.trustedWebsiteId;
    const metadataWebsiteId = sub.metadata?.website_id;
    if (!candidateId && isUuid(metadataWebsiteId)) {
      candidateId = metadataWebsiteId;
      matchedByMetadataOnly = true;
    }

    let website: Website | undefined;
    if (candidateId) {
      [website] = await tx.select().from(websites).where(eq(websites.id, candidateId)).for("update");
      if (!website && matchedByMetadataOnly && !ENDED_SUBSCRIPTION_STATUSES.has(sub.status)) {
        // Paid for a website that was removed meanwhile: restore it so the payment isn't orphaned.
        website = await restoreRemovedWebsite(tx, candidateId, sub);
      } else if (website && matchedByMetadataOnly) {
        const metadataUserId = sub.metadata?.user_id;
        if (typeof metadataUserId === "string" && metadataUserId !== website.userId) {
          console.warn("[billing] metadata user mismatch, refusing to link", {
            subscriptionId: sub.subscription_id,
            websiteId: website.id,
          });
          website = undefined;
        }
      }
    }

    // A Free website keeps running on Free until an upgrade is actually paid, so
    // pending, failed or ended subscriptions are recorded but never applied to it.
    // The Free subscription the website is running on does apply (e.g. when it's cancelled).
    const runsOnThis =
      website?.subscriptionId === sub.subscription_id && !ENDED_SUBSCRIPTION_STATUSES.has(website.subscriptionStatus ?? "");
    const keepsFree =
      website !== undefined &&
      isFreeWebsite(website) &&
      !runsOnThis &&
      !AUTOMATION_STATUSES.includes(websiteStatusFor(sub.status));
    const isFreeSubscription = planForProductId(sub.product_id) === "free";
    const upgradesFree = website !== undefined && isFreeWebsite(website) && !keepsFree && !isFreeSubscription;

    // An agency's client website is paid for by the agency: its own subscriptions, from before it
    // became a client, no longer control it.
    let link = false;
    if (website && !keepsFree && !website.agencyId) {
      if (upgradesFree || !website.subscriptionId || website.subscriptionId === sub.subscription_id) {
        link = true;
      } else {
        // The website already has another subscription. Replace it only if that one has
        // ended and this one is live (e.g. a resubscription after cancelling).
        const [current] = await tx
          .select({ status: subscriptions.status })
          .from(subscriptions)
          .where(eq(subscriptions.id, website.subscriptionId));
        const currentEnded = !current || ENDED_SUBSCRIPTION_STATUSES.has(current.status);
        link = currentEnded && !ENDED_SUBSCRIPTION_STATUSES.has(sub.status);
      }
    }
    const duplicate = Boolean(website) && !keepsFree && !isFreeSubscription && !link && !ENDED_SUBSCRIPTION_STATUSES.has(sub.status);
    if (duplicate) {
      console.warn("[billing] a second live subscription was paid for one website", {
        subscriptionId: sub.subscription_id,
        websiteId: website?.id,
        linkedSubscriptionId: website?.subscriptionId,
      });
    }

    const row = {
      userId: website?.userId ?? existing?.userId ?? null,
      websiteId: website?.id ?? existing?.websiteId ?? null,
      customerId: sub.customer?.customer_id ?? null,
      productId: sub.product_id ?? null,
      status: sub.status,
      recurringAmount: sub.recurring_pre_tax_amount ?? null,
      currency: sub.currency ?? null,
      nextBillingDate: parseDate(sub.next_billing_date),
      cancelAtPeriodEnd: Boolean(sub.cancel_at_next_billing_date),
      isDuplicate: duplicate,
      updatedAt: now,
    };
    await tx
      .insert(subscriptions)
      .values({ id: sub.subscription_id, ...row })
      .onConflictDoUpdate({ target: subscriptions.id, set: row });

    if (!website) {
      console.warn("[billing] subscription could not be matched to a website yet", {
        subscriptionId: sub.subscription_id,
        status: sub.status,
      });
      return {
        websiteId: null,
        linked: false,
        duplicate: false,
        previousStatus: null,
        status: null,
        activatedNow: false,
      };
    }
    if (!link) {
      return {
        websiteId: website.id,
        linked: false,
        duplicate,
        previousStatus: website.status,
        status: website.status,
        activatedNow: false,
      };
    }

    const newStatus = websiteStatusFor(sub.status);
    const metadataPlan = sub.metadata?.plan;
    const plan =
      planForProductId(sub.product_id) ??
      // Unknown product: what our checkout sold (a Free website keeps its plan until an upgrade is paid).
      (website.plan !== "free" ? website.plan : isPlanId(metadataPlan) ? metadataPlan : "starter");
    const shared: Partial<typeof websites.$inferInsert> = {
      subscriptionId: sub.subscription_id,
      subscriptionStatus: sub.status,
      status: newStatus,
      plan,
      productId: sub.product_id,
      nextBillingDate: parseDate(sub.next_billing_date),
      cancelAtPeriodEnd: Boolean(sub.cancel_at_next_billing_date),
      updatedAt: now,
    };
    const activatedNow = await applyWebsiteUpdate(tx, website, shared, now);

    // Websites sharing this subscription follow its state. If the plan now covers
    // fewer websites (e.g. a downgrade), the most recently added ones are released.
    const extras = await tx
      .select()
      .from(websites)
      .where(and(eq(websites.subscriptionId, sub.subscription_id), ne(websites.id, website.id)))
      .orderBy(asc(websites.createdAt))
      .for("update");
    const capacity = PLANS[plan].maxWebsites;
    for (const [i, extra] of extras.entries()) {
      if (i + 1 < capacity) {
        await applyWebsiteUpdate(tx, extra, shared, now);
      } else {
        await applyWebsiteUpdate(
          tx,
          extra,
          { subscriptionId: null, subscriptionStatus: null, status: "cancelled", cancelAtPeriodEnd: false, updatedAt: now },
          now,
        );
      }
    }

    if (sub.customer?.customer_id) {
      await tx
        .update(users)
        .set({ dodoCustomerId: sub.customer.customer_id, updatedAt: now })
        .where(and(eq(users.id, website.userId), isNull(users.dodoCustomerId)));
    }

    return {
      websiteId: website.id,
      linked: true,
      duplicate: false,
      previousStatus: website.status,
      status: newStatus,
      activatedNow,
      replacedFreeSubscriptionId:
        upgradesFree && website.subscriptionId && website.subscriptionId !== sub.subscription_id
          ? website.subscriptionId
          : undefined,
    };
  });
}

/**
 * Links a payment's subscription to the website it was bought for, using the
 * checkout session we created. Used for `payment.*` webhooks so activation works
 * even when subscription metadata is unavailable.
 */
export async function syncFromPayment(payment: PaymentSnapshot): Promise<SyncResult | null> {
  if (!payment.subscription_id) return null;
  const db = getDb();
  const [known] = await db
    .select({ websiteId: subscriptions.websiteId })
    .from(subscriptions)
    .where(eq(subscriptions.id, payment.subscription_id));
  if (known?.websiteId) return null; // Already linked; subscription events keep it in sync.

  let trustedWebsiteId: string | undefined;
  if (payment.checkout_session_id) {
    const [session] = await db
      .select({ websiteId: checkoutSessions.websiteId })
      .from(checkoutSessions)
      .where(eq(checkoutSessions.id, payment.checkout_session_id));
    trustedWebsiteId = session?.websiteId;
  }
  const sub = await getDodo().subscriptions.retrieve(payment.subscription_id);
  return syncSubscription(sub, { trustedWebsiteId });
}

/**
 * Asks Dodo directly about the website's recent checkout sessions. Lets the
 * post-checkout page activate the subscription even if webhooks are delayed or
 * not configured (e.g. in local development).
 */
export async function syncWebsiteFromCheckout(websiteId: string, subscriptionId?: string): Promise<SyncResult | null> {
  if (subscriptionId) {
    // From the return URL, so only trusted if our checkout created it for this website.
    // A Free checkout takes no money and may have no payment to look up below.
    const sub = await getDodo().subscriptions.retrieve(subscriptionId);
    if (sub.metadata?.website_id === websiteId) return syncSubscription(sub);
  }
  const db = getDb();
  const recent = await db
    .select({ id: checkoutSessions.id })
    .from(checkoutSessions)
    .where(
      and(
        eq(checkoutSessions.websiteId, websiteId),
        gte(checkoutSessions.createdAt, new Date(Date.now() - 48 * 60 * 60 * 1000)),
      ),
    )
    .orderBy(desc(checkoutSessions.createdAt))
    .limit(5);

  const dodo = getDodo();
  for (const session of recent) {
    const status = await dodo.checkoutSessions.retrieve(session.id);
    if (!status.payment_id) continue;
    const payment = await dodo.payments.retrieve(status.payment_id);
    if (!payment.subscription_id) continue;
    const sub = await dodo.subscriptions.retrieve(payment.subscription_id);
    return syncSubscription(sub, { trustedWebsiteId: websiteId });
  }
  return null;
}

/**
 * Ends a Free subscription whose website was upgraded or removed. Never throws: it
 * costs the customer nothing, and later events for it are ignored.
 */
export async function cancelFreeSubscription(subscriptionId: string): Promise<void> {
  try {
    await getDodo().subscriptions.update(subscriptionId, { status: "cancelled" });
  } catch (err) {
    console.error("[billing] could not cancel a replaced Free subscription", { subscriptionId }, (err as Error).message);
  }
}

/** Finishes a sync: ends a replaced Free subscription and sends lifecycle emails. Never throws. */
export async function notifyAfterSync(result: SyncResult | null): Promise<void> {
  if (result?.replacedFreeSubscriptionId) await cancelFreeSubscription(result.replacedFreeSubscriptionId);
  if (!result?.websiteId || !result.linked) return;
  const enteredOnHold = result.status === "on_hold" && result.previousStatus !== "on_hold";
  if (!result.activatedNow && !enteredOnHold) return;
  try {
    const db = getDb();
    const [row] = await db
      .select({ domain: websites.domain, email: users.email, name: users.name })
      .from(websites)
      .innerJoin(users, eq(users.id, websites.userId))
      .where(eq(websites.id, result.websiteId));
    if (!row) return;
    if (result.activatedNow) {
      await sendEmailSafely(automationStartedEmail(row.email, row.name, row.domain, result.websiteId));
    }
    if (enteredOnHold) {
      await sendEmailSafely(paymentIssueEmail(row.email, row.name, row.domain));
    }
  } catch (err) {
    console.error("[billing] failed to send lifecycle email", err);
  }
}
