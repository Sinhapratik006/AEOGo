import type { Severity } from "../constants";
import type { BotAccessResult } from "./access";
import type { IssueInput } from "./analyze";
import { crawlSite, type CrawlResult } from "./crawl";
import { freeCheckCodes, NOT_MEASURED_IN_FREE_CHECK as NOT_MEASURED } from "./free-check-scope";
import { issueInfo, passedLabel, SEVERITY_RANK } from "./issues";
import type { Pillar } from "./scoring";
import { checksScore } from "./seo";
import { buildLlmsTxt, guessSiteName } from "./site-fixes";

/*
 * The public, no-signup tools on the marketing site. Both run the same crawler and checks as a
 * paid audit, just over far fewer pages, so their results agree with what customers see.
 */

export interface QuickCheckIssue {
  code: string;
  pillar: Pillar;
  severity: Severity;
  title: string;
  why: string;
  fix: string;
  detail: string | null;
}

export interface QuickCheckResult {
  url: string;
  scores: Record<Pillar, number>;
  issues: QuickCheckIssue[];
  passed: Record<Pillar, string[]>;
  llmsTxt: boolean;
  sitemap: boolean;
  botAccess: BotAccessResult[];
  blockedAnswerBots: string[];
}

export type ToolOutcome<T> = { ok: true; result: T } | { ok: false; error: string };

async function crawl(siteUrl: string, maxPages: number, timeBudgetMs: number) {
  const pageIssues: IssueInput[] = [];
  const result: CrawlResult = await crawlSite(
    siteUrl,
    { maxPages, delayMs: 150, timeBudgetMs },
    {
      async onPage(page) {
        pageIssues.push(...page.issues);
      },
      async onProgress() {
        return true;
      },
    },
  );
  return { result, pageIssues };
}

/** Audits the homepage plus the site-wide checks (robots.txt, AI crawler access, sitemap, llms.txt, HTTPS). */
export async function quickCheck(siteUrl: string): Promise<ToolOutcome<QuickCheckResult>> {
  const { result, pageIssues } = await crawl(siteUrl, 1, 40_000);
  if (!result.ok || !result.homepage) {
    return { ok: false, error: result.fatalError ?? "We couldn't check that website. Please try again." };
  }

  const rows = [...result.siteIssues, ...pageIssues].filter((issue) => !NOT_MEASURED.has(issue.code));
  const pageUrls = [result.homepage.url];
  const pillars: Pillar[] = ["aeo", "seo", "geo"];
  const scores = {} as Record<Pillar, number>;
  const passed = {} as Record<Pillar, string[]>;
  const issues: QuickCheckIssue[] = [];

  for (const pillar of pillars) {
    const codes = freeCheckCodes(pillar);
    scores[pillar] = checksScore(pageUrls, rows, codes);
    // One entry per failed check, at its worst severity.
    const worst = new Map<string, IssueInput>();
    for (const row of rows) {
      if (!codes.has(row.code)) continue;
      const current = worst.get(row.code);
      if (!current || SEVERITY_RANK[row.severity] < SEVERITY_RANK[current.severity]) worst.set(row.code, row);
    }
    for (const row of worst.values()) {
      const info = issueInfo(row.code);
      issues.push({
        code: row.code,
        pillar,
        severity: row.severity,
        title: info.title,
        why: info.why,
        fix: info.fix,
        detail: row.detail,
      });
    }
    passed[pillar] = [...codes].filter((code) => !worst.has(code)).map(passedLabel);
  }
  issues.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  return {
    ok: true,
    result: {
      url: result.homepage.url,
      scores,
      issues,
      passed,
      llmsTxt: result.llmsTxtExists,
      sitemap: result.sitemapFound,
      botAccess: result.botAccess,
      blockedAnswerBots: result.robots?.blockedAnswerBots ?? [],
    },
  };
}

export interface LlmsTxtResult {
  origin: string;
  /** Whether the site already publishes an llms.txt. */
  exists: boolean;
  pageCount: number;
  content: string;
}

export const LLMS_GENERATOR_MAX_PAGES = 20;

/** Drafts an llms.txt from the homepage and up to 20 pages found through the sitemap and links. */
export async function generateLlmsTxt(siteUrl: string): Promise<ToolOutcome<LlmsTxtResult>> {
  const { result } = await crawl(siteUrl, LLMS_GENERATOR_MAX_PAGES, 35_000);
  if (!result.ok || !result.homepage) {
    return { ok: false, error: result.fatalError ?? "We couldn't read that website. Please try again." };
  }
  const content = buildLlmsTxt({
    siteName: guessSiteName(result.homepage, result.origin),
    summary: result.homepage.description,
    pages: result.pages,
  });
  return {
    ok: true,
    result: { origin: result.origin, exists: result.llmsTxtExists, pageCount: result.pages.length, content },
  };
}
