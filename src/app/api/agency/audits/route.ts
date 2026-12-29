import { rateLimit } from "@/lib/rate-limit";
import { requireAgency } from "@/lib/server/agency";
import { auditAllClients } from "@/lib/server/agency-clients";
import { assertSameOrigin, ok, requireApiUser, tooManyRequests, withApi } from "@/lib/server/api";

/** Starts an audit for every client website that isn't being audited already. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const limit = await rateLimit(`agency-audit-all:${agency.id}`, 10, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);
  return ok(await auditAllClients(agency), 202);
});
