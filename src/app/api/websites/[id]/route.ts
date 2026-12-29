import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { cancelFreeSubscription, isSharedSeat } from "@/lib/billing";
import { LIVE_SUBSCRIPTION_STATUSES } from "@/lib/constants";
import { isFreeWebsite } from "@/lib/dodo";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";
import { removeClient } from "@/lib/server/agency-clients";
import { releaseUnstartedFreeTrial } from "@/lib/server/free-trial";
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
  if (site.agencyId) {
    await removeClient(site);
    return ok();
  }
  // Nothing is paid for a free site, so it can be removed even though its
  // status is "active". So can a site filling an extra slot of another
  // site's subscription (removing it frees the slot). Other paid sites must be cancelled first.
  if (site.plan !== "free" && LIVE_SUBSCRIPTION_STATUSES.includes(site.status) && !(await isSharedSeat(site))) {
    throw new HttpError(409, "HAS_ACTIVE_SUBSCRIPTION", "Cancel the subscription before removing this website.");
  }
  await releaseUnstartedFreeTrial(getDb(), user.id, site.id);
  await getDb().delete(websites).where(eq(websites.id, site.id));
  if (site.subscriptionId && isFreeWebsite(site)) await cancelFreeSubscription(site.subscriptionId);
  return ok();
});
