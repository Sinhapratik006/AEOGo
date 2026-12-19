import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { enqueueAudit } from "@/lib/audits";
import { cancelFreeSubscription, joinSharedSubscription } from "@/lib/billing";
import { LIVE_SUBSCRIPTION_STATUSES } from "@/lib/constants";
import { isFreeWebsite, productIdForPlan } from "@/lib/dodo";
import { automationStartedEmail, sendEmailSafely } from "@/lib/email";
import { ConfigError } from "@/lib/env";
import { checkPublicHostname, safeFetch } from "@/lib/net/safe-fetch";
import { isPlanId } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  HttpError,
  ok,
  readJsonBody,
  requireApiUser,
  str,
  tooManyRequests,
  withApi,
} from "@/lib/server/api";
import { createCheckoutForWebsite } from "@/lib/server/checkout";
import { claimFreeTrial, findUnstartedFreeWebsite, releaseUnstartedFreeTrial, FREE_TRIAL_USED_CODE, FREE_TRIAL_USED_MESSAGE } from "@/lib/server/free-trial";
import { normalizeWebsiteUrl } from "@/lib/url";

export const GET = withApi(async () => {
  const user = await requireApiUser();
  const rows = await getDb()
    .select({
      id: websites.id,
      url: websites.url,
      domain: websites.domain,
      plan: websites.plan,
      status: websites.status,
      latestScore: websites.latestScore,
      lastAuditAt: websites.lastAuditAt,
      nextAuditAt: websites.nextAuditAt,
      cancelAtPeriodEnd: websites.cancelAtPeriodEnd,
    })
    .from(websites)
    .where(eq(websites.userId, user.id))
    .orderBy(desc(websites.createdAt));
  return ok({ websites: rows });
});

async function reachabilityProblem(url: string): Promise<string | null> {
  try {
    const res = await safeFetch(`${url}/`, { timeoutMs: 10_000, maxBytes: 256 * 1024 });
    return res.status >= 500 ? `the server responded with HTTP ${res.status}` : null;
  } catch (err) {
    return (err as Error).message;
  }
}

/** Adds a website (or reuses the customer's existing entry for it) and starts a Dodo checkout. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const body = await readJsonBody(req);

  const plan = body.plan;
  if (!isPlanId(plan)) throw new HttpError(400, "VALIDATION_ERROR", "Choose a plan.", { field: "plan" });
  const normalized = normalizeWebsiteUrl(str(body.url, 2048));
  if (!normalized.ok) throw new HttpError(400, "VALIDATION_ERROR", normalized.error, { field: "url" });

  const isFree = plan === "free";
  // Free goes through Dodo's checkout when it has a product there.
  const needsCheckout = !isFree || productIdForPlan("free") !== null;
  if (needsCheckout) {
    if (!productIdForPlan(plan)) throw new ConfigError(`DODO_PRODUCT_ID_${plan.toUpperCase()} is not set`);

    const limit = await rateLimit(`checkout:user:${user.id}`, 20, 60 * 60);
    if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);
  }

  const host = await checkPublicHostname(normalized.domain);
  if (!host.ok) {
    throw host.reason === "not_found"
      ? new HttpError(422, "DOMAIN_NOT_FOUND", `We couldn't find ${normalized.domain}. Check the spelling and try again.`, {
          field: "url",
        })
      : new HttpError(422, "DOMAIN_NOT_ALLOWED", `${normalized.domain} doesn't point to a public website.`, { field: "url" });
  }
  if (body.skipReachabilityCheck !== true) {
    const problem = await reachabilityProblem(normalized.url);
    if (problem) {
      throw new HttpError(
        422,
        "UNREACHABLE",
        `We couldn't load ${normalized.url} (${problem}). If your site is online, you can continue anyway.`,
        { field: "url" },
      );
    }
  }

  const db = getDb();

  if (isFree) {
    // One lifetime free trial per user: the claim and the website insert happen
    // in one transaction. Concurrent claims serialize on the users row (the
    // claim UPDATE only matches while free_trial_used is false), and if the
    // insert fails the transaction rolls the claim back, so a claim is never
    // burned without a website.
    const site = await db.transaction(async (tx) => {
      // Trial claim first: a user whose trial is already used gets the
      // user-facing FREE_TRIAL_USED error even while they still have a free
      // website; the subsequent free-website check rolls the claim back if it
      // throws, so an unused trial stays unused.
      if (!(await claimFreeTrial(tx, user.id))) {
        // Claimed by a checkout that was never completed: start over with this address.
        const unstarted = await findUnstartedFreeWebsite(tx, user.id);
        if (!unstarted) throw new HttpError(409, FREE_TRIAL_USED_CODE, FREE_TRIAL_USED_MESSAGE);
        if (unstarted.url !== normalized.url) await tx.delete(websites).where(eq(websites.id, unstarted.id));
      }
      const freeSites = await tx
        .select({ plan: websites.plan, url: websites.url })
        .from(websites)
        .where(eq(websites.userId, user.id));
      if (freeSites.some((s) => s.plan === "free" && s.url !== normalized.url)) {
        throw new HttpError(
          409,
          "FREE_TIER_LIMIT",
          "The free plan is limited to one website. Upgrade to Starter to add more websites.",
        );
      }
      const status = needsCheckout ? "pending_payment" : "active";
      const [existing] = await tx
        .select()
        .from(websites)
        .where(and(eq(websites.userId, user.id), eq(websites.url, normalized.url)))
        .for("update");
      if (existing && LIVE_SUBSCRIPTION_STATUSES.includes(existing.status)) {
        throw new HttpError(409, "ALREADY_SUBSCRIBED", `${existing.domain} already has an active plan.`, {
          websiteId: existing.id,
        });
      }
      const [site] = await tx
        .insert(websites)
        .values({
          userId: user.id,
          url: normalized.url,
          domain: normalized.domain,
          plan,
          // Without a Dodo product, Free sites activate immediately.
          status,
        })
        // The website may exist from a checkout that was never paid or a plan that ended: move it to Free.
        .onConflictDoUpdate({
          target: [websites.userId, websites.url],
          set: {
            plan,
            status,
            subscriptionId: null,
            subscriptionStatus: null,
            productId: null,
            nextBillingDate: null,
            cancelAtPeriodEnd: false,
            updatedAt: new Date(),
          },
        })
        .returning();
      // Nothing else starts the first audit when there is no checkout.
      if (!needsCheckout) await enqueueAudit(tx, site.id, "initial");
      return site;
    });
    if (!needsCheckout) return ok({ websiteId: site.id, status: site.status }, 201);
    return ok({ websiteId: site.id, checkoutUrl: await createCheckoutForWebsite(user, site, "free") }, 201);
  }

  const [site] = await db
    .insert(websites)
    .values({
      userId: user.id,
      url: normalized.url,
      domain: normalized.domain,
      plan,
      // Paid sites wait for checkout; the subscription webhook flips the status.
      status: "pending_payment",
    })
    .onConflictDoUpdate({ target: [websites.userId, websites.url], set: { updatedAt: new Date() } })
    .returning();

  const upgrading = isFreeWebsite(site);
  if (!upgrading && LIVE_SUBSCRIPTION_STATUSES.includes(site.status)) {
    throw new HttpError(409, "ALREADY_SUBSCRIBED", `${site.domain} already has an active plan.`, { websiteId: site.id });
  }
  // A Free website stays on Free until the payment arrives.
  if (!upgrading && site.plan !== plan) {
    await releaseUnstartedFreeTrial(db, user.id, site.id);
    await db.update(websites).set({ plan, updatedAt: new Date() }).where(eq(websites.id, site.id));
  }

  // Growth and Pro cover several websites: use a free slot on a plan the customer already pays for.
  if (await db.transaction((tx) => joinSharedSubscription(tx, site.id, plan))) {
    if (upgrading && site.subscriptionId) await cancelFreeSubscription(site.subscriptionId);
    await sendEmailSafely(automationStartedEmail(user.email, user.name, site.domain, site.id));
    return ok({ websiteId: site.id, status: "active", joinedSubscription: true }, 201);
  }

  const checkoutUrl = await createCheckoutForWebsite(user, site, plan);
  return ok({ websiteId: site.id, checkoutUrl }, 201);
});
