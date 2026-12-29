import { and, count, desc, eq, gte, inArray, isNull, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies, agencyCheckouts, audits, subscriptions, users, websites, type Agency } from "@/db/schema";
import { CREDIT_PACKS } from "./agency-plans";
import { ENDED_SUBSCRIPTION_STATUSES, parseDate, websiteStatusFor, type PaymentSnapshot, type SubscriptionSnapshot } from "./billing";
import { isAutomationStatus, isUuid, LIVE_SUBSCRIPTION_STATUSES, type WebsiteStatus } from "./constants";
import { addTopup, syncMonthlyCredits } from "./credits";
import { getDodo, isCreditPackId, tierForProductId } from "./dodo";
import { paymentIssueEmail, sendEmailSafely } from "./email";

/* Agency subscriptions and credit top-ups: keeps our agencies in step with Dodo. */

export interface AgencySyncResult {
  agencyId: string;
  previousStatus: WebsiteStatus;
  status: WebsiteStatus;
}

/** Whether a Dodo subscription is an agency plan rather than a website's plan. */
export async function isAgencySubscription(sub: Pick<SubscriptionSnapshot, "subscription_id" | "product_id" | "metadata">): Promise<boolean> {
  if (tierForProductId(sub.product_id) || isUuid(sub.metadata?.agency_id)) return true;
  const [row] = await getDb()
    .select({ agencyId: subscriptions.agencyId })
    .from(subscriptions)
    .where(eq(subscriptions.id, sub.subscription_id));
  return Boolean(row?.agencyId);
}

/**
 * Applies the latest state of a Dodo subscription to its agency and client websites. Idempotent and
 * safe to call concurrently. `paid`: a payment for the current period is known to have succeeded,
 * so its monthly credits may be granted. Returns null when the subscription isn't the agency's own.
 */
export async function syncAgencySubscription(
  sub: SubscriptionSnapshot,
  options: { paid: boolean; trustedAgencyId?: string },
): Promise<AgencySyncResult | null> {
  return getDb().transaction(async (tx) => {
    const now = new Date();
    const [existing] = await tx.select().from(subscriptions).where(eq(subscriptions.id, sub.subscription_id));
    // Metadata is set by our server at checkout; the customer can't edit it.
    const metadataId = sub.metadata?.agency_id;
    const agencyId = existing?.agencyId ?? options.trustedAgencyId ?? (isUuid(metadataId) ? metadataId : null);
    const [agency] = agencyId ? await tx.select().from(agencies).where(eq(agencies.id, agencyId)).for("update") : [];

    let link = false;
    if (agency) {
      if (!agency.subscriptionId || agency.subscriptionId === sub.subscription_id) {
        link = true;
      } else {
        // Another subscription takes over only when the current one isn't running (e.g. after cancelling).
        link = !LIVE_SUBSCRIPTION_STATUSES.includes(agency.status) && !ENDED_SUBSCRIPTION_STATUSES.has(sub.status);
      }
    }
    const row = {
      userId: agency?.ownerUserId ?? existing?.userId ?? null,
      agencyId: agency?.id ?? null,
      customerId: sub.customer?.customer_id ?? null,
      productId: sub.product_id ?? null,
      status: sub.status,
      recurringAmount: sub.recurring_pre_tax_amount ?? null,
      currency: sub.currency ?? null,
      nextBillingDate: parseDate(sub.next_billing_date),
      cancelAtPeriodEnd: Boolean(sub.cancel_at_next_billing_date),
      isDuplicate: Boolean(agency) && !link && !ENDED_SUBSCRIPTION_STATUSES.has(sub.status),
      updatedAt: now,
    };
    await tx
      .insert(subscriptions)
      .values({ id: sub.subscription_id, ...row })
      .onConflictDoUpdate({ target: subscriptions.id, set: row });
    if (!agency || !link) {
      console.warn("[agency] subscription isn't an agency's current one", { subscriptionId: sub.subscription_id, agencyId, status: sub.status });
      return null;
    }

    const status = websiteStatusFor(sub.status);
    const tier = tierForProductId(sub.product_id) ?? agency.tier;
    const pendingTier = tierForProductId(sub.scheduled_change?.product_id);
    await tx
      .update(agencies)
      .set({
        subscriptionId: sub.subscription_id,
        status,
        tier,
        pendingTier: pendingTier === tier ? null : pendingTier,
        // A new subscription starts its own billing period, even on the day the old one ended.
        ...(agency.subscriptionId !== sub.subscription_id ? { periodStart: null, periodEnd: null } : {}),
        updatedAt: now,
      })
      .where(eq(agencies.id, agency.id));

    const periodStart = parseDate(sub.previous_billing_date);
    const periodEnd = parseDate(sub.next_billing_date);
    if (options.paid && status === "active" && periodStart && periodEnd) {
      await syncMonthlyCredits(tx, agency.id, { subscriptionId: sub.subscription_id, tier, periodStart, periodEnd });
    }

    // Client websites run while the agency's plan does. Audits that were due start again by themselves.
    await tx
      .update(websites)
      .set({ status, updatedAt: now })
      .where(and(eq(websites.agencyId, agency.id), ne(websites.status, status)));
    if (!isAutomationStatus(status)) {
      // Cancelled before they ran: the worker refunds their credits.
      await tx
        .update(audits)
        .set({ status: "cancelled", finishedAt: now, error: "Subscription is not active" })
        .where(
          and(
            eq(audits.status, "queued"),
            inArray(audits.websiteId, tx.select({ id: websites.id }).from(websites).where(eq(websites.agencyId, agency.id))),
          ),
        );
    }
    if (sub.customer?.customer_id) {
      await tx
        .update(users)
        .set({ dodoCustomerId: sub.customer.customer_id, updatedAt: now })
        .where(and(eq(users.id, agency.ownerUserId), isNull(users.dodoCustomerId)));
    }
    return { agencyId: agency.id, previousStatus: agency.status, status };
  });
}

/** Tells the owner when a failed payment put the agency on hold. Never throws. */
export async function notifyAgencySync(result: AgencySyncResult | null): Promise<void> {
  if (!result || result.status !== "on_hold" || result.previousStatus === "on_hold") return;
  try {
    const [row] = await getDb()
      .select({ name: agencies.name, email: users.email, owner: users.name })
      .from(agencies)
      .innerJoin(users, eq(users.id, agencies.ownerUserId))
      .where(eq(agencies.id, result.agencyId));
    if (row) await sendEmailSafely(paymentIssueEmail(row.email, row.owner, row.name));
  } catch (err) {
    console.error("[agency] failed to send payment issue email", err);
  }
}

/**
 * Applies a successful payment: adds a top-up's credits, or activates or renews the agency's plan.
 * Returns false when the payment has nothing to do with an agency.
 */
export async function syncAgencyPayment(payment: PaymentSnapshot): Promise<boolean> {
  const db = getDb();
  const [checkout] = payment.checkout_session_id
    ? await db.select().from(agencyCheckouts).where(eq(agencyCheckouts.id, payment.checkout_session_id))
    : [];
  const markCompleted = async () => {
    if (checkout) await db.update(agencyCheckouts).set({ completedAt: new Date() }).where(eq(agencyCheckouts.id, checkout.id));
  };

  if (payment.subscription_id) {
    const [known] = await db
      .select({ agencyId: subscriptions.agencyId })
      .from(subscriptions)
      .where(eq(subscriptions.id, payment.subscription_id));
    if (!known?.agencyId && checkout?.kind !== "plan" && !isUuid(payment.metadata?.agency_id)) return false;
    const sub = await getDodo().subscriptions.retrieve(payment.subscription_id);
    await notifyAgencySync(await syncAgencySubscription(sub, { paid: true, trustedAgencyId: checkout?.agencyId }));
    await markCompleted();
    return true;
  }

  // What was sold comes from our own checkout record; its metadata is the fallback.
  const pack = payment.metadata?.credit_pack;
  const agencyId = checkout?.agencyId ?? payment.metadata?.agency_id;
  const amount = checkout?.credits ?? (isCreditPackId(pack) ? CREDIT_PACKS[pack].credits : null);
  if (!amount || !isUuid(agencyId)) return false;
  await addTopup(db, agencyId, amount, payment.payment_id);
  await markCompleted();
  return true;
}

/**
 * Asks Dodo directly about the agency's recent checkouts and subscription, so payments count even
 * when webhooks are delayed or not configured (e.g. in local development).
 */
export async function syncAgencyFromDodo(agency: Agency): Promise<void> {
  const db = getDb();
  const dodo = getDodo();
  const open = await db
    .select({ id: agencyCheckouts.id })
    .from(agencyCheckouts)
    .where(
      and(
        eq(agencyCheckouts.agencyId, agency.id),
        isNull(agencyCheckouts.completedAt),
        gte(agencyCheckouts.createdAt, new Date(Date.now() - 48 * 3_600_000)),
      ),
    )
    .orderBy(desc(agencyCheckouts.createdAt))
    .limit(5);
  for (const { id } of open) {
    const session = await dodo.checkoutSessions.retrieve(id);
    if (!session.payment_id || session.payment_status !== "succeeded") continue;
    const payment = await dodo.payments.retrieve(session.payment_id);
    if (payment.status === "succeeded") await syncAgencyPayment({ ...payment, checkout_session_id: id });
  }

  const [current] = await db.select({ subscriptionId: agencies.subscriptionId }).from(agencies).where(eq(agencies.id, agency.id));
  if (!current?.subscriptionId) return;
  const sub = await dodo.subscriptions.retrieve(current.subscriptionId);
  const started = parseDate(sub.previous_billing_date);
  // A payment from about when the period started proves this period was paid for.
  const payments = started
    ? await dodo.payments.list({
        subscription_id: sub.subscription_id,
        status: "succeeded",
        created_at_gte: new Date(started.getTime() - 3_600_000).toISOString(),
      })
    : null;
  await notifyAgencySync(await syncAgencySubscription(sub, { paid: Boolean(payments?.items.length) }));
}

export async function agencySiteCount(agencyId: string): Promise<number> {
  const [row] = await getDb().select({ n: count() }).from(websites).where(eq(websites.agencyId, agencyId));
  return row.n;
}
