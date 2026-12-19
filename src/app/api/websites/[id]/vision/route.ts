import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { parseVision } from "@/lib/aeo/brand-vision";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Saves how the customer wants AI to describe them. It is checked in the next regular audit. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/vision">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  const vision = parseVision(await readJsonBody(req));
  if (!vision.ok) throw new HttpError(400, "VALIDATION_ERROR", vision.error);
  await getDb().update(websites).set({ brandVision: vision.value, updatedAt: new Date() }).where(eq(websites.id, site.id));
  return ok({ vision: vision.value });
});
