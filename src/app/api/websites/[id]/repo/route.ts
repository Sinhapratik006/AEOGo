import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { repoCommits, websites } from "@/db/schema";
import { DEPLOY_MINUTES } from "@/lib/constants";
import { PLANS } from "@/lib/plans";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";
import { getOwnedWebsite } from "@/lib/server/websites";

type Context = RouteContext<"/api/websites/[id]/repo">;

async function ownedSite(req: Request, ctx: Context) {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  return getOwnedWebsite(user.id, id);
}

/** Creates the webhook secret. Calling it again keeps the existing one, so a working webhook never breaks. */
export const POST = withApi(async (req: Request, ctx: Context) => {
  const site = await ownedSite(req, ctx);
  if (PLANS[site.plan].commitAuditsPerDay === 0) {
    throw new HttpError(403, "PLAN_REQUIRED", "Checks on every commit are included in paid plans.");
  }
  await getDb()
    .update(websites)
    .set({ repoSecret: randomBytes(32).toString("hex"), updatedAt: new Date() })
    .where(and(eq(websites.id, site.id), isNull(websites.repoSecret)));
  return ok();
});

/** Sets how long the website takes to deploy after a push. */
export const PATCH = withApi(async (req: Request, ctx: Context) => {
  const site = await ownedSite(req, ctx);
  const { deployMinutes } = await readJsonBody(req);
  if (typeof deployMinutes !== "number" || !DEPLOY_MINUTES.includes(deployMinutes)) {
    throw new HttpError(400, "VALIDATION_ERROR", "Choose one of the listed times.");
  }
  await getDb().update(websites).set({ repoDeployMinutes: deployMinutes, updatedAt: new Date() }).where(eq(websites.id, site.id));
  return ok({ deployMinutes });
});

/** Disconnects the repo: its webhook stops being accepted and waiting commits are dropped. */
export const DELETE = withApi(async (req: Request, ctx: Context) => {
  const site = await ownedSite(req, ctx);
  await getDb().transaction(async (tx) => {
    await tx.update(websites).set({ repoSecret: null, repoName: null, updatedAt: new Date() }).where(eq(websites.id, site.id));
    await tx.delete(repoCommits).where(and(eq(repoCommits.websiteId, site.id), isNull(repoCommits.auditId)));
  });
  return ok();
});
