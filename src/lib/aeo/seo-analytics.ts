/*
 * Reading Google Search Console performance: which pages and queries lose clicks they could win.
 * Pure functions, shared by the server and the browser.
 */

export interface PerfRow {
  clicks: number;
  impressions: number;
  /** 0 to 1. */
  ctr: number;
  position: number;
}

/**
 * Typical organic click-through rate by Google position (rounded industry averages). Only used to
 * rank pages against each other, never shown as a promise.
 */
const EXPECTED_CTR = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];

export function expectedCtr(position: number): number {
  if (!(position > 0)) return 0;
  const i = Math.max(1, Math.round(position)) - 1;
  return i < EXPECTED_CTR.length ? EXPECTED_CTR[i] : 0.01;
}

/** Clicks lost compared with a typical result at the same position. */
export function lostClicks(row: PerfRow): number {
  return Math.max(0, Math.round(row.impressions * expectedCtr(row.position) - row.clicks));
}

export type PageFixReason = "low_ctr" | "striking_distance";

export interface PageOpportunity<T extends PerfRow = PerfRow> {
  row: T;
  reason: PageFixReason;
  lostClicks: number;
}

/**
 * Pages worth fixing first:
 * - low_ctr: on page 1 (position <= 10) but clicked well below a typical result there, so the
 *   title and description don't win the click;
 * - striking_distance: positions 11 to 20 with real impressions, so better on-page content can
 *   push them onto page 1.
 */
export function pageOpportunities<T extends PerfRow>(rows: T[], minImpressions = 50): PageOpportunity<T>[] {
  const out: PageOpportunity<T>[] = [];
  for (const row of rows) {
    if (row.impressions < minImpressions) continue;
    if (row.position <= 10 && row.ctr < expectedCtr(row.position) * 0.6) {
      out.push({ row, reason: "low_ctr", lostClicks: lostClicks(row) });
    } else if (row.position > 10 && row.position <= 20) {
      out.push({ row, reason: "striking_distance", lostClicks: Math.round(row.impressions * expectedCtr(10)) });
    }
  }
  return out.sort((a, b) => b.lostClicks - a.lostClicks);
}

/** Relative change, or null when there's no baseline. */
export function change(now: number, before: number): number | null {
  if (!before) return null;
  return (now - before) / before;
}

export type FixCandidateReason = PageFixReason | "improve" | "no_data";

export interface FixCandidate {
  page: string;
  row: PerfRow;
  reason: FixCandidateReason;
  lostClicks: number;
}

/** Same page whatever the protocol, www or trailing slash: Search Console often lists both http:// and https://. */
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "") || "/"}${u.search}`;
  } catch {
    return url;
  }
}

/**
 * Every page AI can fix, best first: pages losing clicks, then the other pages Google shows (by
 * impressions), then crawled pages Google has no data for yet. Small or new sites rarely have
 * opportunities, and they still need the fixes.
 */
export function fixCandidates<T extends PerfRow & { page: string }>(gscPages: T[], crawledUrls: string[] = []): FixCandidate[] {
  const out: FixCandidate[] = [];
  const seen = new Set<string>();
  const add = (c: FixCandidate) => {
    const key = pageKey(c.page);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  for (const op of pageOpportunities(gscPages)) add({ page: op.row.page, row: op.row, reason: op.reason, lostClicks: op.lostClicks });
  for (const row of [...gscPages].sort((a, b) => b.impressions - a.impressions || a.position - b.position)) {
    add({ page: row.page, row, reason: "improve", lostClicks: lostClicks(row) });
  }
  for (const url of crawledUrls) add({ page: url, row: { clicks: 0, impressions: 0, ctr: 0, position: 0 }, reason: "no_data", lostClicks: 0 });
  return out;
}
