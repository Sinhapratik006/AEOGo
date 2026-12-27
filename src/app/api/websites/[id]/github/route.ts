import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { githubConnections, websites } from "@/db/schema";
import { canUseGithubPullRequests, GITHUB_PLAN_MESSAGE } from "@/lib/plans";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, withApi } from "@/lib/server/api";
import { installationRepos, isRepoName } from "@/lib/server/github-app";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Chooses the repository CrawlSite.si opens fix pull requests on. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/github">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseGithubPullRequests(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", GITHUB_PLAN_MESSAGE);
  const body = await readJsonBody(req);
  if (typeof body.autoPullRequests === "boolean" && body.repo === undefined) {
    // Turns automatic pull requests after each audit on or off.
    await getDb()
      .update(websites)
      .set({ githubAutoPullRequests: body.autoPullRequests, updatedAt: new Date() })
      .where(eq(websites.id, site.id));
    return ok({ autoPullRequests: body.autoPullRequests });
  }
  const repo = str(body.repo, 201);
  if (!isRepoName(repo)) throw new HttpError(400, "VALIDATION_ERROR", "Choose a repository.", { field: "repo" });

  const [conn] = await getDb().select().from(githubConnections).where(eq(githubConnections.userId, user.id));
  if (!conn) throw new HttpError(409, "GITHUB_NOT_CONNECTED", "Connect GitHub first.");
  // Only repos the user's own installations can reach.
  const match = (await installationRepos(conn.installationIds)).find((r) => r.fullName.toLowerCase() === repo.toLowerCase());
  if (!match) throw new HttpError(400, "VALIDATION_ERROR", "CrawlSite.si can't reach that repository. Install the app on it first.", { field: "repo" });

  await getDb()
    .update(websites)
    .set({ githubRepo: match.fullName, githubInstallationId: match.installationId, updatedAt: new Date() })
    .where(eq(websites.id, site.id));
  return ok({ repo: match.fullName });
});

/** Stops opening pull requests for this website. The app stays installed on GitHub until the user removes it. */
export const DELETE = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/github">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  await getDb()
    .update(websites)
    .set({ githubRepo: null, githubInstallationId: null, updatedAt: new Date() })
    .where(eq(websites.id, site.id));
  return ok();
});
