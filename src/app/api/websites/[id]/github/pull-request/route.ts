import { canUseGithubPullRequests, GITHUB_PLAN_MESSAGE } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, HttpError, ok, requireApiUser, tooManyRequests, withApi } from "@/lib/server/api";
import { GithubError } from "@/lib/server/github-app";
import { listPullRequests, openFixPullRequest, syncPullRequests } from "@/lib/server/github-pr";
import { getOwnedWebsite } from "@/lib/server/websites";

// Downloading the repo and AI placement of page content can take a while.
export const maxDuration = 300;

/** Opens a pull request with the website's current fixes. */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/github/pull-request">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseGithubPullRequests(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", GITHUB_PLAN_MESSAGE);
  if (!site.githubRepo) throw new HttpError(409, "GITHUB_NOT_CONNECTED", "Choose a repository first.");

  // One open pull request at a time, so they never conflict with each other.
  const open = (await syncPullRequests(site, await listPullRequests(site.id))).find((p) => p.state === "open");
  if (open) throw new HttpError(409, "PULL_REQUEST_OPEN", `Pull request #${open.number} is still open. Merge or close it first.`, { url: open.url });

  const limit = await rateLimit(`github-pr:${site.id}`, user.isAdmin ? 50 : 10, 86_400);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds, "You've opened a lot of pull requests today. Please try again tomorrow.");

  try {
    const result = await openFixPullRequest(site);
    const manualItems = result.outcomes
      .filter((o) => o.status === "manual")
      .map((o) => ({ field: o.draft.field, url: o.draft.url, reason: o.reason }));
    const manual = manualItems.length;
    if (!result.opened) {
      return ok({
        opened: false,
        manual,
        manualItems,
        message:
          "No pull request was opened: none of these fixes could be placed in your code safely, and GitHub needs at least one changed file.",
      });
    }
    return ok({ opened: true, url: result.pr.url, number: result.pr.number, changed: result.pr.changed, manual, manualItems }, 201);
  } catch (err) {
    if (err instanceof GithubError) throw new HttpError(err.status === 503 ? 503 : 502, "GITHUB_ERROR", err.message);
    throw err;
  }
});
