import type { KeywordIdea } from "./keyword-plan";

/*
 * Ranking trends across a website's audits. Like the progress report, a trend only connects audits
 * that measured the same thing. Pure: the dashboard and the tests use it.
 */

export interface TrendAudit {
  finishedAt: Date;
  visibility: number | null;
  aeo: number | null;
  seo: number | null;
  geo: number | null;
  /** AI answers that cited the website, out of all answers collected. */
  cited: number;
  answers: number;
  /** Identifies the questions asked and the scoring used: only equal ones can be compared. */
  questionsKey: string | null;
  scoringKey: string;
}

export const TREND_METRICS = [
  { id: "visibility", label: "AI visibility", about: "How well AI assistants find, know and cite the website" },
  { id: "aeo", label: "AEO", about: "How easily assistants can answer questions from the pages" },
  { id: "seo", label: "SEO", about: "How well the website is set up for search engines" },
  { id: "geo", label: "GEO", about: "How clear and trustworthy the content is to AI models" },
] as const;
export type TrendMetric = (typeof TREND_METRICS)[number]["id"];

export interface TrendPoint {
  at: Date;
  value: number;
}

export interface Trend {
  /** Oldest first; only audits comparable with the latest one. */
  points: TrendPoint[];
  latest: number | null;
  /** Latest minus first. Null until two audits can be compared. */
  change: number | null;
}

/** One score's trend. `audits` are completed audits, oldest first. */
export function trendOf(audits: TrendAudit[], metric: TrendMetric): Trend {
  const key = (a: TrendAudit) => (metric === "visibility" ? a.questionsKey : a.scoringKey);
  const last = audits.findLast((a) => a[metric] !== null);
  if (!last) return { points: [], latest: null, change: null };
  const points = audits.flatMap((a) => {
    const value = a[metric];
    return value !== null && key(a) === key(last) ? [{ at: a.finishedAt, value }] : [];
  });
  const latest = points[points.length - 1].value;
  return { points, latest, change: points.length > 1 ? latest - points[0].value : null };
}

export interface KeywordMove {
  keyword: string;
  /** Average Google position, 1 being the top. `before` is null when it was only measured once. */
  before: number | null;
  now: number;
  since: Date | null;
  impressions: number;
}

/**
 * How Google positions moved for the keywords measured in the latest audit, most seen first.
 * Positions come from Search Console; `history` is oldest first.
 */
export function keywordMoves(history: Array<{ at: Date; keywords: KeywordIdea[] }>): KeywordMove[] {
  const latest = history.findLast((h) => h.keywords.some((k) => k.measured));
  if (!latest) return [];
  const earlier = history.slice(0, history.indexOf(latest));
  return latest.keywords
    .flatMap((k) => {
      if (!k.measured) return [];
      let first: { at: Date; position: number } | null = null;
      for (const h of earlier) {
        const match = h.keywords.find((x) => x.keyword.toLowerCase() === k.keyword.toLowerCase());
        if (match?.measured) {
          first = { at: h.at, position: match.measured.position };
          break;
        }
      }
      return [
        {
          keyword: k.keyword,
          before: first?.position ?? null,
          now: k.measured.position,
          since: first?.at ?? null,
          impressions: k.measured.impressions,
        },
      ];
    })
    .sort((a, b) => b.impressions - a.impressions);
}
