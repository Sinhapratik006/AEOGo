import type { Agency } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { requireAgency } from "@/lib/server/agency";
import { assertSameOrigin, ok, readJsonBody, requireApiUser, str, tooManyRequests, withApi } from "@/lib/server/api";
import { addReportDomain, checkReportDomain, removeReportDomain } from "@/lib/server/report-domain";

/** Every request here calls our hosting provider, which limits how often we may. */
async function ownAgency(req: Request): Promise<Agency> {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const limit = await rateLimit(`report-domain:${agency.id}`, 30, 600);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);
  return agency;
}

/** Saves the domain for the agency's client reports. */
export const POST = withApi(async (req: Request) => {
  const agency = await ownAgency(req);
  const body = await readJsonBody(req);
  await addReportDomain(agency, str(body.domain, 300));
  return ok({}, 201);
});

/** Checks the domain's DNS records and connects it when they're right. */
export const PATCH = withApi(async (req: Request) => ok(await checkReportDomain(await ownAgency(req))));

export const DELETE = withApi(async (req: Request) => {
  await removeReportDomain(await ownAgency(req));
  return ok();
});
