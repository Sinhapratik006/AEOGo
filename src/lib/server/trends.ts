import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { audits } from "@/db/schema";
import { keywordMoves, type KeywordMove, type TrendAudit } from "@/lib/aeo/trend";

/** Audits shown in a website's charts. */
export const MAX_TREND_AUDITS = 60;
/** About three months of weekly audits. */
const MAX_KEYWORD_AUDITS = 12;
const MAX_KEYWORDS = 20;

type Row = {
  website_id: string;
  finished_ms: number;
  visibility_score: number | null;
  score: number | null;
  seo_score: number | null;
  geo_score: number | null;
  cited: number;
  answers: number;
  questions_key: string | null;
  scoring_key: string;
};

/**
 * The latest completed audits of each website, oldest first. The reports are large, so Postgres
 * reduces them to what trends need. The keys match sameQuestions() and sameScoring().
 */
export async function loadTrends(websiteIds: string[], perWebsite: number): Promise<Map<string, TrendAudit[]>> {
  if (websiteIds.length === 0) return new Map();
  const ids = sql.join(websiteIds.map((id) => sql`${id}::uuid`), sql`, `);
  const { rows } = await getDb().execute<Row>(sql`
    select a.website_id, (extract(epoch from a.finished_at) * 1000)::float8 as finished_ms,
      a.visibility_score, a.score, a.seo_score, a.geo_score,
      coalesce(q.cited, 0)::int as cited, coalesce(q.answers, 0)::int as answers, q.questions_key,
      coalesce((a.scoring->>'version') || ':' || (jsonb_typeof(a.scoring->'review') = 'object')::text, '') as scoring_key
    from (
      select *, row_number() over (partition by website_id order by finished_at desc) as rn
      from audits
      where website_id in (${ids}) and status = 'completed' and finished_at is not null
    ) a
    left join lateral (
      select
        sum(coalesce((x->>'citedRuns')::int, case when (x->>'cited')::boolean then 1 else 0 end)) filter (where x->>'error' is null) as cited,
        sum(coalesce((x->>'runs')::int, 1)) filter (where x->>'error' is null) as answers,
        string_agg(distinct lower(x->>'question'), E'\n' order by lower(x->>'question')) as questions_key
      from jsonb_array_elements(case when a.visibility_score is not null then a.visibility->'questions' end) x
    ) q on true
    where a.rn <= ${perWebsite}
    order by a.finished_at
  `);
  return Map.groupBy(
    rows.map((r) => ({
      websiteId: r.website_id,
      finishedAt: new Date(r.finished_ms),
      visibility: r.visibility_score,
      aeo: r.score,
      seo: r.seo_score,
      geo: r.geo_score,
      cited: r.cited,
      answers: r.answers,
      questionsKey: r.questions_key,
      scoringKey: r.scoring_key,
    })),
    (r) => r.websiteId,
  );
}

/** How the website's Google positions moved. Empty until Search Console data was used in an audit. */
export async function loadKeywordMoves(websiteId: string): Promise<KeywordMove[]> {
  const rows = await getDb()
    .select({ at: audits.finishedAt, keywords: audits.keywords })
    .from(audits)
    .where(and(eq(audits.websiteId, websiteId), eq(audits.status, "completed"), sql`(${audits.keywords}->>'fromSearchConsole')::boolean`))
    .orderBy(desc(audits.finishedAt))
    .limit(MAX_KEYWORD_AUDITS);
  const history = rows.flatMap((a) => (a.at && a.keywords ? [{ at: a.at, keywords: a.keywords.keywords }] : [])).reverse();
  return keywordMoves(history).slice(0, MAX_KEYWORDS);
}
