import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { isSharedSeat } from "@/lib/billing";
import { LIVE_SUBSCRIPTION_STATUSES } from "@/lib/constants";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";
import { getOwnedWebsite, websiteStatusPayload } from "@/lib/server/websites";

export const GET = withApi(async (_req: Request, ctx: RouteContext<"/api/websites/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  return ok(await websiteStatusPayload(site));
});

/** Turns progress emails on or off. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  const { reportEmails } = await readJsonBody(req);
  if (typeof reportEmails !== "boolean") throw new HttpError(400, "VALIDATION_ERROR", "reportEmails must be true or false.");
  await getDb().update(websites).set({ reportEmails, updatedAt: new Date() }).where(eq(websites.id, site.id));
  return ok({ reportEmails });
});

export const DELETE = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  // The Free plan has no Dodo subscription, so a free site can be removed even
  // though its status is "active". So can a site filling an extra slot of another
  // site's subscription (removing it frees the slot). Other paid sites must be cancelled first.
  if (site.plan !== "free" && LIVE_SUBSCRIPTION_STATUSES.includes(site.status) && !(await isSharedSeat(site))) {
    throw new HttpError(409, "HAS_ACTIVE_SUBSCRIPTION", "Cancel the subscription before removing this website.");
  }
  await getDb().delete(websites).where(eq(websites.id, site.id));
  return ok();
});
