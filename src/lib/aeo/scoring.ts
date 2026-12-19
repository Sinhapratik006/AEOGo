import type { AiProvider } from "./ai-provider";

/*
 * The AEO, SEO and GEO scores: mostly measured checks, plus an AI review of the content itself,
 * which checks can't judge (a page can pass every check and still say nothing).
 * Pure: the dashboard, the worker and the tests all use this.
 */

/** Raise when the formula or the review criteria change, so old and new scores aren't compared. */
export const SCORING_VERSION = 1;

/** Share of the score that comes from the AI review. */
export const AI_WEIGHT = 0.3;

export type Pillar = "aeo" | "seo" | "geo";
export const PILLARS: Pillar[] = ["aeo", "seo", "geo"];

/** What the AI reviews for each score. `guide` is what it is told to look for. */
export const REVIEW_CRITERIA: Record<Pillar, Array<{ id: string; label: string; guide: string }>> = {
  aeo: [
    { id: "direct_answers", label: "Direct answers", guide: "Does each page state its main answer or offer plainly, early and in a sentence an assistant could read out?" },
    { id: "question_coverage", label: "Covers real questions", guide: "Does the content answer what a customer would actually ask (what, how, cost, for whom, alternatives)?" },
    { id: "clarity", label: "Clarity", guide: "Is the wording specific and unambiguous, rather than slogans and vague marketing?" },
  ],
  seo: [
    { id: "intent_match", label: "Matches search intent", guide: "Would someone who searched for the page's topic find what they wanted on it?" },
    { id: "title_accuracy", label: "Titles and descriptions", guide: "Do the title and description say accurately and specifically what the page contains, in words people search for?" },
    { id: "depth", label: "Depth", guide: "Is there enough useful, original substance to deserve ranking, compared with a thin page?" },
  ],
  geo: [
    { id: "evidence", label: "Facts and evidence", guide: "Are there concrete, checkable facts: numbers, prices, dates, examples, named sources?" },
    { id: "expertise", label: "Expertise and trust", guide: "Is it clear who is behind the content and why they're credible: experience, credentials, customers, contact details?" },
    { id: "brand_clarity", label: "Brand clarity", guide: "Could an AI model state exactly who this business is, what it offers, to whom and where?" },
  ],
};

export interface CriterionResult {
  /** 0 to 10. */
  score: number;
  reason: string;
}

export interface PillarReview {
  criteria: Record<string, CriterionResult>;
  /** The most valuable content changes, best first. */
  improvements: string[];
}

export interface AiReview {
  engine: AiProvider;
  reviewedAt: string;
  /** Pages the AI read. */
  urls: string[];
  /** Identifies the exact content reviewed: same content, same review. */
  fingerprint: string;
  pillars: Record<Pillar, PillarReview>;
}

export interface PillarScore {
  final: number;
  /** Score from the measured checks alone. */
  checks: number;
  /** Score from the AI review. Null when there was no review: the checks count fully. */
  ai: number | null;
  /** Highest score possible because crawlers are kept out, and why. */
  limit: { max: number; reason: string } | null;
}

export interface Scoring {
  version: number;
  pillars: Record<Pillar, PillarScore>;
  review: AiReview | null;
}

/** 0-100: the average of the pillar's criteria. */
export function reviewScore(pillar: Pillar, review: PillarReview): number {
  const criteria = REVIEW_CRITERIA[pillar];
  const total = criteria.reduce((sum, c) => sum + (review.criteria[c.id]?.score ?? 0), 0);
  return Math.round((total / criteria.length) * 10);
}

export interface CrawlerAccess {
  /** Share (0..1) of AI answer crawlers, and of search engine crawlers, that can't read the site. */
  aiBlocked: number;
  searchBlocked: number;
  homepageNoindex: boolean;
}

/** Everyone blocked limits the score to 40; some blocked, proportionally less. */
function accessLimit(blockedShare: number, reason: string): PillarScore["limit"] {
  return blockedShare > 0 ? { max: Math.round(100 - 60 * Math.min(1, blockedShare)), reason } : null;
}

export function buildScoring(checks: Record<Pillar, number>, review: AiReview | null, access: CrawlerAccess): Scoring {
  const ai = accessLimit(access.aiBlocked, "AI crawlers are blocked from your site");
  const search = access.homepageNoindex
    ? accessLimit(1, "your homepage tells search engines not to index it")
    : accessLimit(access.searchBlocked, "search engine crawlers are blocked from your site");
  const limits: Record<Pillar, PillarScore["limit"]> = { aeo: ai, seo: search, geo: ai };
  const score = (pillar: Pillar): PillarScore => {
    const aiScore = review ? reviewScore(pillar, review.pillars[pillar]) : null;
    const blended = aiScore === null ? checks[pillar] : Math.round(checks[pillar] * (1 - AI_WEIGHT) + aiScore * AI_WEIGHT);
    const limit = limits[pillar];
    return { final: limit ? Math.min(blended, limit.max) : blended, checks: checks[pillar], ai: aiScore, limit };
  };
  return { version: SCORING_VERSION, pillars: { aeo: score("aeo"), seo: score("seo"), geo: score("geo") }, review };
}

/** True when both audits were scored the same way, so a difference means the site changed. */
export function sameScoring(a: Scoring | null | undefined, b: Scoring | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.version === b.version && Boolean(a.review) === Boolean(b.review);
}
