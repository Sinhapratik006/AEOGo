import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  AutoPullRequestSwitch,
  DisconnectGithubButton,
  DisconnectRepoButton,
  OpenPullRequestButton,
  RepoPicker,
} from "@/components/dashboard/github-actions";
import { AutoRefresh } from "@/components/dashboard/auto-refresh";
import { RepoConnection } from "@/components/dashboard/repo-connection";
import { Spinner } from "@/components/form";
import { Badge, buttonClasses, Card, cn, EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { getDb } from "@/db";
import { audits, githubConnections, repoCommits, websites, type GithubConnection, type Website } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { formatDate, formatDateTime } from "@/lib/format";
import { CREDIT_COSTS } from "@/lib/agency-plans";
import { canUseGithubPullRequests, githubLimits, PAID_PLAN_NAMES, PLANS } from "@/lib/plans";
import { requireUser } from "@/lib/server/auth";
import { GITHUB_SECTION, githubAppConfig, GithubError, installationRepos, type RepoOption } from "@/lib/server/github-app";
import { listPullRequests, pendingFixes, pullRequestUsage, syncPullRequests } from "@/lib/server/github-pr";

export const metadata: Metadata = { title: "GitHub" };

const ERRORS: Record<string, string> = {
  not_configured: "GitHub isn't set up on this server yet.",
  state: "That GitHub sign-in link expired or didn't match. Please try again.",
  denied: "GitHub access wasn't granted.",
  signin: "GitHub sign-in failed. Please try again.",
  github: "GitHub didn't respond as expected. Please try again in a moment.",
};

const STATE_TONE = {
  queued: "gray",
  running: "blue",
  open: "blue",
  merged: "green",
  closed: "gray",
  failed: "red",
  empty: "amber",
} as const;

const FIELD_LABEL: Record<string, string> = {
  title: "Title",
  description: "Meta description",
  llms_txt: "llms.txt",
  robots_txt: "robots.txt",
  jsonld: "Schema markup",
  answer_summary: "Answer-first summary",
  faq: "FAQ section",
  keyword_section: "Keyword section",
};

function ManualList({ items }: { items: Array<{ field: string; url: string; reason: string }> }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 space-y-2">
      {items.map((item, i) => {
        let path = item.url;
        try {
          path = new URL(item.url).pathname;
        } catch {}
        return (
          <li key={`${item.url}-${item.field}-${i}`}>
            <span className="font-medium text-ink-900">{FIELD_LABEL[item.field] ?? item.field}</span>
            <span className="text-ink-500"> · {path}</span>
            <p className="text-ink-600">{item.reason}</p>
          </li>
        );
      })}
    </ul>
  );
}

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default function GithubPage({ searchParams }: PageProps<"/dashboard/github">) {
  return (
    <>
      <PageHeader
        title="GitHub"
        description="Everything CrawlSite.si does with your code: fixes as pull requests your developer reviews and merges, and a check of your live site after every push."
      />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <GithubSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function GithubMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn(className, "shrink-0 fill-current text-ink-900")}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

async function GithubSection({ searchParams }: Pick<PageProps<"/dashboard/github">, "searchParams">) {
  const user = await requireUser();
  const query: Query = await searchParams;
  // Pull request states are read live from GitHub, and times are relative to now.
  await connection();
  const errorCode = one(query.github_error);

  const configured = githubAppConfig() !== null;
  const db = getDb();
  const [sites, [conn]] = await Promise.all([
    db.select().from(websites).where(eq(websites.userId, user.id)).orderBy(desc(websites.createdAt)),
    db.select().from(githubConnections).where(eq(githubConnections.userId, user.id)),
  ]);
  const site =
    sites.find((s) => s.id === one(query.site)) ??
    sites.find((s) => s.githubRepo || s.repoName) ??
    sites.find((s) => canUseGithubPullRequests(s.plan, user.isAdmin)) ??
    sites[0];

  let repos: RepoOption[] = [];
  let reposError: string | null = null;
  if (configured && conn) {
    try {
      repos = await installationRepos(conn.installationIds);
    } catch (err) {
      console.warn("[github] couldn't list repositories", err instanceof Error ? err.message : err);
      reposError =
        err instanceof GithubError && err.status === 503 && user.isAdmin
          ? err.message
          : "Couldn't load your repositories from GitHub. Refresh to try again.";
    }
  }

  return (
    <div className="space-y-6">
      {query.github === "connected" && !errorCode && <Notice tone="green" title="GitHub connected" />}
      {errorCode && <Notice tone="red" title={ERRORS[errorCode] ?? ERRORS.github} />}

      <AccountCard configured={configured} isAdmin={user.isAdmin} conn={conn} repos={repos} reposError={reposError} siteId={site?.id} />

      {!site ? (
        <EmptyState title="No websites yet" description="Add a website first, then connect its repository here." />
      ) : (
        <>
          {sites.length > 1 && (
            <nav aria-label="Website" className="flex flex-wrap gap-2">
              {sites.map((s) => (
                <Link
                  key={s.id}
                  href={`${GITHUB_SECTION}?site=${s.id}`}
                  aria-current={s.id === site.id ? "page" : undefined}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset",
                    s.id === site.id ? "bg-aurora-50 text-aurora-700 ring-aurora-200" : "text-ink-600 ring-ink-200 hover:bg-ink-100",
                  )}
                >
                  {s.domain}
                </Link>
              ))}
            </nav>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink-900">{site.domain}</h2>
            <Badge tone="gray">{site.agencyId ? "Agency client" : PLANS[site.plan].name}</Badge>
            <Link href={`/dashboard/websites/${site.id}`} className="text-sm text-ink-500 hover:text-ink-800">
              Website report →
            </Link>
          </div>
          <PullRequestsCard
            site={site}
            allowed={canUseGithubPullRequests(site.plan, user.isAdmin)}
            limits={{ ...githubLimits(site.plan, user.isAdmin), ...(site.agencyId && { perMonth: Infinity }) }}
            configured={configured}
            connected={Boolean(conn)}
            repos={repos}
            changing={one(query.change) === "1"}
          />
          <CommitChecksCard site={site} />
          <RecentCommitsCard site={site} />
        </>
      )}

      <section className="space-y-2 text-sm text-ink-600">
        <h2 className="text-lg font-semibold text-ink-900">How it works</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Each audit writes fixes for your site: titles, descriptions, keyword fixes, robots.txt, llms.txt, schema and content.</li>
          <li>
            As soon as the audit finishes, <strong>crawlsite-si[bot]</strong> opens a pull request with them (or click{" "}
            <strong>Open pull request</strong> yourself, if automatic pull requests are off). CrawlSite.si changes the text where each fix belongs, has AI write new page
            content into the page&apos;s file, and opens a pull request from <strong>crawlsite-si[bot]</strong>. Anything it
            can&apos;t place safely is listed in the pull request for your developer.
          </li>
          <li>Your developer reviews and merges. Nothing changes on your site until they do.</li>
          <li>Once it&apos;s merged, the fixes are marked as applied, and with commit checks on, your live site is checked again after the deploy.</li>
        </ol>
      </section>
    </div>
  );
}

function AccountCard({
  configured,
  isAdmin,
  conn,
  repos,
  reposError,
  siteId,
}: {
  configured: boolean;
  isAdmin: boolean;
  conn?: GithubConnection;
  repos: RepoOption[];
  reposError: string | null;
  siteId?: string;
}) {
  const connect = `/api/github/connect${siteId ? `?website=${siteId}` : ""}`;
  return (
    <Card className="p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <GithubMark className="h-8 w-8" />
          <div>
            <h2 className="font-semibold text-ink-900">GitHub account</h2>
            {!configured ? (
              <p className="mt-1 text-sm text-ink-600">GitHub connections aren&apos;t available yet.</p>
            ) : conn ? (
              <p className="mt-1 max-w-xl text-sm text-ink-600">
                Connected as <span className="font-medium text-ink-900">{conn.githubLogin}</span>.{" "}
                {reposError
                  ? ""
                  : repos.length
                  ? `The CrawlSite.si app can reach ${repos.length} repositor${repos.length === 1 ? "y" : "ies"}: ${repos
                      .slice(0, 3)
                      .map((r) => r.fullName)
                      .join(", ")}${repos.length > 3 ? "…" : ""}.`
                  : "No repositories found yet. Install the app on a repository, or if you just did, click Refresh."}
              </p>
            ) : (
              <p className="mt-1 max-w-xl text-sm text-ink-600">
                Install the CrawlSite.si app on the repositories you choose. It can read their code and open pull requests, but it
                can&apos;t merge anything or touch other repositories.
              </p>
            )}
          </div>
        </div>
        {configured && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {conn ? (
              <>
                <a href={connect} className={buttonClasses(repos.length ? "secondary" : "primary", "sm")}>
                  Refresh
                </a>
                <a href={`${connect}${siteId ? "&" : "?"}install=1`} className={buttonClasses("secondary", "sm")}>
                  Add repositories
                </a>
                <DisconnectGithubButton />
              </>
            ) : (
              <a href={connect} className={buttonClasses("primary")}>
                Connect GitHub
              </a>
            )}
          </div>
        )}
      </div>
      {!configured && isAdmin && (
        <div className="mt-5">
          <Notice tone="amber" title="Admin: the GitHub App isn't configured">
            Set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_PRIVATE_KEY, then restart
            the server.
          </Notice>
        </div>
      )}
      {reposError && (
        <p role="alert" className="mt-4 text-sm text-rose-600">
          {reposError}
        </p>
      )}
    </Card>
  );
}

async function PullRequestsCard({
  site,
  allowed,
  limits,
  configured,
  connected,
  repos,
  changing,
}: {
  site: Website;
  allowed: boolean;
  limits: { perMonth: number; aiPages: number };
  configured: boolean;
  connected: boolean;
  repos: RepoOption[];
  changing: boolean;
}) {
  const heading = (
    <div>
      <h3 className="font-semibold text-ink-900">Fixes as pull requests</h3>
      <p className="mt-1 text-sm text-ink-600">
        CrawlSite.si changes the code and opens a pull request. Your developer reviews it and clicks merge.
      </p>
    </div>
  );

  let body;
  if (!configured) {
    body = <p className="text-sm text-ink-500">Not available yet.</p>;
  } else if (!allowed) {
    body = (
      <p className="text-sm text-ink-600">
        Included in the {PAID_PLAN_NAMES} plans.{" "}
        <Link href={`/dashboard/websites/${site.id}#upgrade`} className="font-medium text-aurora-600 hover:underline">
          Upgrade this website
        </Link>
      </p>
    );
  } else if (!connected) {
    body = <p className="text-sm text-ink-500">Connect GitHub above to choose this website&apos;s repository.</p>;
  } else if (!site.githubRepo || changing) {
    body = repos.length ? (
      <div className="space-y-2">
        <RepoPicker websiteId={site.id} repos={repos} current={site.githubRepo} />
        {changing && (
          <Link href={`${GITHUB_SECTION}?site=${site.id}`} className="text-sm text-ink-500 hover:text-ink-800">
            Cancel
          </Link>
        )}
      </div>
    ) : (
      <p className="text-sm text-ink-600">No repositories found. Add one, or refresh, in the GitHub account box above.</p>
    );
  } else {
    const [fixes, prs, usage] = await Promise.all([
      pendingFixes(site.id),
      listPullRequests(site.id).then((list) => syncPullRequests(site, list)),
      pullRequestUsage(site.id),
    ]);
    const usedUp = usage.used >= limits.perMonth;
    const open = prs.find((p) => p.state === "open");
    const busy = prs.find((p) => p.state === "queued" || p.state === "running");
    const latest = prs[0];
    const opened = prs.filter((p) => p.number !== null && p.url);
    body = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
          <span>
            Repository:{" "}
            <a href={`https://github.com/${site.githubRepo}`} target="_blank" rel="noopener noreferrer" className="font-medium text-ink-900 hover:underline">
              {site.githubRepo}
            </a>
          </span>
          <Link href={`${GITHUB_SECTION}?site=${site.id}&change=1`} className="text-ink-500 hover:text-ink-800">
            Change
          </Link>
          <DisconnectRepoButton websiteId={site.id} />
        </div>
        <AutoPullRequestSwitch
          websiteId={site.id}
          on={site.githubAutoPullRequests}
          limitText={site.agencyId ? `and each one costs ${CREDIT_COSTS.pull_request} credits` : undefined}
        />
        {busy ? (
          <div className="flex items-start gap-3 rounded-lg bg-aurora-50 p-3 text-sm text-aurora-900 ring-1 ring-aurora-200" role="status">
            <Spinner />
            <div>
              <p className="font-medium">
                crawlsite-si[bot] is {busy.state === "queued" ? "about to start" : "preparing your pull request"}
                {busy.automatic ? " after your latest audit" : ""}…
              </p>
              <p className="mt-0.5 text-aurora-800">
                It&apos;s reading {site.githubRepo}, changing the code and having AI place new content. This usually takes one to two
                minutes. You can leave this page.
              </p>
            </div>
            <AutoRefresh intervalMs={4000} />
          </div>
        ) : open ? (
          <p className="text-sm text-ink-700">
            Pull request{" "}
            <a href={open.url ?? undefined} target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
              #{open.number}
            </a>{" "}
            is waiting for review. Merge or close it to open the next one.
          </p>
        ) : (
          <div className="space-y-3">
            {latest?.state === "failed" && <Notice tone="red" title={latest.error ?? "The last pull request couldn't be prepared."} />}
            {latest?.state === "empty" && (
              <div className="rounded-lg bg-ink-50 p-3 text-sm ring-1 ring-ink-200">
                <p className="font-medium text-ink-800">
                  The last run opened no pull request: none of the fixes could be placed in your code safely.
                </p>
                <ManualList items={latest.manualItems} />
              </div>
            )}
            {usedUp ? (
              <Notice tone="amber" title={`You've used this website's ${limits.perMonth} pull requests for this month`}>
                {usage.nextAt ? `The next one is available on ${formatDate(usage.nextAt)}. ` : ""}
                <Link href={`/dashboard/websites/${site.id}#upgrade`} className="font-medium underline">
                  Upgrade for more
                </Link>
              </Notice>
            ) : (
              <OpenPullRequestButton websiteId={site.id} fixCount={fixes.length} retry={latest?.state === "failed" || latest?.state === "empty"} />
            )}
            <p className="text-xs text-ink-500">
              {site.agencyId
                ? `A pull request costs ${CREDIT_COSTS.pull_request} credits`
                : `${usage.used} of ${limits.perMonth} pull requests used in the last 30 days`}{" "}
              · AI adds new content to up to {limits.aiPages} page
              {limits.aiPages === 1 ? "" : "s"} per pull request.
            </p>
            {fixes.length > 0 && (
              <p className="text-xs text-ink-500">
                {fixes.length} unapplied fix{fixes.length === 1 ? "" : "es"} from the latest audits.{" "}
                <Link href={`/dashboard/websites/${site.id}?tab=fixes`} className="font-medium text-aurora-600 hover:underline">
                  See them
                </Link>
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-ink-500">
          Titles, descriptions, robots.txt, llms.txt and homepage schema are changed where we find their exact text. AI writes new
          content, like answer summaries and FAQs, into the page&apos;s own file, and those changes are marked in the pull request.
          Anything that can&apos;t be placed safely is listed there for your developer.
        </p>
        {opened.length > 0 && (
          <ul className="divide-y divide-ink-100 rounded-lg ring-1 ring-ink-200">
            {opened.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <a href={p.url ?? undefined} target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
                  #{p.number} · {p.changed} change{p.changed === 1 ? "" : "s"}
                  {p.manual ? `, ${p.manual} by hand` : ""}
                </a>
                <span className="flex items-center gap-2 text-xs text-ink-500">
                  {formatDate(p.createdAt)}
                  {p.automatic && <Badge tone="indigo">automatic</Badge>}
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
      {heading}
      {body}
    </Card>
  );
}

function CommitChecksCard({ site }: { site: Website }) {
  const perDay = PLANS[site.plan].commitAuditsPerDay;
  if (perDay <= 0) {
    return (
      <Card className="space-y-2 p-5 text-sm">
        <h3 className="font-semibold text-ink-900">Check every commit</h3>
        <p className="text-ink-600">
          On paid plans, each push to your main branch is checked on your live site for AEO, SEO and GEO problems.{" "}
          <Link href={`/dashboard/websites/${site.id}#upgrade`} className="font-medium text-aurora-600 hover:underline">
            Upgrade this website
          </Link>
        </p>
      </Card>
    );
  }
  const base = appUrl();
  return (
    <div className="space-y-2">
      <RepoConnection
        websiteId={site.id}
        webhookUrl={`${base}/api/webhooks/github/${site.id}`}
        secret={site.repoSecret}
        repoName={site.repoName}
        deployMinutes={site.repoDeployMinutes}
        localOnly={/^https?:\/\/(localhost|127\.|\[::1\])/.test(base)}
      />
      {site.agencyId && (
        <p className="text-xs text-ink-500">
          Each commit check is an audit and costs {CREDIT_COSTS.audit} credit. There are up to {perDay} a day, and pushes close
          together share one.
        </p>
      )}
    </div>
  );
}

async function RecentCommitsCard({ site }: { site: Website }) {
  const rows = await getDb()
    .select({
      id: repoCommits.id,
      sha: repoCommits.sha,
      message: repoCommits.message,
      author: repoCommits.author,
      url: repoCommits.url,
      createdAt: repoCommits.createdAt,
      auditStatus: audits.status,
      score: audits.score,
      seoScore: audits.seoScore,
      geoScore: audits.geoScore,
    })
    .from(repoCommits)
    .leftJoin(audits, eq(audits.id, repoCommits.auditId))
    .where(eq(repoCommits.websiteId, site.id))
    .orderBy(desc(repoCommits.createdAt), desc(repoCommits.id))
    .limit(10);
  if (rows.length === 0 && !site.repoName) return null;

  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-ink-900">Recent commits</h3>
        <Link href={`/dashboard/websites/${site.id}?tab=timeline`} className="text-sm font-medium text-aurora-600 hover:underline">
          Full fix timeline →
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-500">No pushes yet. Your next push to the main branch shows up here.</p>
      ) : (
        <ul className="divide-y divide-ink-100 text-sm">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-xs text-aurora-600 hover:underline">
                    {c.sha.slice(0, 7)}
                  </a>
                ) : (
                  <span className="font-mono text-xs text-ink-500">{c.sha.slice(0, 7)}</span>
                )}
                <span className="font-medium text-ink-900">{c.message || "(no message)"}</span>
                {c.author && <span className="text-ink-500">by {c.author}</span>}
              </span>
              <span className="flex items-center gap-2 text-xs text-ink-500">
                {formatDateTime(c.createdAt)}
                {!c.auditStatus ? (
                  <Badge tone="gray">Waiting</Badge>
                ) : c.auditStatus === "completed" ? (
                  <span className="font-medium text-ink-700">
                    AEO {c.score ?? "-"} · SEO {c.seoScore ?? "-"} · GEO {c.geoScore ?? "-"}
                  </span>
                ) : c.auditStatus === "failed" ? (
                  <Badge tone="red">Check failed</Badge>
                ) : (
                  <Badge tone="blue">Checking</Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
