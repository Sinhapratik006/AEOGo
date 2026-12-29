import { isAuditSchedule } from "@/lib/agency-plans";
import { updateClient } from "@/lib/server/agency-clients";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, withApi } from "@/lib/server/api";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Changes a client's name or audit schedule. Clients are removed with DELETE /api/websites/[id]. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/agency/clients/[id]">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!site.agencyId) throw new HttpError(404, "NOT_FOUND", "Client website not found.");
  const { clientName, schedule } = await readJsonBody(req);
  if (schedule !== undefined && !isAuditSchedule(schedule)) {
    throw new HttpError(400, "VALIDATION_ERROR", "Choose how often to audit.", { field: "schedule" });
  }
  if (clientName !== undefined && typeof clientName !== "string") {
    throw new HttpError(400, "VALIDATION_ERROR", "Enter a name.", { field: "clientName" });
  }
  await updateClient(site, { schedule, clientName: clientName === undefined ? undefined : str(clientName, 100) || null });
  return ok();
});
