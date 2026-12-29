import { syncAgencySubscription } from "@/lib/agency-billing";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { isAgencyTierId } from "@/lib/constants";
import { getDodo, productIdForTier } from "@/lib/dodo";
import { rateLimit } from "@/lib/rate-limit";
import { assertSitesFit, requireAgency, requireProduct } from "@/lib/server/agency";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, tooManyRequests, withApi } from "@/lib/server/api";

/**
 * Changes the agency's plan. An upgrade is charged now and starts a new billing month with the full
 * credits, less the unused part of the old plan's price. A downgrade waits for the next renewal.
 * Choosing the current plan again undoes a waiting downgrade.
 */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const { tier } = await readJsonBody(req);
  if (!isAgencyTierId(tier)) throw new HttpError(400, "VALIDATION_ERROR", "Choose a plan.", { field: "tier" });
  if (agency.status !== "active" || !agency.subscriptionId) {
    throw new HttpError(409, "AGENCY_NOT_ACTIVE", "You can change plans once your agency plan is active and paid.");
  }
  if (tier === (agency.pendingTier ?? agency.tier)) throw new HttpError(409, "SAME_PLAN", "That's already your plan.");
  const productId = requireProduct(productIdForTier(tier));
  const limit = await rateLimit(`agency-plan:${agency.id}`, 10, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  const { subscriptions } = getDodo();
  const upgrade = AGENCY_TIERS[tier].priceMonthly > AGENCY_TIERS[agency.tier].priceMonthly;
  if (tier === agency.tier) {
    await subscriptions.cancelChangePlan(agency.subscriptionId);
  } else {
    if (!upgrade) await assertSitesFit(agency.id, tier);
    await subscriptions.changePlan(agency.subscriptionId, {
      product_id: productId,
      quantity: 1,
      proration_billing_mode: upgrade ? "prorated_immediately" : "do_not_bill",
      effective_at: upgrade ? "immediately" : "next_billing_date",
      on_payment_failure: "prevent_change",
      ...(agency.pendingTier ? { cancel_scheduled_change_plan: true } : {}),
    });
  }
  // Credits for an upgrade follow when Dodo confirms the payment.
  await syncAgencySubscription(await subscriptions.retrieve(agency.subscriptionId), { paid: false });
  return ok({ effective: upgrade ? "now" : "renewal" });
});
