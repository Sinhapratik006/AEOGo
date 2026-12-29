import { isAuditSchedule } from "@/lib/agency-plans";
import { rateLimit } from "@/lib/rate-limit";
import { requireAgency } from "@/lib/server/agency";
import { addClient } from "@/lib/server/agency-clients";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, tooManyRequests, withApi } from "@/lib/server/api";
import { assertPublicWebsite } from "@/lib/server/websites";
import { normalizeWebsiteUrl } from "@/lib/url";

/** Adds a client website to the user's agency and starts its first audit. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const body = await readJsonBody(req);
  const normalized = normalizeWebsiteUrl(str(body.url, 2048));
  if (!normalized.ok) throw new HttpError(400, "VALIDATION_ERROR", normalized.error, { field: "url" });
  const schedule = body.schedule ?? "weekly";
  if (!isAuditSchedule(schedule)) throw new HttpError(400, "VALIDATION_ERROR", "Choose how often to audit.", { field: "schedule" });
  const limit = await rateLimit(`agency-client:${agency.id}`, 60, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  await assertPublicWebsite(normalized, body.skipReachabilityCheck === true);
  const { site, auditId } = await addClient(agency.id, {
    url: normalized.url,
    domain: normalized.domain,
    clientName: str(body.clientName, 100) || null,
    schedule,
  });
  return ok({ websiteId: site.id, auditId }, 201);
});
