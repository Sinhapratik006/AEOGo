import { formatDate } from "@/lib/format";
import { canUseGithubPullRequests, GITHUB_PLAN_MESSAGE, githubLimits } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, HttpError, ok, requireApiUser, tooManyRequests, withApi } from "@/lib/server/api";
import { listPullRequests, pendingFixes, pullRequestUsage, queuePullRequest, syncPullRequests } from "@/lib/server/github-pr";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Queues a pull request with the website's current fixes. The worker prepares and opens it as crawlsite-si[bot]. */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/github/pull-request">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseGithubPullRequests(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", GITHUB_PLAN_MESSAGE);
  if (!site.githubRepo || !site.githubInstallationId) throw new HttpError(409, "GITHUB_NOT_CONNECTED", "Choose a repository first.");

  // One at a time, so pull requests never conflict with each other.
  const prs = await syncPullRequests(site, await listPullRequests(site.id));
  const busy = prs.find((p) => p.state === "queued" || p.state === "running");
  if (busy) throw new HttpError(409, "PULL_REQUEST_BUSY", "crawlsite-si[bot] is already preparing a pull request for this website.");
  const open = prs.find((p) => p.state === "open");
  if (open) throw new HttpError(409, "PULL_REQUEST_OPEN", `Pull request #${open.number} is still open. Merge or close it first.`, { url: open.url });
  if ((await pendingFixes(site.id)).length === 0)
    throw new HttpError(409, "NO_FIXES", "There are no new fixes to send. Run an audit to get fresh ones.");

  const { perMonth } = githubLimits(site.plan, user.isAdmin);
  const usage = await pullRequestUsage(site.id);
  // Credits, not a monthly allowance, limit an agency's client websites.
  if (!site.agencyId && usage.used >= perMonth) {
    throw new HttpError(
      429,
      "PULL_REQUEST_LIMIT",
      `Your plan includes ${perMonth} pull request${perMonth === 1 ? "" : "s"} a month for this website, and you've used them.` +
        (usage.nextAt ? ` The next one is available on ${formatDate(usage.nextAt)}.` : "") +
        " Upgrade for more.",
    );
  }

  // Safety net against rapid repeats, on top of the monthly allowance.
  const limit = await rateLimit(`github-pr:${site.id}`, user.isAdmin ? 50 : 10, 86_400);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds, "You've opened a lot of pull requests today. Please try again tomorrow.");

  const job = await queuePullRequest(site);
  return ok({ queued: true, id: job.id }, 202);
});
