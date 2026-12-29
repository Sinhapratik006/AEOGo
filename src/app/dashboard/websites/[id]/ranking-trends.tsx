import Link from "next/link";
import { GooglePositions, ScoreTrends } from "@/components/dashboard/ranking";
import type { Website } from "@/db/schema";
import { loadKeywordMoves, loadTrends, MAX_TREND_AUDITS } from "@/lib/server/trends";

/** Ranking progress for an agency's client: scores across audits, and Google positions from Search Console. */
export async function RankingTrends({ site }: { site: Website }) {
  const [trends, moves] = await Promise.all([loadTrends([site.id], MAX_TREND_AUDITS), loadKeywordMoves(site.id)]);

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Ranking progress</h2>
        <ScoreTrends history={trends.get(site.id) ?? []} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Google positions</h2>
        {moves.length > 0 ? (
          <GooglePositions moves={moves} />
        ) : (
          <p className="text-sm text-ink-600">
            Connect the client&apos;s Google Search Console in{" "}
            <Link href={`/dashboard/seo-analytics?site=${site.id}`} className="font-medium text-aurora-600 hover:underline">
              SEO analytics
            </Link>{" "}
            to follow their Google positions here from the next audit.
          </p>
        )}
      </section>
    </>
  );
}
