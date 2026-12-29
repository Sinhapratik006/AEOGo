import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { ReportEmailsToggle } from "@/components/dashboard/report-emails-toggle";
import { Card, EmptyState, Notice, ScoreChange as Change, SeverityBadge } from "@/components/ui";
import { getDb } from "@/db";
import { audits, type Audit, type Website } from "@/db/schema";
import {
  compareScores,
  countChanges,
  type IssueChange,
  type QuestionChange,
  type ScoreChange,
} from "@/lib/aeo/progress";
import { buildProgressReport } from "@/lib/aeo/progress-report";
import { formatDate } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { ReportLinkCard } from "./report-link-card";
import { RankingTrends } from "./ranking-trends";

const MAX_URLS = 5;

function Delta({ before, after }: Pick<ScoreChange, "before" | "after">) {
  if (before === null || after === null) return <span className="text-ink-400">-</span>;
  return <Change change={after - before} />;
}

function IssueChanges({ title, changes, empty }: { title: string; changes: IssueChange[]; empty: string }) {
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-ink-900">
        {title} ({countChanges(changes)})
      </h3>
      {changes.length === 0 ? (
        <p className="mt-2 text-sm text-ink-600">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3 text-sm">
          {changes.map((c) => (
            <li key={c.code}>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={c.severity} />
                <span className="font-medium text-ink-800">{c.title}</span>
                <span className="text-ink-500">
                  {c.urls.length ? `${c.urls.length} page${c.urls.length === 1 ? "" : "s"}` : "site-wide"}
                </span>
              </div>
              {c.urls.length > 0 && (
                <details className="mt-1 text-ink-600">
                  <summary className="cursor-pointer text-xs text-ink-500 hover:text-ink-700">Show pages</summary>
                  <ul className="mt-1 space-y-0.5 text-xs break-all">
                    {c.urls.slice(0, MAX_URLS).map((url) => (
                      <li key={url}>{url}</li>
                    ))}
                    {c.urls.length > MAX_URLS && <li>and {c.urls.length - MAX_URLS} more</li>}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function QuestionChanges({ title, changes, empty }: { title: string; changes: QuestionChange[]; empty: string }) {
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-ink-900">
        {title} ({changes.length})
      </h3>
      {changes.length === 0 ? (
        <p className="mt-2 text-sm text-ink-600">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3 text-sm">
          {changes.map((c) => (
            <li key={c.question}>
              <p className="font-medium text-ink-800">&ldquo;{c.question}&rdquo;</p>
              <p className="text-xs text-ink-500">
                Cited in {c.before.cited} of {c.before.runs} answers before, {c.after.cited} of {c.after.runs} now
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Proof of results: what changed since the last audit, and since the website's first one. */
export async function ProgressTab({ site, audit, previous }: { site: Website; audit: Audit; previous?: Audit }) {
  if (!previous) {
    const baseline = (
      <EmptyState
        title="Your baseline is saved"
        description="After your next audit, this page shows which problems were fixed, which AI answers you won or lost, and how your scores moved."
      />
    );
    return site.agencyId ? (
      <div className="space-y-8">
        <ReportLinkCard websiteId={site.id} />
        {baseline}
      </div>
    ) : (
      baseline
    );
  }
  const [report, [first]] = await Promise.all([
    buildProgressReport(previous, audit),
    getDb()
      .select()
      .from(audits)
      .where(and(eq(audits.websiteId, site.id), eq(audits.status, "completed")))
      .orderBy(asc(audits.finishedAt))
      .limit(1),
  ]);
  const start = first ?? previous;
  const sinceStart = compareScores(start, audit);

  return (
    <div className="space-y-8">
      {site.agencyId && <ReportLinkCard websiteId={site.id} />}
      {PLANS[site.plan].progressEmails ? (
        <Notice
          tone="gray"
          title={site.reportEmails ? "Progress emails are on" : "Progress emails are off"}
          action={<ReportEmailsToggle websiteId={site.id} enabled={site.reportEmails} />}
        >
          {site.reportEmails
            ? "We email you a summary like this about once a week."
            : "Turn them on to get a summary like this about once a week."}
        </Notice>
      ) : (
        <Notice
          title="Get this in your inbox every week"
          action={
            <Link href="#upgrade" className="text-sm font-semibold hover:underline">
              See paid plans
            </Link>
          }
        >
          Paid plans include a progress email with what was fixed, won and lost.
        </Notice>
      )}

      {site.agencyId && <RankingTrends site={site} />}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Score changes</h2>
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Score</th>
                <th scope="col" className="px-4 py-3 font-medium">Now</th>
                <th scope="col" className="px-4 py-3 font-medium">Since last audit ({formatDate(previous.finishedAt)})</th>
                <th scope="col" className="px-4 py-3 font-medium">Since you started ({formatDate(start.finishedAt)})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {report.scores.map((s, i) => (
                <tr key={s.label}>
                  <th scope="row" className="px-4 py-3 font-medium text-ink-700">{s.label}</th>
                  <td className="px-4 py-3 font-semibold text-ink-900">{s.after ?? "-"}</td>
                  <td className="px-4 py-3"><Delta before={s.before} after={s.after} /></td>
                  <td className="px-4 py-3"><Delta before={sinceStart[i].before} after={sinceStart[i].after} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <p className="text-xs text-ink-500">A dash means the two audits were scored differently, so the change wouldn&apos;t be meaningful.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">AI answers since last audit</h2>
        {report.questionsCompared > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <QuestionChanges title="Answers won" changes={report.questionsWon} empty="No new questions where AI started citing you." />
            <QuestionChanges title="Answers lost" changes={report.questionsLost} empty="You didn't lose any AI answers." />
          </div>
        ) : (
          <p className="text-sm text-ink-600">AI visibility wasn&apos;t measured in both audits, so there&apos;s nothing to compare yet.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Website health since last audit</h2>
        {report.fixed && report.regressed ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <IssueChanges title="Fixed" changes={report.fixed} empty="No problems were fixed between these audits." />
              <IssueChanges title="New problems" changes={report.regressed} empty="Nothing broke on the pages we already knew." />
            </div>
            <p className="text-xs text-ink-500">
              Only pages checked in both audits are compared. Speed measurements are left out because they vary from run to run.
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-600">The earlier audit&apos;s page details are no longer stored, so fixes can&apos;t be compared.</p>
        )}
      </section>
    </div>
  );
}
