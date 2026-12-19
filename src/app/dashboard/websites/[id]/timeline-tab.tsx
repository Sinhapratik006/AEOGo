import { and, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { RepoConnection } from "@/components/dashboard/repo-connection";
import { Badge, Card, EmptyState, Notice, SeverityBadge } from "@/components/ui";
import { getDb } from "@/db";
import { audits, repoCommits, type Audit, type RepoCommit, type Website } from "@/db/schema";
import type { FixItem, FixList } from "@/lib/aeo/fix-list";
import { issueInfo } from "@/lib/aeo/issues";
import { PILLARS } from "@/lib/aeo/scoring";
import { appUrl } from "@/lib/env";
import { formatDate, formatDateTime } from "@/lib/format";
import { PLANS } from "@/lib/plans";

const MAX_AUDITS = 100;

type TimelineAudit = Pick<Audit, "id" | "status" | "error" | "score" | "seoScore" | "geoScore" | "fixList" | "queuedAt" | "finishedAt">;

function Commits({ commits }: { commits: RepoCommit[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {commits.map((c) => (
        <li key={c.id} className="flex flex-wrap items-baseline gap-x-2">
          {c.url ? (
            <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-xs text-aurora-600 hover:underline">
              {c.sha.slice(0, 7)}
            </a>
          ) : (
            <span className="font-mono text-xs text-ink-500">{c.sha.slice(0, 7)}</span>
          )}
          <span className="font-medium text-ink-900">{c.message || "(no message)"}</span>
          {c.author && <span className="text-ink-500">by {c.author}</span>}
        </li>
      ))}
    </ul>
  );
}

function Items({ items, withFix }: { items: FixItem[]; withFix?: boolean }) {
  return (
    <ul className="mt-2 space-y-2.5 text-sm">
      {items.map((item) => {
        const info = issueInfo(item.code);
        return (
          <li key={item.code}>
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={item.severity} />
              <span className="font-medium text-ink-900">{info.title}</span>
              <span className="text-ink-500">{item.pages ? `${item.pages} page${item.pages === 1 ? "" : "s"}` : "site-wide"}</span>
            </div>
            {withFix && <p className="mt-0.5 text-ink-600">{info.fix}</p>}
            {item.examples.length > 0 && <p className="mt-0.5 text-xs break-all text-ink-500">{item.examples.join(", ")}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function Fixes({ list, open }: { list: FixList; open: boolean }) {
  const total = PILLARS.reduce((n, p) => n + list.required[p].length, 0);
  return (
    <div className="space-y-3">
      {list.broke && list.broke.length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
          <h4 className="text-sm font-semibold text-rose-900">New problems since the audit before</h4>
          <Items items={list.broke} withFix />
        </div>
      )}
      {list.fixed && list.fixed.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <h4 className="text-sm font-semibold text-emerald-900">Fixed since the audit before</h4>
          <Items items={list.fixed} />
        </div>
      )}
      {total === 0 ? (
        <p className="text-sm text-ink-600">No fixes needed. Every check passed.</p>
      ) : (
        PILLARS.map((p) => (
          <details key={p} open={open && list.required[p].length > 0} className="rounded-lg border border-ink-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink-900">
              {p.toUpperCase()} fixes needed ({list.required[p].length})
            </summary>
            {list.required[p].length ? (
              <Items items={list.required[p]} withFix />
            ) : (
              <p className="mt-2 text-sm text-ink-600">Nothing to fix.</p>
            )}
          </details>
        ))
      )}
    </div>
  );
}

function AuditEntry({ audit, commits, open }: { audit: TimelineAudit; commits: RepoCommit[]; open: boolean }) {
  const scores = [
    ["AEO", audit.score],
    ["SEO", audit.seoScore],
    ["GEO", audit.geoScore],
  ] as const;
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={commits.length ? "indigo" : "gray"}>
          {commits.length ? `${commits.length} commit${commits.length === 1 ? "" : "s"}` : "Regular audit"}
        </Badge>
        <span className="text-ink-500">{formatDateTime(audit.finishedAt ?? audit.queuedAt)}</span>
        {audit.status === "completed" &&
          scores.map(([label, score]) => (
            <span key={label} className="font-medium text-ink-800">
              {label} {score ?? "-"}
            </span>
          ))}
      </div>
      {commits.length > 0 && <Commits commits={commits} />}
      {audit.status === "queued" || audit.status === "running" ? (
        <p className="text-sm text-ink-600">Checking your live site now.</p>
      ) : audit.status !== "completed" ? (
        <p className="text-sm text-rose-600">This check didn&apos;t finish{audit.error ? `: ${audit.error}` : "."}</p>
      ) : audit.fixList ? (
        <Fixes list={audit.fixList} open={open} />
      ) : (
        <p className="text-sm text-ink-600">This audit ran before fix lists were saved.</p>
      )}
    </Card>
  );
}

/** Dated list of the fixes each audit asked for, with the commits that led to it. */
export async function TimelineTab({ site }: { site: Website }) {
  const db = getDb();
  // Audits with neither commits nor a fix list have nothing to show here; History lists them.
  const shown: TimelineAudit[] = await db
    .select({
      id: audits.id,
      status: audits.status,
      error: audits.error,
      score: audits.score,
      seoScore: audits.seoScore,
      geoScore: audits.geoScore,
      fixList: audits.fixList,
      queuedAt: audits.queuedAt,
      finishedAt: audits.finishedAt,
    })
    .from(audits)
    .where(and(eq(audits.websiteId, site.id), or(isNotNull(audits.fixList), eq(audits.trigger, "commit"))))
    .orderBy(desc(audits.queuedAt))
    .limit(MAX_AUDITS);
  const commits = await db
    .select()
    .from(repoCommits)
    .where(
      and(
        eq(repoCommits.websiteId, site.id),
        or(isNull(repoCommits.auditId), inArray(repoCommits.auditId, shown.map((a) => a.id))),
      ),
    )
    .orderBy(desc(repoCommits.createdAt), desc(repoCommits.id));
  const byAudit = Map.groupBy(commits, (c) => c.auditId);
  const waiting = byAudit.get(null) ?? [];

  const byDate = Map.groupBy(shown, (a) => formatDate(a.finishedAt ?? a.queuedAt));
  const latest = shown.find((a) => a.fixList);
  const base = appUrl();
  const perDay = PLANS[site.plan].commitAuditsPerDay;

  return (
    <div className="space-y-8">
      {perDay > 0 ? (
        <RepoConnection
          websiteId={site.id}
          webhookUrl={`${base}/api/webhooks/github/${site.id}`}
          secret={site.repoSecret}
          repoName={site.repoName}
          deployMinutes={site.repoDeployMinutes}
          localOnly={/^https?:\/\/(localhost|127\.|\[::1\])/.test(base)}
        />
      ) : (
        <Notice
          title="Get a fix list after every commit"
          action={
            <Link href="#upgrade" className="text-sm font-semibold hover:underline">
              See paid plans
            </Link>
          }
        >
          On paid plans you can connect your GitHub repo, and each push is checked for AEO, SEO and GEO problems.
        </Notice>
      )}

      {waiting.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold text-ink-900">Waiting to be checked</h2>
          <Commits commits={waiting} />
          <p className="text-xs text-ink-500">
            We check about {site.repoDeployMinutes} minutes after your last push. Your plan includes {perDay} commit checks a day;
            after that, commits are checked together in the next one.
          </p>
        </Card>
      )}

      {byDate.size === 0 ? (
        <EmptyState title="No fix lists yet" description="From your next audit on, the fixes needed on each date are listed here." />
      ) : (
        [...byDate.entries()].map(([date, entries]) => (
          <section key={date} className="space-y-3">
            <h2 className="text-lg font-semibold text-ink-900">{date}</h2>
            {entries.map((a) => (
              <AuditEntry key={a.id} audit={a} commits={byAudit.get(a.id) ?? []} open={a.id === latest?.id} />
            ))}
          </section>
        ))
      )}

      <p className="text-xs text-ink-500">
        Dates are in UTC. Changes are measured on your live site between two audits, so they can also come from content edits or
        other changes that weren&apos;t in a commit.
      </p>
    </div>
  );
}
