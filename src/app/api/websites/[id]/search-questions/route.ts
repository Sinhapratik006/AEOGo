import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { canUseSeoAnalytics, SEO_ANALYTICS_PLAN_MESSAGE } from "@/lib/plans";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, withApi } from "@/lib/server/api";
import { listProperties, SearchConsoleError } from "@/lib/server/search-console";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Chooses the Search Console property this website's questions come from. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/search-questions">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseSeoAnalytics(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", SEO_ANALYTICS_PLAN_MESSAGE);
  const property = str((await readJsonBody(req)).property, 300);
  if (!property) throw new HttpError(400, "VALIDATION_ERROR", "Choose a Search Console property.", { field: "property" });

  let available: string[];
  try {
    available = await listProperties(user.id);
  } catch (err) {
    if (err instanceof SearchConsoleError) throw new HttpError(409, "SEARCH_CONSOLE", err.message, { reconnect: err.reconnect });
    throw err;
  }
  if (!available.includes(property)) {
    throw new HttpError(400, "VALIDATION_ERROR", "The connected Google account can't read that property.", { field: "property" });
  }
  await getDb().update(websites).set({ searchConsoleProperty: property, updatedAt: new Date() }).where(eq(websites.id, site.id));
  return ok({ property });
});
