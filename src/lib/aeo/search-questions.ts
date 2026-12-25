import { csvCell as cell } from "./fix-export";

/*
 * Long, prompt-like search queries from Google Search Console.
 *
 * People increasingly type whole questions into Google, the same way they talk to ChatGPT.
 * Queries of 8+ words that a site already gets impressions for, but few clicks, are the
 * cheapest GEO wins: add a direct answer to the page that already ranks for them.
 *
 * Pure functions only, shared by the server (Search Console API) and the browser (CSV upload).
 */

/** Search Console regex (RE2) for queries of 8 or more words. */
export const LONG_QUERY_REGEX = String.raw`^(\S+\s+){7,}\S+$`;
export const MIN_QUERY_WORDS = 8;

export interface SearchQuestion {
  query: string;
  /** The page Google shows for the query most often. Null when unknown (CSV without pages). */
  page: string | null;
  clicks: number;
  impressions: number;
  /** 0 to 1. */
  ctr: number;
  position: number;
  /** Other pages Google also showed for the query. */
  otherPages: number;
}

export interface OpportunityFilter {
  minImpressions: number;
  /** 0 to 1: rows at or above this click-through rate are not opportunities. */
  maxCtr: number;
}

export const DEFAULT_FILTER: OpportunityFilter = { minImpressions: 10, maxCtr: 0.02 };

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

export function isLongQuery(query: string): boolean {
  return words(query).length >= MIN_QUERY_WORDS;
}

export function isOpportunity(row: SearchQuestion, filter: OpportunityFilter = DEFAULT_FILTER): boolean {
  return row.impressions >= filter.minImpressions && row.ctr < filter.maxCtr;
}

/**
 * Clicks the query would bring at a healthy click-through rate, minus the clicks it brings now.
 * Used to rank opportunities so the biggest wins come first.
 */
export function missedClicks(row: SearchQuestion, targetCtr = 0.05): number {
  return Math.max(0, Math.round(row.impressions * targetCtr - row.clicks));
}

/** Opportunities first (most missed clicks first), then everything else by impressions. */
export function rankQuestions(rows: SearchQuestion[], filter: OpportunityFilter = DEFAULT_FILTER): SearchQuestion[] {
  return [...rows].sort((a, b) => {
    const ao = isOpportunity(a, filter);
    const bo = isOpportunity(b, filter);
    if (ao !== bo) return ao ? -1 : 1;
    return missedClicks(b) - missedClicks(a) || b.impressions - a.impressions;
  });
}

/** One Search Console API row with dimensions [query, page]. */
export interface ApiRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}

/**
 * Collapses [query, page] rows into one row per query. The page with the most impressions is
 * "the page that already ranks"; clicks and impressions are summed over every page.
 */
export function groupByQuery(rows: ApiRow[]): SearchQuestion[] {
  const byQuery = new Map<string, { top: ApiRow; pages: number; clicks: number; impressions: number }>();
  for (const row of rows) {
    const [query, page] = row.keys ?? [];
    if (!query || !isLongQuery(query)) continue;
    const entry = byQuery.get(query);
    const impressions = row.impressions ?? 0;
    if (!entry) {
      byQuery.set(query, { top: row, pages: page ? 1 : 0, clicks: row.clicks ?? 0, impressions });
      continue;
    }
    entry.pages += page ? 1 : 0;
    entry.clicks += row.clicks ?? 0;
    entry.impressions += impressions;
    if (impressions > (entry.top.impressions ?? 0)) entry.top = row;
  }
  return [...byQuery.entries()].map(([query, e]) => ({
    query,
    page: e.top.keys?.[1] ?? null,
    clicks: e.clicks,
    impressions: e.impressions,
    ctr: e.impressions > 0 ? e.clicks / e.impressions : 0,
    position: round1(e.top.position ?? 0),
    otherPages: Math.max(0, e.pages - 1),
  }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Splits CSV text into rows, honouring quoted fields with commas, quotes and newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === "," || c === "\t") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

/** "1,234" -> 1234, "2.5%" -> 0.025 (when `percent`), "" -> 0. */
function num(value: string | undefined, percent = false): number {
  if (!value) return 0;
  const cleaned = value.replace(/[%\s]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n)) return 0;
  return percent || value.includes("%") ? n / 100 : n;
}

export type CsvResult = { ok: true; rows: SearchQuestion[]; skipped: number } | { ok: false; error: string };

/**
 * Reads a Search Console export: Performance > Search results > Export > CSV, the "Queries"
 * file (columns "Top queries, Clicks, Impressions, CTR, Position"). A "Page" column, as in
 * exports from Looker Studio or the API, is used when present. Short queries are skipped.
 */
export function parseSearchConsoleCsv(text: string): CsvResult {
  const table = parseCsv(text);
  if (table.length < 2) return { ok: false, error: "The file has no rows. Export the Queries table from Search Console as CSV." };
  const header = table[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const q = col("top queries", "query", "queries", "search term");
  const clicks = col("clicks");
  const impressions = col("impressions");
  const ctr = col("ctr");
  const position = col("position");
  const page = col("landing page", "page", "url", "address");
  if (q === -1 || impressions === -1) {
    return { ok: false, error: "This doesn't look like a Search Console Queries export: it needs a query column and an impressions column." };
  }

  const all: ApiRow[] = [];
  let skipped = 0;
  for (const cells of table.slice(1)) {
    const query = cells[q]?.trim().replace(/\s+/g, " ");
    if (!query || !isLongQuery(query)) {
      skipped++;
      continue;
    }
    const imp = num(cells[impressions]);
    const clk = clicks === -1 ? 0 : num(cells[clicks]);
    const pageUrl = page === -1 ? "" : (cells[page]?.trim() ?? "");
    all.push({
      keys: pageUrl ? [query, pageUrl] : [query],
      clicks: clk,
      impressions: imp,
      ctr: ctr === -1 ? (imp ? clk / imp : 0) : num(cells[ctr], true),
      position: position === -1 ? 0 : num(cells[position]),
    });
  }
  return { ok: true, rows: groupByQuery(all), skipped };
}

export interface PageSummary {
  url: string;
  title: string | null;
  description?: string | null;
}

const STOP_WORDS = new Set(
  "a an and are as at be but by can do does for from how i in is it my of on or should the to what when where which who why will with you your vs best".split(" "),
);

const terms = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
  );

/**
 * For CSV rows without a page: the crawled page whose title, description and URL share the most
 * words with the query. Null when nothing shares at least two words.
 */
export function guessPage(query: string, pages: PageSummary[]): string | null {
  const want = terms(query);
  let best: { url: string; score: number } | null = null;
  for (const p of pages) {
    const have = terms(`${p.title ?? ""} ${p.description ?? ""} ${p.url.replace(/^https?:\/\/[^/]+/, "").replace(/[-_/]/g, " ")}`);
    let score = 0;
    for (const w of want) if (have.has(w)) score++;
    if (score >= 2 && (!best || score > best.score)) best = { url: p.url, score };
  }
  return best?.url ?? null;
}

/** Search Console properties that could cover a website, most specific first. */
export function candidateProperties(origin: string, domain: string): string[] {
  const bare = domain.replace(/^www\./, "");
  const url = new URL(origin);
  return [
    `${url.protocol}//${url.host}/`,
    `sc-domain:${bare}`,
    `https://${bare}/`,
    `https://www.${bare}/`,
    `http://${bare}/`,
    `http://www.${bare}/`,
  ].filter((v, i, a) => a.indexOf(v) === i);
}

/** The best property for a website among the ones the Google account can read, or null. */
export function pickProperty(available: string[], origin: string, domain: string): string | null {
  return candidateProperties(origin, domain).find((p) => available.includes(p)) ?? null;
}


export function toCsv(rows: SearchQuestion[], filter: OpportunityFilter = DEFAULT_FILTER): string {
  const head = ["Query", "Page", "Impressions", "Clicks", "CTR %", "Position", "Opportunity", "Missed clicks"];
  const body = rows.map((r) =>
    [
      cell(r.query),
      cell(r.page ?? ""),
      r.impressions,
      r.clicks,
      Math.round(r.ctr * 1000) / 10,
      r.position,
      cell(isOpportunity(r, filter) ? "yes" : "no"),
      missedClicks(r),
    ].join(","),
  );
  return [head.join(","), ...body].join("\n");
}
