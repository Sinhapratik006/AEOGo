import { syncAgencySubscription } from "@/lib/agency-billing";
import { LIVE_SUBSCRIPTION_STATUSES } from "@/lib/constants";
import { getDodo } from "@/lib/dodo";
import { requireAgency } from "@/lib/server/agency";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";

/** Cancels the agency's plan at the end of the billing period ({ resume: true } undoes it). */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  if (!agency.subscriptionId || !LIVE_SUBSCRIPTION_STATUSES.includes(agency.status)) {
    throw new HttpError(409, "NO_ACTIVE_SUBSCRIPTION", "Your agency doesn't have an active plan.");
  }
  const cancel = (await readJsonBody(req)).resume !== true;
  const updated = await getDodo().subscriptions.update(agency.subscriptionId, { cancel_at_next_billing_date: cancel });
  await syncAgencySubscription(updated, { paid: false });
  return ok({ cancelAtPeriodEnd: cancel });
});
