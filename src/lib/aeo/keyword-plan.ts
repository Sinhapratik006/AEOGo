/* The AI keyword generator's results, as stored on an audit. No AI or database imports. */

export type KeywordIntent = "informational" | "commercial" | "transactional" | "navigational";
export type KeywordLevel = "low" | "medium" | "high";

/** What Google Search Console measured for a keyword, when the website is connected. */
export interface KeywordMeasured {
  clicks: number;
  impressions: number;
  /** Average position in Google results. */
  position: number;
}

export interface KeywordIdea {
  keyword: string;
  intent: KeywordIntent;
  /** How much ranking for it could bring this business: an AI estimate. */
  potential: "high" | "medium";
  /** How hard it is to rank for: an AI estimate, not measured. */
  difficulty: KeywordLevel;
  why: string;
  /** The crawled page that should rank for it, or null when a new page is needed. */
  targetUrl: string | null;
  /** For keywords no page covers yet. */
  newPage?: { title: string; slug: string; outline: string[] };
  /** From Google Search Console, when connected and Google already shows the site for it. */
  measured?: KeywordMeasured;
}

export interface KeywordPlan {
  generatedAt: string;
  /** Identifies what the plan is based on. */
  fingerprint: string;
  /** One sentence on the website's niche and audience. */
  niche: string;
  keywords: KeywordIdea[];
  /** Whether real Google Search Console queries were used. */
  fromSearchConsole: boolean;
  /** Pages that got keyword fixes (title, description, keyword section) in this run. */
  fixedPages: string[];
}

export const INTENT_LABEL: Record<KeywordIntent, string> = {
  informational: "Learning",
  commercial: "Comparing",
  transactional: "Buying",
  navigational: "Brand",
};
