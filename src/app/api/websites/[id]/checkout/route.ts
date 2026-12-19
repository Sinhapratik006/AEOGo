import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { cancelFreeSubscription, joinSharedSubscription } from "@/lib/billing";
import { CHECKOUT_ALLOWED_STATUSES } from "@/lib/constants";
import { isFreeWebsite, productIdForPlan } from "@/lib/dodo";
import { automationStartedEmail, sendEmailSafely } from "@/lib/email";
import { isPlanId } from "@/lib/plans";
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
import { createCheckoutForWebsite } from "@/lib/server/checkout";
import { releaseUnstartedFreeTrial } from "@/lib/server/free-trial";
import { getOwnedWebsite } from "@/lib/server/websites";

/**
 * Starts a new checkout for a website that is on Free, unpaid, failed, cancelled or expired,
 * or adds it to a live subscription of the customer's with a free website slot.
 */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/checkout">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  const upgrading = isFreeWebsite(site);
  if (!upgrading && !CHECKOUT_ALLOWED_STATUSES.includes(site.status)) {
    throw new HttpError(409, "ALREADY_SUBSCRIBED", "This website already has an active plan.");
  }

  const body = await readJsonBody(req);
  const plan = isPlanId(body.plan) ? body.plan : site.plan;
  // Only a website that already claimed the free trial can finish Free's checkout.
  if (plan === "free" && (upgrading || site.plan !== "free" || !productIdForPlan("free"))) throw new HttpError(400, "VALIDATION_ERROR", "Choose a paid plan.", { field: "plan" });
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
  const checkoutUrl = await createCheckoutForWebsite(user, site, plan);
  return ok({ checkoutUrl });
});
