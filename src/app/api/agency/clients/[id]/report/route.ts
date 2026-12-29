import type { Website } from "@/db/schema";
import { assertSameOrigin, HttpError, ok, requireApiUser, withApi } from "@/lib/server/api";
import { createReportLink, revokeReportLink } from "@/lib/server/reports";
import { getOwnedWebsite } from "@/lib/server/websites";

type Context = RouteContext<"/api/agency/clients/[id]/report">;

async function ownedClient(req: Request, ctx: Context): Promise<Website> {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const site = await getOwnedWebsite(user.id, (await ctx.params).id);
  if (!site.agencyId) throw new HttpError(404, "NOT_FOUND", "Client website not found.");
  return site;
}

/** Creates the client's private report link, or returns the current one. */
export const POST = withApi(async (req: Request, ctx: Context) => {
  const site = await ownedClient(req, ctx);
  return ok({ url: await createReportLink(site.id) }, 201);
});

/** Turns the client's report link off. */
export const DELETE = withApi(async (req: Request, ctx: Context) => {
  const site = await ownedClient(req, ctx);
  await revokeReportLink(site.id);
  return ok();
});
