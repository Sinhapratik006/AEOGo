import type { IssueInput } from "./analyze";
import { crawlSite } from "./crawl";
import { issueInfo } from "./issues";

/*
 * "Why isn't my site ranking?" diagnosis for the free tool. It runs the same crawler as an audit
 * over a handful of pages, then turns what it finds into reasons a site can't rank, per engine:
 * blockers (the site can't appear at all), problems that hold it back, and smaller improvements.
 * Things no crawler can see (backlinks, competition, Google's own index) are pointed out, not guessed.
 */

export type Engine = "google" | "bing" | "ai";
export type Impact = "blocker" | "major" | "minor";
export type EngineState = "blocked" | "held-back" | "clear";

export interface RankingReason {
  code: string;
  impact: Impact;
  engines: Engine[];
  title: string;
  /** Why this stops or hurts ranking. */
  why: string;
  fix: string;
  detail: string | null;
}

export interface EngineStatus {
  engine: Engine;
  state: EngineState;
  /** Titles of the worst reasons for this engine, most serious first. */
  topReasons: string[];
}

export interface RankingDiagnosis {
  url: string;
  domain: string;
  verdict: EngineState;
  engines: EngineStatus[];
  reasons: RankingReason[];
  pagesChecked: number;
  sitemapFound: boolean;
  /** When the domain was registered (ISO date), if the registry publishes it. */
  registeredAt: string | null;
  domainAgeDays: number | null;
}

const IMPACT_RANK: Record<Impact, number> = { blocker: 0, major: 1, minor: 2 };
const ALL: Engine[] = ["google", "bing", "ai"];
const SEARCH: Engine[] = ["google", "bing"];

interface Rule {
  engines: Engine[] | ((issue: IssueInput) => Engine[]);
  impact: Impact | ((issue: IssueInput, ctx: RuleContext) => Impact | null);
  why: string;
}

interface RuleContext {
  onHomepage: boolean;
  pagesChecked: number;
}

/** Issue codes that affect ranking, and how. Codes not listed here don't change the diagnosis. */
const RULES: Record<string, Rule> = {
  SEARCH_BOT_BLOCKED: {
    engines: (issue) => {
      const detail = issue.detail ?? "";
      const out: Engine[] = [];
      if (detail.includes("Googlebot")) out.push("google");
      // Bing's index also feeds ChatGPT search and Copilot.
      if (detail.includes("Bingbot")) out.push("bing", "ai");
      return out.length ? out : SEARCH;
    },
    impact: "blocker",
    why: "Your robots.txt tells this search engine not to crawl your site. A search engine that can't crawl your pages can't rank them.",
  },
  NOINDEX: {
    engines: ALL,
    impact: (_issue, ctx) => (ctx.onHomepage ? "blocker" : "minor"),
    why: "A noindex tag tells search engines to leave the page out of their results completely, however good it is. Google's AI Overviews and AI engines that use search indexes skip it too.",
  },
  SEO_CANONICAL_OFFSITE: {
    engines: SEARCH,
    impact: (_issue, ctx) => (ctx.onHomepage ? "blocker" : "major"),
    why: "The canonical tag tells search engines which URL is the real one. When it points somewhere else, they index that URL and drop yours.",
  },
  HOMEPAGE_REDIRECTS_OFFSITE: {
    engines: ALL,
    impact: "blocker",
    why: "Your domain sends visitors and crawlers to a different website, so search engines index and rank that site instead of this one.",
  },
  ROBOTS_UNREADABLE: {
    engines: SEARCH,
    impact: (issue) => (issue.severity === "high" ? "blocker" : "minor"),
    why: "When robots.txt returns a server error, Google treats the whole site as off-limits and pauses crawling until it can read the file.",
  },
  AI_BOT_BLOCKED: {
    engines: ["ai"],
    impact: "blocker",
    why: "ChatGPT, Claude and Perplexity only cite pages their crawlers are allowed to read. Your robots.txt blocks them.",
  },
  AI_BOT_FIREWALL_BLOCKED: {
    engines: ["ai"],
    impact: "blocker",
    why: "Your firewall or CDN turns AI crawlers away even though robots.txt allows them, so those engines can't read or cite your pages.",
  },
  AI_BOT_BLOCKED_PAGE: {
    engines: ["ai"],
    impact: "minor",
    why: "robots.txt rules stop AI crawlers from reading some of your pages.",
  },
  JS_DEPENDENT_CONTENT: {
    engines: ["ai", "bing"],
    impact: "major",
    why: "Your content only appears after JavaScript runs. AI crawlers don't run JavaScript, so they see an almost empty page. Google renders JavaScript, but later and less reliably than plain HTML.",
  },
  THIN_CONTENT: {
    engines: ALL,
    impact: (_issue, ctx) => (ctx.onHomepage ? "major" : "minor"),
    why: "With little text on the page, search engines have little to match against what people search for, and little reason to rank it above fuller pages.",
  },
  HTTP_ERROR: {
    engines: ALL,
    impact: "major",
    why: "Pages that return errors can't rank, and links pointing to them lose their value.",
  },
  FETCH_FAILED: {
    engines: ALL,
    impact: "major",
    why: "Some pages didn't load at all. If they fail for crawlers too, search engines will drop them.",
  },
  TITLE_MISSING: {
    engines: SEARCH,
    impact: "major",
    why: "The title is one of the strongest signals of what a page is about, and usually the headline of your search result.",
  },
  TITLE_LENGTH: {
    engines: SEARCH,
    impact: "minor",
    why: "Titles that are very short or very long get rewritten or cut off in results, and weaken the signal of what the page is about.",
  },
  DESCRIPTION_MISSING: {
    engines: SEARCH,
    impact: "minor",
    why: "Without a meta description, search engines pick a snippet themselves, which often makes fewer people click.",
  },
  SEO_DUPLICATE_TITLE: {
    engines: SEARCH,
    impact: "minor",
    why: "When pages share a title, search engines struggle to tell them apart and may rank only one of them.",
  },
  SITEMAP_MISSING: {
    engines: ALL,
    impact: (_issue, ctx) => (ctx.pagesChecked <= 1 ? "major" : "minor"),
    why: "A sitemap lists your pages for search engines. Without one, they only find pages by following links, which is slow for new sites.",
  },
  SEO_NO_INTERNAL_LINKS: {
    engines: ALL,
    impact: (_issue, ctx) => (ctx.onHomepage ? "major" : "minor"),
    why: "Crawlers find your other pages by following links. A page with no internal links leaves the rest of your site undiscovered.",
  },
  SEO_NOT_HTTPS: {
    engines: SEARCH,
    impact: "major",
    why: "Google uses HTTPS as a ranking signal and browsers mark plain HTTP sites as not secure.",
  },
  SEO_HTTP_NOT_REDIRECTED: {
    engines: SEARCH,
    impact: "minor",
    why: "Your site loads at both http:// and https://, which splits ranking signals between two copies of every page.",
  },
  SEO_VIEWPORT_MISSING: {
    engines: ["google"],
    impact: "major",
    why: "Google ranks sites by their mobile version. Without a viewport tag, your page doesn't display properly on phones.",
  },
  SEO_SLOW_RESPONSE: {
    engines: ALL,
    impact: (issue) => (issue.severity === "medium" ? "major" : "minor"),
    why: "Slow servers get crawled less, and AI crawlers give up on slow pages quickly. Speed is also part of Google's page experience signals.",
  },
  CANONICAL_MISSING: {
    engines: SEARCH,
    impact: "minor",
    why: "Without a canonical tag, search engines guess which version of a page to index when it loads at several URLs.",
  },
  SEO_REDIRECT_CHAIN: {
    engines: SEARCH,
    impact: "minor",
    why: "Each extra redirect slows crawling and can lose some ranking value.",
  },
  NO_ANSWER_FIRST: {
    engines: ["ai"],
    impact: "minor",
    why: "AI engines quote pages that answer clearly near the top. Your page makes them dig for the answer.",
  },
  SCHEMA_MISSING: {
    engines: ["ai", "google"],
    impact: "minor",
    why: "Structured data tells search and AI engines exactly what a page is about, and makes it eligible for rich results.",
  },
  GEO_ENTITY_MISSING: {
    engines: ["ai"],
    impact: "minor",
    why: "Without Organization markup, AI engines have a harder time knowing who your brand is and connecting it to mentions elsewhere.",
  },
  TRUST_SIGNALS_MISSING: {
    engines: ["ai", "google"],
    impact: "minor",
    why: "Without an author or date, search and AI engines have less reason to trust and cite your content.",
  },
  LLMS_TXT_MISSING: {
    engines: ["ai"],
    impact: "minor",
    why: "llms.txt is a short guide to your site for AI tools. Few engines use it yet, so it's a small step, not a ranking fix.",
  },
};

export interface DiagnosisInput {
  url: string;
  domain: string;
  homepageUrl: string;
  issues: IssueInput[];
  pagesChecked: number;
  sitemapFound: boolean;
  registeredAt: Date | null;
  now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function domainAgeReason(ageDays: number): RankingReason | null {
  const months = Math.max(1, Math.floor(ageDays / 30));
  const age = months < 12 ? `${months} month${months === 1 ? "" : "s"}` : "about a year";
  if (ageDays < 180) {
    return {
      code: "NEW_DOMAIN",
      impact: "major",
      engines: ALL,
      title: "Your domain is new",
      why: "New sites usually take months to get crawled, indexed and trusted. Until other sites link to you, it's hard to rank for anything competitive, even with no technical problems.",
      fix: "Add your site to Google Search Console and Bing Webmaster Tools, submit your sitemap, and earn links and mentions from relevant sites. Target specific, less competitive searches first.",
      detail: `Registered ${age} ago`,
    };
  }
  if (ageDays < 365) {
    return {
      code: "NEW_DOMAIN",
      impact: "minor",
      engines: SEARCH,
      title: "Your domain is still fairly young",
      why: "Sites under a year old usually have few links from other sites yet, which makes competitive searches harder to win.",
      fix: "Keep publishing useful pages and earning links and mentions from relevant sites.",
      detail: `Registered ${age} ago`,
    };
  }
  return null;
}

/** Turns crawl findings into ranking reasons and a status per engine. */
export function buildRankingDiagnosis(input: DiagnosisInput): RankingDiagnosis {
  const now = input.now ?? new Date();
  // One reason per code, at its worst impact, counting the pages it affects.
  const byCode = new Map<string, { reason: RankingReason; urls: Set<string> }>();
  for (const issue of input.issues) {
    const rule = RULES[issue.code];
    if (!rule) continue;
    const ctx: RuleContext = { onHomepage: issue.url === input.homepageUrl, pagesChecked: input.pagesChecked };
    const impact = typeof rule.impact === "function" ? rule.impact(issue, ctx) : rule.impact;
    if (!impact) continue;
    const engines = typeof rule.engines === "function" ? rule.engines(issue) : rule.engines;
    const info = issueInfo(issue.code);
    const existing = byCode.get(issue.code);
    if (existing) {
      existing.urls.add(issue.url);
      if (IMPACT_RANK[impact] < IMPACT_RANK[existing.reason.impact]) {
        existing.reason.impact = impact;
        existing.reason.detail = issue.detail;
      }
      existing.reason.engines = [...new Set([...existing.reason.engines, ...engines])];
      continue;
    }
    byCode.set(issue.code, {
      urls: new Set([issue.url]),
      reason: { code: issue.code, impact, engines, title: info.title, why: rule.why, fix: info.fix, detail: issue.detail },
    });
  }

  const reasons: RankingReason[] = [];
  for (const { reason, urls } of byCode.values()) {
    if (urls.size > 1 && issueInfo(reason.code).scope === "page") {
      const pages = `${urls.size} of ${input.pagesChecked} pages checked`;
      reason.detail = reason.detail ? `${pages}, e.g. ${reason.detail}` : pages;
    }
    reasons.push(reason);
  }

  const domainAgeDays = input.registeredAt ? Math.floor((now.getTime() - input.registeredAt.getTime()) / DAY_MS) : null;
  if (domainAgeDays !== null && domainAgeDays >= 0) {
    const reason = domainAgeReason(domainAgeDays);
    if (reason) reasons.push(reason);
  }

  reasons.sort((a, b) => IMPACT_RANK[a.impact] - IMPACT_RANK[b.impact]);

  const engines: EngineStatus[] = ALL.map((engine) => {
    const mine = reasons.filter((r) => r.engines.includes(engine) && r.impact !== "minor");
    const state: EngineState = mine.some((r) => r.impact === "blocker") ? "blocked" : mine.length ? "held-back" : "clear";
    return { engine, state, topReasons: mine.slice(0, 2).map((r) => r.title) };
  });
  const verdict: EngineState = engines.some((e) => e.state === "blocked")
    ? "blocked"
    : engines.some((e) => e.state === "held-back")
      ? "held-back"
      : "clear";

  return {
    url: input.url,
    domain: input.domain,
    verdict,
    engines,
    reasons,
    pagesChecked: input.pagesChecked,
    sitemapFound: input.sitemapFound,
    registeredAt: input.registeredAt ? input.registeredAt.toISOString().slice(0, 10) : null,
    domainAgeDays: domainAgeDays !== null && domainAgeDays >= 0 ? domainAgeDays : null,
  };
}

/** Second-level labels used under country-code TLDs, as in example.co.uk or example.com.au. */
const SECOND_LEVEL = new Set(["co", "com", "net", "org", "gov", "edu", "ac", "or", "ne", "go", "gob", "nic"]);

/** The registered domain of a hostname: www.shop.example.co.uk -> example.co.uk. A heuristic, not the full public suffix list. */
export function registrableDomain(hostname: string): string | null {
  const labels = hostname.toLowerCase().replace(/\.$/, "").split(".");
  if (labels.length < 2 || labels.some((l) => !/^[a-z0-9-]+$/.test(l))) return null;
  const tld = labels[labels.length - 1];
  if (/^\d+$/.test(tld)) return null; // IP address
  const take = labels.length >= 3 && tld.length === 2 && SECOND_LEVEL.has(labels[labels.length - 2]) ? 3 : 2;
  return labels.slice(-take).join(".");
}

const RDAP_BOOTSTRAP = "https://data.iana.org/rdap/dns.json";
let rdapServers: { map: Map<string, string>; fetchedAt: number } | null = null;

/** IANA's list of each TLD's RDAP server, cached for a day. */
async function rdapServerFor(tld: string): Promise<string | null> {
  if (!rdapServers || Date.now() - rdapServers.fetchedAt > 24 * 60 * 60 * 1000) {
    const res = await fetch(RDAP_BOOTSTRAP, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { services?: Array<[string[], string[]]> };
    const map = new Map<string, string>();
    for (const [tlds, urls] of data.services ?? []) {
      const base = urls.find((u) => u.startsWith("https://")) ?? urls[0];
      if (base) for (const t of tlds) map.set(t.toLowerCase(), base.endsWith("/") ? base : `${base}/`);
    }
    rdapServers = { map, fetchedAt: Date.now() };
  }
  return rdapServers.map.get(tld) ?? null;
}

/** When a domain was registered, from its registry's RDAP record. Null when the registry doesn't say. */
export async function domainRegisteredAt(domain: string): Promise<Date | null> {
  try {
    const server = await rdapServerFor(domain.slice(domain.lastIndexOf(".") + 1));
    if (!server) return null;
    const res = await fetch(`${server}domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: "application/rdap+json, application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { events?: Array<{ eventAction?: string; eventDate?: string }> };
    const event = data.events?.find((e) => e.eventAction === "registration");
    const date = event?.eventDate ? new Date(event.eventDate) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  } catch {
    return null;
  }
}

export const RANKING_MAX_PAGES = 5;

export type RankingOutcome = { ok: true; result: RankingDiagnosis } | { ok: false; error: string };

/** Crawls the homepage and a few linked pages, looks up the domain's age, and explains what's stopping it ranking. */
export async function diagnoseRanking(siteUrl: string): Promise<RankingOutcome> {
  const hostname = new URL(siteUrl).hostname;
  const domain = registrableDomain(hostname) ?? hostname;
  const pageIssues: IssueInput[] = [];

  const [crawl, registeredAt] = await Promise.all([
    crawlSite(
      siteUrl,
      { maxPages: RANKING_MAX_PAGES, delayMs: 150, timeBudgetMs: 35_000 },
      {
        async onPage(page) {
          pageIssues.push(...page.issues);
        },
        async onProgress() {
          return true;
        },
      },
    ),
    registrableDomain(hostname) ? domainRegisteredAt(domain) : Promise.resolve(null),
  ]);

  if (!crawl.ok || !crawl.homepage) {
    return { ok: false, error: crawl.fatalError ?? "We couldn't check that website. Please try again." };
  }

  return {
    ok: true,
    result: buildRankingDiagnosis({
      url: crawl.homepage.url,
      domain,
      homepageUrl: crawl.homepage.url,
      issues: [...crawl.siteIssues, ...pageIssues],
      pagesChecked: crawl.pagesCrawled,
      sitemapFound: crawl.sitemapFound,
      registeredAt,
    }),
  };
}
