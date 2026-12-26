import { eq } from "drizzle-orm";
import Link from "next/link";
import { DisconnectRepoButton, OpenPullRequestButton, RepoPicker } from "@/components/dashboard/github-actions";
import { Badge, buttonClasses, Card, Notice } from "@/components/ui";
import { getDb } from "@/db";
import { githubConnections, type Website } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { canUseGithubPullRequests } from "@/lib/plans";
import { githubAppConfig, installationRepos, type RepoOption } from "@/lib/server/github-app";
import { listPullRequests, pendingFixes, syncPullRequests } from "@/lib/server/github-pr";

const ERRORS: Record<string, string> = {
  not_configured: "GitHub isn't set up on this server yet.",
  state: "That GitHub sign-in link expired or didn't match. Please try again.",
  denied: "GitHub access wasn't granted.",
  signin: "GitHub sign-in failed. Please try again.",
  github: "GitHub didn't respond as expected. Please try again in a moment.",
};

const STATE_TONE = { open: "blue", merged: "green", closed: "gray" } as const;

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-5 w-5 fill-current text-ink-900">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** "Apply fixes with a GitHub pull request", at the top of the All fixes tab. */
export async function GithubCard({
  site,
  userId,
  isAdmin,
  query,
}: {
  site: Website;
  userId: string;
  isAdmin: boolean;
  query: { github?: string; github_error?: string; change_repo?: string };
}) {
  const configured = githubAppConfig() !== null;
  // Customers never see a feature the server can't run; admins see why.
  if (!configured && !isAdmin) return null;
  const allowed = canUseGithubPullRequests(site.plan, isAdmin);
  const connectHref = `/api/github/connect?website=${site.id}`;

  const header = (
    <div className="flex items-start gap-3">
      <GithubMark />
      <div>
        <h2 className="font-semibold text-ink-900">Apply fixes with a GitHub pull request</h2>
        <p className="mt-1 text-sm text-ink-600">
          Connect the repository behind {site.domain} and CrawlSite.si opens a pull request with the changes. Your
          developer reviews it and clicks merge. Nothing changes until they do.
        </p>
      </div>
    </div>
  );

  if (!configured) {
    return (
      <Card className="space-y-4 p-5">
        {header}
        <Notice tone="amber" title="Admin: the GitHub App isn't configured">
          Set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_PRIVATE_KEY.
          Customers don&apos;t see this card until you do.
        </Notice>
      </Card>
    );
  }

  if (!allowed) {
    return (
      <Card className="space-y-4 p-5">
        {header}
        <p className="text-sm text-ink-600">
          Included in the Starter, Growth and Pro plans.{" "}
          <Link href="/pricing" className="font-medium text-aurora-600 hover:underline">
            Compare plans
          </Link>
        </p>
      </Card>
    );
  }

  const [conn] = await getDb().select().from(githubConnections).where(eq(githubConnections.userId, userId));
  const error = query.github_error ? (ERRORS[query.github_error] ?? ERRORS.github) : null;

  let body;
  if (!conn) {
    body = (
      <a href={connectHref} className={buttonClasses("primary")}>
        Connect GitHub
      </a>
    );
  } else if (!site.githubRepo || query.change_repo === "1") {
    let repos: RepoOption[] = [];
    let reposError = false;
    try {
      repos = await installationRepos(conn.installationIds);
    } catch {
      reposError = true;
    }
    body = (
      <div className="space-y-3">
        <p className="text-sm text-ink-600">
          Signed in to GitHub as <span className="font-medium text-ink-900">{conn.githubLogin}</span>.
        </p>
        {reposError ? (
          <p className="text-sm text-rose-600">Couldn&apos;t load your repositories from GitHub. Refresh to try again.</p>
        ) : repos.length ? (
          <RepoPicker websiteId={site.id} repos={repos} current={site.githubRepo} />
        ) : (
          <p className="text-sm text-ink-600">The CrawlSite.si app isn&apos;t installed on any repository yet.</p>
        )}
        <p className="text-sm text-ink-500">
          Repository not listed?{" "}
          <a href={`${connectHref}&install=1`} className="font-medium text-aurora-600 hover:underline">
            Install the app on it
          </a>
          {site.githubRepo && (
            <>
              {" "}
              or{" "}
              <Link href={`/dashboard/websites/${site.id}?tab=fixes`} className="font-medium text-aurora-600 hover:underline">
                keep {site.githubRepo}
              </Link>
            </>
          )}
          .
        </p>
      </div>
    );
  } else {
    const [fixes, prs] = await Promise.all([pendingFixes(site.id), listPullRequests(site.id).then((list) => syncPullRequests(site, list))]);
    const open = prs.find((p) => p.state === "open");
    body = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
          <span>
            Repository:{" "}
            <a href={`https://github.com/${site.githubRepo}`} target="_blank" rel="noopener noreferrer" className="font-medium text-ink-900 hover:underline">
              {site.githubRepo}
            </a>
          </span>
          <Link href={`/dashboard/websites/${site.id}?tab=fixes&change_repo=1`} className="text-ink-500 hover:text-ink-800">
            Change
          </Link>
          <DisconnectRepoButton websiteId={site.id} />
        </div>
        {open ? (
          <p className="text-sm text-ink-700">
            Pull request{" "}
            <a href={open.url} target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
              #{open.number}
            </a>{" "}
            is waiting for review. Once it&apos;s merged, its fixes are marked as applied here, and you can open the next one.
          </p>
        ) : (
          <OpenPullRequestButton websiteId={site.id} fixCount={fixes.length} />
        )}
        <p className="text-xs text-ink-500">
          Titles, descriptions, robots.txt, llms.txt and homepage schema are changed in the code when we can find exactly
          where they live. Anything we can&apos;t place safely, like new page content, is listed in the pull request for your
          developer.
        </p>
        {prs.length > 0 && (
          <ul className="divide-y divide-ink-100 rounded-lg ring-1 ring-ink-200">
            {prs.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
                  #{p.number} · {p.changed} change{p.changed === 1 ? "" : "s"}
                  {p.manual ? `, ${p.manual} by hand` : ""}
                </a>
                <span className="flex items-center gap-2 text-xs text-ink-500">
                  {formatDate(p.createdAt)}
                  <Badge tone={STATE_TONE[p.state]}>{p.state}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <Card className="space-y-4 p-5">
      {header}
      {query.github === "connected" && !error && <Notice tone="green" title="GitHub connected" />}
      {error && <Notice tone="red" title={error} />}
      {body}
    </Card>
  );
}
