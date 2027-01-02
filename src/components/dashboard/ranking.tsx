import { Card, ScoreChange } from "@/components/ui";
import { TREND_METRICS, trendOf, type KeywordMove, type TrendAudit } from "@/lib/aeo/trend";
import { formatDate } from "@/lib/format";
import { TrendChart } from "./trend-chart";

/* Shown to agencies in the dashboard and to their clients in reports. */

/** The four scores over time, with every audit in a table. `history` is oldest first. */
export function ScoreTrends({ history }: { history: TrendAudit[] }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        {TREND_METRICS.map(({ id, label, about }) => {
          const { points, latest, change } = trendOf(history, id);
          return (
            <Card key={id} className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium text-ink-800">{label}</h3>
                  <p className="mt-0.5 text-xs text-ink-500">{about}</p>
                </div>
                <p className="shrink-0 text-right text-sm text-ink-500">
                  <span className="mr-2 text-2xl font-semibold text-ink-900">{latest ?? "-"}</span>
                  {change !== null && (
                    <>
                      <ScoreChange change={change} /> since {formatDate(points[0].at)}
                    </>
                  )}
                </p>
              </div>
              {points.length > 1 ? (
                <TrendChart label={label} points={points.map((p) => ({ at: p.at.getTime(), value: p.value }))} />
              ) : (
                <p className="text-sm text-ink-500">
                  {latest === null ? "Not measured yet." : "The trend appears after the next audit that can be compared."}
                </p>
              )}
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-ink-500">
        Scores run from 0 to 100. A chart starts again when the tracked questions or the scoring change, because older audits
        then measured something else.
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-500 hover:text-ink-700">Show as a table</summary>
        <Card className="relative mt-2 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Audit</th>
                {TREND_METRICS.map((m) => (
                  <th key={m.id} scope="col" className="px-4 py-3 text-right font-medium">{m.label}</th>
                ))}
                <th scope="col" className="px-4 py-3 text-right font-medium">AI answers citing the site</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 text-ink-700 tabular-nums">
              {history.toReversed().map((a) => (
                <tr key={a.finishedAt.getTime()}>
                  <th scope="row" className="px-4 py-2 font-normal">{formatDate(a.finishedAt)}</th>
                  {TREND_METRICS.map((m) => (
                    <td key={m.id} className="px-4 py-2 text-right">{a[m.id] ?? "-"}</td>
                  ))}
                  <td className="px-4 py-2 text-right">{a.answers ? `${a.cited} of ${a.answers}` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </details>
    </>
  );
}

/** Google positions per keyword, before and now. */
export function GooglePositions({ moves }: { moves: KeywordMove[] }) {
  return (
    <>
      <Card className="relative overflow-x-auto">
        <table className="w-full text-left sm:min-w-[560px] text-sm">
          <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Keyword</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Before</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Now</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Change</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium sm:table-cell">Impressions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100 text-ink-700 tabular-nums">
            {moves.map((m) => (
              <tr key={m.keyword}>
                <th scope="row" className="px-4 py-3 font-medium text-ink-900">{m.keyword}</th>
                <td className="px-4 py-3 text-right">
                  {m.before === null ? "-" : m.before.toFixed(1)}
                  {m.before !== null && <span className="hidden sm:inline"> on {formatDate(m.since)}</span>}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-ink-900">{m.now.toFixed(1)}</td>
                <td className="px-4 py-3 text-right">
                  {/* Position 1 is the top, so a lower number is a gain. */}
                  {m.before === null ? "-" : <ScoreChange change={Math.round((m.before - m.now) * 10) / 10} />}
                </td>
                <td className="hidden px-4 py-3 text-right sm:table-cell">{m.impressions.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-ink-500">Average position from Search Console. 1 is the top, and a plus means the keyword moved up.</p>
    </>
  );
}
