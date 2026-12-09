import type { Severity } from "../constants";
import type { IssueInput } from "./analyze";

/*
 * Core Web Vitals from Google PageSpeed Insights: real Chrome user data (CrUX) when Google has
 * enough traffic for the page or site, otherwise a Lighthouse lab run on a simulated phone.
 * These are the speed numbers Google actually uses, unlike our own server response timing.
 *
 * Works without a key at a low shared quota; set PAGESPEED_API_KEY for reliable use.
 */

const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const TIMEOUT_MS = 90_000;

export interface SpeedResult {
  url: string;
  /** "field" = real Chrome users (p75), "lab" = one simulated mobile load. */
  source: "field" | "lab";
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
  /** Lighthouse mobile performance score, 0-100. */
  performance: number | null;
}

/** Google's published thresholds: [good up to, poor above]. */
const THRESHOLDS = {
  lcp: [2500, 4000],
  inp: [200, 500],
  cls: [0.1, 0.25],
} as const;

function rate(value: number | null, [good, poor]: readonly [number, number]): Severity | null {
  if (value === null) return null;
  if (value > poor) return "medium";
  if (value > good) return "low";
  return null;
}

interface PsiMetric {
  percentile?: number;
}
interface PsiResponse {
  loadingExperience?: { metrics?: Record<string, PsiMetric> };
  originLoadingExperience?: { metrics?: Record<string, PsiMetric> };
  lighthouseResult?: {
    categories?: { performance?: { score?: number | null } };
    audits?: Record<string, { numericValue?: number }>;
  };
  error?: { message?: string };
}

export function parsePageSpeed(url: string, data: PsiResponse): SpeedResult {
  // Prefer the page's own field data, then the whole site's.
  const field = data.loadingExperience?.metrics ?? data.originLoadingExperience?.metrics;
  const audits = data.lighthouseResult?.audits ?? {};
  const perf = data.lighthouseResult?.categories?.performance?.score;
  const performance = typeof perf === "number" ? Math.round(perf * 100) : null;
  const fieldLcp = field?.LARGEST_CONTENTFUL_PAINT_MS?.percentile;
  if (typeof fieldLcp === "number") {
    const inp = field?.INTERACTION_TO_NEXT_PAINT?.percentile;
    const cls = field?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
    return {
      url,
      source: "field",
      lcpMs: fieldLcp,
      inpMs: typeof inp === "number" ? inp : null,
      // CrUX reports CLS multiplied by 100.
      cls: typeof cls === "number" ? cls / 100 : null,
      performance,
    };
  }
  const num = (id: string) => (typeof audits[id]?.numericValue === "number" ? (audits[id].numericValue as number) : null);
  return {
    url,
    source: "lab",
    lcpMs: num("largest-contentful-paint"),
    // Lab runs have no interactions; INP can't be measured.
    inpMs: null,
    cls: num("cumulative-layout-shift"),
    performance,
  };
}

/** Turns measured vitals into audit issues. */
export function speedIssues(r: SpeedResult): IssueInput[] {
  const out: IssueInput[] = [];
  const where = r.source === "field" ? "real Chrome users, 75th percentile" : "simulated mobile load";
  const lcp = rate(r.lcpMs, THRESHOLDS.lcp);
  if (lcp && r.lcpMs !== null) {
    out.push({ url: r.url, code: "SEO_CWV_LCP", severity: lcp, detail: `${(r.lcpMs / 1000).toFixed(1)} s (${where}; good is under 2.5 s)` });
  }
  const inp = rate(r.inpMs, THRESHOLDS.inp);
  if (inp && r.inpMs !== null) {
    out.push({ url: r.url, code: "SEO_CWV_INP", severity: inp, detail: `${Math.round(r.inpMs)} ms (${where}; good is under 200 ms)` });
  }
  const cls = rate(r.cls, THRESHOLDS.cls);
  if (cls && r.cls !== null) {
    out.push({ url: r.url, code: "SEO_CWV_CLS", severity: cls, detail: `${r.cls.toFixed(2)} (${where}; good is under 0.1)` });
  }
  if (r.performance !== null && r.performance < 50) {
    out.push({
      url: r.url,
      code: "SEO_MOBILE_PERFORMANCE",
      severity: "medium",
      detail: `Lighthouse mobile performance ${r.performance}/100`,
    });
  }
  return out;
}

async function fetchPageSpeed(url: string): Promise<SpeedResult> {
  const params = new URLSearchParams({ url, strategy: "mobile", category: "performance" });
  const key = process.env.PAGESPEED_API_KEY;
  if (key) params.set("key", key);
  const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const data = (await res.json().catch(() => ({}))) as PsiResponse;
  if (!res.ok) throw new Error(data.error?.message ?? `PageSpeed Insights returned HTTP ${res.status}`);
  return parsePageSpeed(url, data);
}

/**
 * Measures Core Web Vitals for the given pages. Pages that can't be measured are skipped; when
 * none can, a single informational issue says so, so the checks don't show as passed.
 */
export async function measureSpeed(urls: string[]): Promise<{ results: SpeedResult[]; issues: IssueInput[] }> {
  if (urls.length === 0) return { results: [], issues: [] };
  const settled = await Promise.allSettled(urls.map((u) => fetchPageSpeed(u)));
  const results: SpeedResult[] = [];
  let firstError = "";
  for (const s of settled) {
    if (s.status === "fulfilled") results.push(s.value);
    else firstError ||= (s.reason as Error)?.message ?? String(s.reason);
  }
  if (results.length === 0) {
    console.warn("[pagespeed] no page could be measured:", firstError);
    return {
      results,
      issues: [
        {
          url: urls[0],
          code: "SPEED_NOT_MEASURED",
          severity: "low",
          detail: process.env.PAGESPEED_API_KEY ? firstError.slice(0, 300) : "Google's shared quota was busy; it will be retried next audit",
        },
      ],
    };
  }
  return { results, issues: results.flatMap(speedIssues) };
}
