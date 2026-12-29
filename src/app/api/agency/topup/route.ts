import { isAutomationStatus } from "@/lib/constants";
import { isCreditPackId } from "@/lib/dodo";
import { rateLimit } from "@/lib/rate-limit";
import { createAgencyCheckout, requireAgency } from "@/lib/server/agency";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, tooManyRequests, withApi } from "@/lib/server/api";

/** Starts a checkout for extra credits. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const { pack } = await readJsonBody(req);
  if (!isCreditPackId(pack)) throw new HttpError(400, "VALIDATION_ERROR", "Choose a credit pack.", { field: "pack" });
  // Credits can't be used without a running plan, so don't sell them.
  if (!isAutomationStatus(agency.status)) throw new HttpError(409, "AGENCY_NOT_ACTIVE", "Your agency plan isn't active. Renew it first.");
  const limit = await rateLimit(`checkout:user:${user.id}`, 20, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);
  return ok({ checkoutUrl: await createAgencyCheckout(user, agency, { pack }) }, 201);
});
