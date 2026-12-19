import Link from "next/link";
import { TrackingForm } from "@/components/dashboard/tracking-form";
import { Card, cn, Notice } from "@/components/ui";
import type { Audit, Website } from "@/db/schema";
import { compareStandings, type Standing } from "@/lib/aeo/progress";
import { MAX_QUESTION_LENGTH } from "@/lib/aeo/tracking";
import type { VisibilityReport } from "@/lib/aeo/visibility";
import { PLANS } from "@/lib/plans";

const MAX_SUGGESTIONS = 6;

/** Choose the questions and competitors that audits track. */
export function TrackingTab({ site, audit }: { site: Website; audit: Audit }) {
  const plan = PLANS[site.plan];
  const report = audit.visibility?.status === "completed" ? audit.visibility : null;
  const current = report?.questions.map((q) => q.question) ?? [];

  if (!plan.customQuestions) {
    return (
      <div className="space-y-6">
        <Notice
          title="Track your own questions and competitors"
          action={
            <Link href="/pricing" className="text-sm font-semibold hover:underline">
              See paid plans
            </Link>
          }
        >
          On the Free plan, AI picks the questions. Paid plans let you choose them and compare yourself with competitors.
        </Notice>
        {current.length > 0 && (
          <Card className="p-5">
            <h2 className="font-semibold text-ink-900">Questions tracked now</h2>
            <ul className="mt-2 space-y-1 text-sm text-ink-700">
              {current.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  const suggestions = [...new Set(report?.questions.flatMap((q) => q.citedInstead.map((s) => s.domain)) ?? [])].slice(0, MAX_SUGGESTIONS);
  return (
    <TrackingForm
      websiteId={site.id}
      initialQuestions={site.trackedQuestions ?? current}
      initialCompetitors={site.competitors}
      maxQuestions={plan.visibilityQuestions}
      maxCompetitors={plan.maxCompetitors}
      maxQuestionLength={MAX_QUESTION_LENGTH}
      suggestions={suggestions}
    />
  );
}

const percent = (s: Pick<Standing, "cited" | "runs">) => Math.round((s.cited / Math.max(1, s.runs)) * 100);

/** You against the competitors you named: how many AI answers cite each. */
export function CompetitorStandings({
  report,
  previous,
  websiteId,
}: {
  report: VisibilityReport;
  previous: VisibilityReport | null;
  websiteId: string;
}) {
  const standings = compareStandings(previous, report);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-ink-900">You vs. your competitors</h2>
      {standings.length === 0 ? (
        <Notice
          tone="gray"
          title="No competitors in this audit"
          action={
            <Link href={`/dashboard/websites/${websiteId}?tab=tracking`} scroll={false} className="text-sm font-semibold hover:underline">
              Choose competitors
            </Link>
          }
        >
          Name the competitors you care about to see who AI cites more often. They&apos;re measured from the next audit on.
        </Notice>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Website</th>
                <th scope="col" className="px-4 py-3 font-medium">Answers citing it</th>
                <th scope="col" className="px-4 py-3 font-medium">Share</th>
                <th scope="col" className="px-4 py-3 font-medium">Share last audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {standings.map((s) => (
                <tr key={s.domain ?? "you"} className={cn(s.domain === null && "bg-aurora-50")}>
                  <th scope="row" className="px-4 py-3 font-medium text-ink-900">{s.domain ?? "You"}</th>
                  <td className="px-4 py-3 text-ink-700">
                    {s.cited} of {s.runs}
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink-900">{percent(s)}%</td>
                  <td className="px-4 py-3 text-ink-700">{s.before ? `${percent(s.before)}%` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}
