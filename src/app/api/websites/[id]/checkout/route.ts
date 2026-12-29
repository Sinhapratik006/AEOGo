import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { enqueueAudit } from "@/lib/audits";
import { websites } from "@/db/schema";
import { cancelFreeSubscription, joinSharedSubscription } from "@/lib/billing";
import { CHECKOUT_ALLOWED_STATUSES, isBillingInterval } from "@/lib/constants";
import { isFreeWebsite } from "@/lib/dodo";
import { automationStartedEmail, sendEmailSafely } from "@/lib/email";
import { billingFor, isPlanForSale, isPlanId, PLANS } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  HttpError,
  ok,
  readJsonBody,
  requireApiUser,
  tooManyRequests,
  withApi,
} from "@/lib/server/api";
import { assertProductAvailable, createCheckoutForWebsite } from "@/lib/server/checkout";
import { findUnstartedFreeWebsite, releaseUnstartedFreeTrial } from "@/lib/server/free-trial";
import { assertNotClientWebsite, getOwnedWebsite } from "@/lib/server/websites";

/**
 * Starts a new checkout for a website that is on Free, unpaid, failed, cancelled or expired,
 * or adds it to a live subscription of the customer's with a free website slot.
 */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/checkout">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  assertNotClientWebsite(site);
  const upgrading = isFreeWebsite(site);
  if (!upgrading && !CHECKOUT_ALLOWED_STATUSES.includes(site.status)) {
    throw new HttpError(409, "ALREADY_SUBSCRIBED", "This website already has an active plan.");
  }

  const body = await readJsonBody(req);
  const plan = isPlanId(body.plan) ? body.plan : site.plan;
  if (plan === "free") {
    // Free has no checkout. A Free website left waiting by an unfinished checkout from
    // before is activated directly; anything else must choose a paid plan.
    const unstarted = await findUnstartedFreeWebsite(getDb(), user.id);
    if (upgrading || site.plan !== "free" || unstarted?.id !== site.id) {
      throw new HttpError(400, "VALIDATION_ERROR", "Choose a paid plan.", { field: "plan" });
    }
    await getDb().transaction(async (tx) => {
      await tx.update(websites).set({ status: "active", checkoutSessionId: null, updatedAt: new Date() }).where(eq(websites.id, site.id));
      await enqueueAudit(tx, site.id, "initial");
    });
    return ok({ websiteId: site.id, status: "active" });
  }
  if (!isPlanForSale(plan)) throw new HttpError(400, "VALIDATION_ERROR", "This plan is no longer sold. Choose another one.", { field: "plan" });
  const interval = billingFor(PLANS[plan], isBillingInterval(body.interval) ? body.interval : "monthly");
  assertProductAvailable(plan, interval);
  const limit = await rateLimit(`checkout:user:${user.id}`, 20, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  // A Free website stays on Free until the payment arrives: the plan unlocks paid features.
  if (!upgrading && plan !== site.plan) {
    await releaseUnstartedFreeTrial(getDb(), user.id, site.id);
    await getDb().update(websites).set({ plan, updatedAt: new Date() }).where(eq(websites.id, site.id));
  }
  if (await getDb().transaction((tx) => joinSharedSubscription(tx, site.id, plan))) {
    if (upgrading && site.subscriptionId) await cancelFreeSubscription(site.subscriptionId);
    await sendEmailSafely(automationStartedEmail(user.email, user.name, site.domain, site.id));
    return ok({ websiteId: site.id, joinedSubscription: true });
  }
  const checkoutUrl = await createCheckoutForWebsite(user, site, plan, interval);
  return ok({ checkoutUrl });
});
