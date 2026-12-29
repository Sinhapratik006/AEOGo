import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { audits, drafts, issues, pages, users, websites, type Website } from "@/db/schema";
import { isAutomationStatus, type AuditTrigger, type DraftField, type Severity } from "../constants";
import { auditReadyEmail, progressReportEmail, sendEmail, sendEmailSafely } from "../email";
import { envInt } from "../env";
import { nextAgencyAuditAt } from "../agency-plans";
import { PLANS, type Plan } from "../plans";
import { sendFreeAuditMessage } from "../server/free-audit-message";
import { AiAuthError, aiEnabled, draftAnswerContent, draftMetadata } from "./ai-drafts";
import { aiProviderLabel } from "./ai-provider";
import type { IssueInput } from "./analyze";
import { ANSWER_ENGINE_BOTS, SEARCH_ENGINE_BOTS } from "./access";
import { reviewContent } from "./ai-review";
import { crawlSite, type CrawlResult } from "./crawl";
import { writeGrowthPlan } from "./growth";
import type { GrowthPlan } from "./growth-plan";
import type { KeywordPlan } from "./keyword-plan";
import { generateKeywords, pagesToFix, writeKeywordPageFix, type KeywordInput } from "./keywords";
import { fetchPerformance } from "../server/search-console";
import { autoQueuePullRequest } from "../server/github-pr";
import { AEO_CODES, issueInfo } from "./issues";
import { measureSpeed } from "./pagespeed";
import { isReportDue } from "./progress";
import type { VisionCheck } from "./brand-vision";
import { checkVision } from "./vision-check";
import { buildFixList, type FixList } from "./fix-list";
import { buildProgressReport, loadDetail } from "./progress-report";
import { overallScore, scorePage, scoreSite } from "./score";
import { buildScoring, type AiReview, type CrawlerAccess } from "./scoring";
import { geoScore, seoScore, type SeoIssueRow } from "./seo";
import { trackingForPlan } from "./tracking";
import { measureVisibility, type VisibilityReport } from "./visibility";
import { buildFaqBlock, buildLlmsTxt, buildOrganizationJsonLd, buildRobotsTxtSuggestion, guessSiteName } from "./site-fixes";

const HEARTBEAT_INTERVAL_MS = 5_000;
const FAILURE_RETRY_HOURS = 6;
const SITE_FIX_FIELDS: DraftField[] = ["robots_txt", "llms_txt", "jsonld"];
/** Problems that stop engines reading the site at all; the visibility action plan tackles these first. */
const BLOCKER_CODES = ["AI_BOT_BLOCKED", "AI_BOT_FIREWALL_BLOCKED", "SEARCH_BOT_BLOCKED", "NOINDEX", "JS_DEPENDENT_CONTENT", "ROBOTS_UNREADABLE"];

type Beat = (pagesCrawled: number, message: string, force?: boolean) => Promise<boolean>;

/** One line per blocker type, e.g. "Page is set to noindex: 4 pages (https://...)". */
function describeBlockers(rows: SeoIssueRow[], details: Map<string, string | null>): string[] {
  const out: string[] = [];
  for (const code of BLOCKER_CODES) {
    const hits = rows.filter((r) => r.code === code);
    if (!hits.length) continue;
    const detail = details.get(code);
    out.push(`${issueInfo(code).title}: ${hits.length === 1 ? hits[0].url : `${hits.length} pages, e.g. ${hits[0].url}`}${detail ? ` (${detail})` : ""}`);
  }
  return out;
}

/** The latest completed visibility report, whose questions this audit keeps tracking. */
async function previousVisibility(websiteId: string): Promise<VisibilityReport | null> {
  const [row] = await getDb()
    .select({ visibility: audits.visibility })
    .from(audits)
    .where(and(eq(audits.websiteId, websiteId), eq(audits.status, "completed"), sql`${audits.visibility}->>'status' = 'completed'`))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  return row?.visibility ?? null;
}

/** The fixes needed now, compared with the last completed audit. */
async function currentFixList(auditId: string, websiteId: string): Promise<FixList> {
  const [last] = await getDb()
    .select({ id: audits.id })
    .from(audits)
    .where(and(eq(audits.websiteId, websiteId), eq(audits.status, "completed"), ne(audits.id, auditId)))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  return buildFixList(await loadDetail(auditId), last ? await loadDetail(last.id) : null);
}

/** Asks AI search real customer questions to measure whether the site is actually found and cited. */
async function runVisibility(website: Website, plan: Plan, crawl: CrawlResult, blockers: string[], beat: Beat): Promise<VisibilityReport> {
  const origin = crawl.origin;
  const site = {
    origin,
    siteName: guessSiteName(crawl.homepage, origin),
    homepageTitle: crawl.homepage?.title ?? "",
    homepageDescription: crawl.homepage?.description ?? "",
    homepageText: crawl.homepage?.textExcerpt ?? "",
    pages: crawl.pages,
    blockers,
  };
  try {
    const previous = await previousVisibility(website.id);
    const tracking = trackingForPlan(website, plan);
    return await measureVisibility(
      site,
      {
        questionCount: plan.visibilityQuestions,
        runsPerQuestion: plan.visibilityRuns,
        previous,
        customQuestions: tracking.questions,
        competitors: tracking.competitors,
      },
      (message) => beat(crawl.pagesCrawled, message, true),
    );
  } catch (err) {
    console.error(`[audit] visibility check for ${website.domain} failed`, err);
    return {
      status: "failed",
      error: err instanceof AiAuthError ? `${aiProviderLabel().name} rejected the API key. Check ${aiProviderLabel().keyVar}.` : (err as Error).message,
      checkedAt: new Date().toISOString(),
      brand: "",
      offering: "",
      aiKnowsBrand: false,
      aiBrandSummary: "",
      brandSearchFindsSite: false,
      brandSearchResults: [],
      questions: [],
      actions: [],
      score: 0,
    };
  }
}

/**
 * Claude's review of the site's key pages. When a new review fails, the last one is kept, so a
 * temporary AI problem doesn't change the scores.
 */
async function runContentReview(auditId: string, website: Website, plan: Plan, crawl: CrawlResult): Promise<AiReview | null> {
  const db = getDb();
  const [last] = await db
    .select({ scoring: audits.scoring })
    .from(audits)
    .where(and(eq(audits.websiteId, website.id), eq(audits.status, "completed"), sql`${audits.scoring}->'review' <> 'null'::jsonb`))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  const previous = last?.scoring?.review ?? null;
  try {
    const urls = crawl.pages.slice(0, plan.aiReviewPages).map((p) => p.url);
    if (!urls.length) return null;
    const rows = await db
      .select({ url: pages.url, title: pages.title, description: pages.description, schemaTypes: pages.schemaTypes, text: pages.textExcerpt })
      .from(pages)
      .where(and(eq(pages.auditId, auditId), inArray(pages.url, urls)))
      .orderBy(pages.url);
    return await reviewContent(
      rows.map((r) => ({
        url: r.url,
        title: r.title ?? "",
        description: r.description ?? "",
        schemaTypes: r.schemaTypes ?? "",
        text: r.text ?? "",
      })),
      previous,
    );
  } catch (err) {
    console.error(`[audit ${auditId}] AI content review failed`, err);
    return previous;
  }
}

/** Competitors, marketing platforms and content ideas. Keeps the last plan when a new one fails. */
async function runGrowthPlan(auditId: string, website: Website, plan: Plan, crawl: CrawlResult, visibility: VisibilityReport): Promise<GrowthPlan | null> {
  const [last] = await getDb()
    .select({ growth: audits.growth })
    .from(audits)
    .where(and(eq(audits.websiteId, website.id), eq(audits.status, "completed"), sql`${audits.growth} is not null`))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  const previous = last?.growth ?? null;
  try {
    return await writeGrowthPlan(
      {
        domain: website.domain.replace(/^www\./, ""),
        report: visibility,
        namedCompetitors: trackingForPlan(website, plan).competitors,
        homepageText: crawl.homepage?.textExcerpt ?? "",
        pages: crawl.pages,
        redditPosts: plan.redditPosts,
      },
      previous,
    );
  } catch (err) {
    console.error(`[audit ${auditId}] growth plan failed`, err);
    return previous;
  }
}

/** Compares how AI describes the business with the customer's vision. Keeps the last result when a new check fails. */
async function runVisionCheck(
  auditId: string,
  website: Website,
  crawl: CrawlResult,
  visibility: VisibilityReport,
  trigger: AuditTrigger,
): Promise<VisionCheck | null> {
  const [last] = await getDb()
    .select({ visionCheck: audits.visionCheck })
    .from(audits)
    .where(and(eq(audits.websiteId, website.id), eq(audits.status, "completed"), sql`${audits.visionCheck} is not null`))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  const previous = last?.visionCheck ?? null;
  // Commit checks run often and soon after a deploy; AI assistants won't have noticed the change yet.
  if (!website.brandVision || visibility.status !== "completed" || trigger === "commit") return previous;
  try {
    return await checkVision(
      {
        vision: website.brandVision,
        brand: visibility.brand,
        domain: website.domain.replace(/^www\./, ""),
        fromMemory: visibility.aiBrandSummary,
        homepage: {
          title: crawl.homepage?.title ?? "",
          description: crawl.homepage?.description ?? "",
          text: crawl.homepage?.textExcerpt ?? "",
        },
        pages: crawl.pages,
        mentions: (visibility.offsiteMentions ?? []).map((m) => m.url),
      },
      previous,
    );
  } catch (err) {
    console.error(`[audit ${auditId}] vision check failed`, err);
    return previous;
  }
}

/** Which crawlers are kept out, by robots.txt or by a firewall. */
function crawlerAccess(crawl: CrawlResult): CrawlerAccess {
  const robots = crawl.robots;
  const tested = crawl.botAccess ?? [];
  return {
    aiBlocked: Math.max(
      (robots?.blockedAnswerBots.length ?? 0) / ANSWER_ENGINE_BOTS.length,
      tested.length ? tested.filter((r) => !r.ok).length / tested.length : 0,
    ),
    searchBlocked: (robots?.blockedSearchBots.length ?? 0) / SEARCH_ENGINE_BOTS.length,
    homepageNoindex: crawl.homepage?.noindex ?? false,
  };
}

function clip(value: string | null | undefined, max: number): string | null {
  if (value === null || value === undefined) return null;
  return value.length > max ? value.slice(0, max) : value;
}

async function runPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

async function failAudit(auditId: string, websiteId: string, message: string, extra: Partial<typeof audits.$inferInsert> = {}) {
  const db = getDb();
  const now = new Date();
  await db
    .update(audits)
    .set({ ...extra, status: "failed", finishedAt: now, progress: null, error: message.slice(0, 1000) })
    .where(eq(audits.id, auditId));
  // Retry sooner than the normal schedule.
  await db
    .update(websites)
    .set({ nextAuditAt: new Date(now.getTime() + FAILURE_RETRY_HOURS * 3_600_000), updatedAt: now })
    .where(eq(websites.id, websiteId));
}

/** Runs one claimed audit end to end. Never throws. */
export async function runAudit(auditId: string): Promise<void> {
  const db = getDb();
  let row: { website: Website; trigger: AuditTrigger } | undefined;
  try {
    [row] = await db
      .select({ website: websites, trigger: audits.trigger })
      .from(audits)
      .innerJoin(websites, eq(websites.id, audits.websiteId))
      .where(eq(audits.id, auditId));
  } catch (err) {
    // Leave it "running"; the worker's stale-audit recovery requeues it.
    console.error(`[audit ${auditId}] could not load audit`, err);
    return;
  }
  if (!row) return;
  try {
    await executeAudit(auditId, row.website, row.trigger);
  } catch (err) {
    const [stillExists] = await db
      .select({ id: audits.id })
      .from(audits)
      .where(eq(audits.id, auditId))
      .catch(() => [{ id: auditId }]);
    if (!stillExists) {
      console.info(`[audit ${auditId}] stopped: the website was removed while the audit was running`);
      return;
    }
    console.error(`[audit ${auditId}] failed`, err);
    await failAudit(auditId, row.website.id, err instanceof Error ? err.message : String(err)).catch((e) =>
      console.error(`[audit ${auditId}] could not record failure`, e),
    );
  }
}

async function executeAudit(auditId: string, website: Website, trigger: AuditTrigger): Promise<void> {
  const db = getDb();
  if (!isAutomationStatus(website.status)) {
    await db
      .update(audits)
      .set({ status: "cancelled", finishedAt: new Date(), progress: null, error: "Subscription is not active" })
      .where(eq(audits.id, auditId));
    return;
  }
  const plan = PLANS[website.plan] ?? PLANS.starter;

  // A retried audit starts from scratch so interrupted runs never leave duplicates.
  await db.delete(pages).where(eq(pages.auditId, auditId));
  await db.delete(issues).where(eq(issues.auditId, auditId));

  const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  const pageScores: number[] = [];
  // Kept to compute the SEO and GEO scores once the crawl is done.
  const pageUrls: string[] = [];
  const allIssues: SeoIssueRow[] = [];
  /** First detail seen for each blocker code, to explain it in the visibility action plan. */
  const blockerDetails = new Map<string, string | null>();
  let lastBeat = 0;
  let stopped = false;

  const beat: Beat = async (pagesCrawled, message, force = false) => {
    if (stopped) return false;
    if (!force && Date.now() - lastBeat < HEARTBEAT_INTERVAL_MS) return true;
    lastBeat = Date.now();
    const updated = await db
      .update(audits)
      .set({ heartbeatAt: new Date(), progress: message, pagesCrawled })
      .where(and(eq(audits.id, auditId), eq(audits.status, "running")))
      .returning({ id: audits.id });
    const [current] = await db.select({ status: websites.status }).from(websites).where(eq(websites.id, website.id));
    if (updated.length === 0 || !current || !isAutomationStatus(current.status)) stopped = true;
    return !stopped;
  };

  const crawl = await crawlSite(
    website.url,
    {
      maxPages: plan.maxPages,
      delayMs: envInt("CRAWL_DELAY_MS", 500),
      timeBudgetMs: envInt("CRAWL_TIME_BUDGET_MINUTES", 45) * 60_000,
    },
    {
      onProgress: (pagesCrawled, message) => beat(pagesCrawled, message),
      onPage: async ({ record, issues: pageIssues }) => {
        // Every finding is stored; only AEO checks count toward the AEO score and counts (SEO/GEO have their own).
        const aeoIssues = pageIssues.filter((i) => AEO_CODES.has(i.code));
        const score = scorePage(aeoIssues);
        pageScores.push(score);
        pageUrls.push(record.url);
        for (const i of pageIssues) {
          allIssues.push({ url: i.url, code: i.code, severity: i.severity });
          if (BLOCKER_CODES.includes(i.code) && !blockerDetails.has(i.code)) blockerDetails.set(i.code, i.detail);
        }
        for (const issue of aeoIssues) counts[issue.severity]++;
        await db.transaction(async (tx) => {
          await tx.insert(pages).values({
            auditId,
            url: clip(record.url, 2048) as string,
            statusCode: record.statusCode,
            title: clip(record.title, 1000),
            description: clip(record.description, 2000),
            h1Count: record.h1Count,
            words: record.words,
            schemaTypes: clip(record.schemaTypes.join(","), 1000),
            issueCount: aeoIssues.length,
            score,
            textExcerpt: record.textExcerpt,
          });
          if (pageIssues.length) await tx.insert(issues).values(pageIssues.map((i) => toIssueRow(auditId, i)));
        });
      },
    },
  );

  if (stopped || crawl.aborted) {
    await db
      .update(audits)
      .set({ status: "cancelled", finishedAt: new Date(), progress: null, error: "Stopped: the subscription is no longer active" })
      .where(eq(audits.id, auditId));
    return;
  }

  if (crawl.siteIssues.length) await db.insert(issues).values(crawl.siteIssues.map((i) => toIssueRow(auditId, i)));
  const scoredSiteIssues = crawl.siteIssues.filter((i) => AEO_CODES.has(i.code));
  for (const issue of scoredSiteIssues) counts[issue.severity]++;

  if (!crawl.ok) {
    await failAudit(auditId, website.id, crawl.fatalError ?? "The crawl failed", {
      pagesCrawled: crawl.pagesCrawled,
      issuesHigh: counts.high,
      issuesMedium: counts.medium,
      issuesLow: counts.low,
    });
    return;
  }

  const aeoChecks = overallScore(pageScores, scoreSite(scoredSiteIssues));
  for (const i of crawl.siteIssues) {
    allIssues.push({ url: i.url, code: i.code, severity: i.severity });
    if (!blockerDetails.has(i.code)) blockerDetails.set(i.code, i.detail);
  }
  const blockers = describeBlockers(allIssues, blockerDetails);

  // Core Web Vitals and real AI visibility both call outside services, so they run side by side.
  await beat(crawl.pagesCrawled, "Measuring Core Web Vitals, reviewing your content and asking AI search about you", true);
  const speedUrls = crawl.pages.slice(0, Math.max(0, plan.speedChecks)).map((p) => p.url);
  // A commit can't change what AI search says within minutes, so commit checks keep the last measurement
  // and leave asking again (slow and costly) to the regular schedule.
  const carriedVisibility = trigger === "commit" ? await previousVisibility(website.id) : null;
  const [speed, visibility, review] = await Promise.all([
    measureSpeed(speedUrls).catch((err: unknown) => {
      console.warn(`[audit ${auditId}] PageSpeed check failed:`, (err as Error).message);
      return { results: [], issues: [] as IssueInput[] };
    }),
    carriedVisibility ?? runVisibility(website, plan, crawl, blockers, beat),
    runContentReview(auditId, website, plan, crawl),
  ]);
  if (speed.issues.length) {
    await db.insert(issues).values(speed.issues.map((i) => toIssueRow(auditId, i)));
    for (const i of speed.issues) allIssues.push({ url: i.url, code: i.code, severity: i.severity });
  }
  const scoring = buildScoring(
    { aeo: aeoChecks, seo: seoScore(pageUrls, allIssues), geo: geoScore(pageUrls, allIssues) },
    review,
    crawlerAccess(crawl),
  );
  const score = scoring.pillars.aeo.final;

  await beat(crawl.pagesCrawled, "Finding your competitors and best marketing platforms", true);
  const [growth, visionCheck] = await Promise.all([
    runGrowthPlan(auditId, website, plan, crawl, visibility),
    runVisionCheck(auditId, website, crawl, visibility, trigger),
  ]);

  await beat(crawl.pagesCrawled, "Writing your fixes", true);
  const customerQuestions = visibility.status === "completed" ? visibility.questions.map((q) => q.question) : [];
  const draftsCreated =
    (await writeSiteFixes(auditId, website, crawl)) +
    (await writeMetaDrafts(auditId, website, plan, crawl, beat)) +
    (await writeContentDrafts(auditId, website, plan, crawl, customerQuestions, beat));
  // After the other fixes, so a page's keyword title and description replace a generic one.
  await beat(crawl.pagesCrawled, "Finding your best keywords", true);
  const keywordResult = await runKeywords(auditId, website, plan, crawl, visibility, customerQuestions, trigger === "commit", beat);
  const allDraftsCreated = draftsCreated + keywordResult.drafts;

  const fixList = await currentFixList(auditId, website.id);
  const finishedAt = new Date();
  const completed = await db.transaction(async (tx) => {
    const updated = await tx
      .update(audits)
      .set({
        status: "completed",
        finishedAt,
        progress: null,
        error: null,
        pagesCrawled: crawl.pagesCrawled,
        issuesHigh: counts.high,
        issuesMedium: counts.medium,
        issuesLow: counts.low,
        draftsCreated: allDraftsCreated,
        score,
        seoScore: scoring.pillars.seo.final,
        geoScore: scoring.pillars.geo.final,
        scoring,
        growth,
        keywords: keywordResult.plan,
        visionCheck,
        fixList,
        visibility,
        visibilityScore: visibility.status === "completed" ? visibility.score : null,
      })
      .where(and(eq(audits.id, auditId), eq(audits.status, "running")))
      .returning({ id: audits.id });
    if (updated.length === 0) return false;
    await tx
      .update(websites)
      .set({
        latestScore: score,
        lastAuditAt: finishedAt,
        // Commit checks that skipped AI visibility don't postpone the regular audit that measures it.
        ...(carriedVisibility
          ? {}
          : {
              nextAuditAt: website.agencyId
                ? nextAgencyAuditAt(website.auditSchedule, finishedAt)
                : new Date(finishedAt.getTime() + plan.auditIntervalHours * 3_600_000),
            }),
        updatedAt: finishedAt,
      })
      .where(eq(websites.id, website.id));
    return true;
  });

  if (completed) {
    // crawlsite-si[bot] opens a pull request with the new fixes, if the website is set up for it.
    const auto = await autoQueuePullRequest(website.id);
    if (auto === "queued") console.log(`[audit ${auditId}] queued an automatic pull request for ${website.domain}`);
  }

  if (completed && !website.lastAuditAt) {
    const [owner] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, website.userId));
    if (owner) {
      const issueCount = counts.high + counts.medium + counts.low;
      await sendEmailSafely(
        auditReadyEmail(owner.email, owner.name, website.domain, website.id, score, crawl.pagesCrawled, issueCount),
      );
    }
    if (website.plan === "free") {
      await sendFreeAuditMessage(website.userId, website.domain).catch((err) =>
        console.error(`[audit ${auditId}] free audit message failed`, err),
      );
    }
    // The first audit is the baseline the first progress report compares against.
    await db
      .update(websites)
      .set({ lastReportAt: finishedAt, lastReportAuditId: auditId })
      .where(eq(websites.id, website.id));
  } else if (completed) {
    await sendProgressReport(auditId, website.id, finishedAt).catch((err) =>
      // Not recorded as sent, so the next audit tries again.
      console.error(`[audit ${auditId}] progress report email failed`, err),
    );
  }
}

/** Emails the owner what changed since their last report, about once a week on plans that include it. */
async function sendProgressReport(auditId: string, websiteId: string, now: Date): Promise<void> {
  const db = getDb();
  // Re-read: the owner may have changed plan or turned emails off during the audit.
  const [row] = await db
    .select({ site: websites, email: users.email, name: users.name })
    .from(websites)
    .innerJoin(users, eq(users.id, websites.userId))
    .where(eq(websites.id, websiteId));
  if (!row || !row.site.reportEmails || !PLANS[row.site.plan]?.progressEmails || !isReportDue(row.site.lastReportAt, now)) return;

  const completedAudit = and(eq(audits.websiteId, websiteId), eq(audits.status, "completed"));
  const [current] = await db.select().from(audits).where(and(completedAudit, eq(audits.id, auditId)));
  // Websites from before progress reports existed have no recorded baseline, so use their previous audit.
  const [baseline] = await db
    .select()
    .from(audits)
    .where(and(completedAudit, row.site.lastReportAuditId ? eq(audits.id, row.site.lastReportAuditId) : ne(audits.id, auditId)))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  if (!current || !baseline) return;

  const report = await buildProgressReport(baseline, current);
  await sendEmail(progressReportEmail(row.email, row.name, row.site.domain, websiteId, report));
  await db.update(websites).set({ lastReportAt: now, lastReportAuditId: auditId }).where(eq(websites.id, websiteId));
}

function toIssueRow(auditId: string, issue: IssueInput) {
  return {
    auditId,
    url: clip(issue.url, 2048) as string,
    code: issue.code,
    severity: issue.severity,
    detail: clip(issue.detail, 1000),
  };
}

/** robots.txt, llms.txt and homepage JSON-LD suggestions. Returns the number of fixes written. */
async function writeSiteFixes(auditId: string, website: Website, crawl: CrawlResult): Promise<number> {
  const db = getDb();
  const origin = crawl.origin;
  const siteName = guessSiteName(crawl.homepage, origin);
  // The files AI reads first should describe the business the way its owner wants.
  const summary = website.brandVision?.statement ?? crawl.homepage?.description ?? "";
  const fixes: Array<{ field: DraftField; url: string; proposed: string; currentValue: string | null; rationale: string }> = [];

  if (crawl.robots) {
    const robots = crawl.robots;
    const blockedBots = [...robots.blockedAnswerBots, ...robots.blockedSearchBots];
    const suggestion = buildRobotsTxtSuggestion({
      origin,
      currentContent: robots.content,
      exists: robots.exists,
      blockedBots,
      sitemapUrl: crawl.sitemapFound ? (robots.sitemaps[0] ?? `${origin}/sitemap.xml`) : null,
    });
    if (suggestion) {
      fixes.push({
        field: "robots_txt",
        url: `${origin}/robots.txt`,
        proposed: suggestion,
        currentValue: robots.exists ? robots.content.slice(0, 20_000) : null,
        rationale: robots.exists
          ? `Lets ${blockedBots.join(", ")} read your site so search and AI answer engines can rank and cite it, while keeping your other rules.`
          : "Adds a robots.txt that allows crawlers and points them to your sitemap. Upload it to the root of your site.",
      });
    }
  }

  if (!crawl.llmsTxtExists && crawl.pages.length > 0) {
    fixes.push({
      field: "llms_txt",
      url: `${origin}/llms.txt`,
      proposed: buildLlmsTxt({ siteName, summary, pages: crawl.pages }),
      currentValue: null,
      rationale: "Upload this file to the root of your site as /llms.txt so AI assistants get a curated map of your key pages.",
    });
  }

  if (crawl.homepage && crawl.homepage.schemaTypes.length === 0) {
    fixes.push({
      field: "jsonld",
      url: crawl.homepage.url,
      proposed: buildOrganizationJsonLd({ siteName, origin, description: summary }),
      currentValue: null,
      rationale: `Paste this into the <head> of your homepage so AI engines know who you are. Check that "${siteName}" is your official name.`,
    });
  }

  // Unreviewed suggestions for problems that are now fixed are stale.
  const fixedFields = SITE_FIX_FIELDS.filter((field) => !fixes.some((f) => f.field === field));
  if (fixedFields.length) {
    await db
      .delete(drafts)
      .where(and(eq(drafts.websiteId, website.id), inArray(drafts.field, fixedFields), eq(drafts.status, "draft")));
  }

  let created = 0;
  for (const fix of fixes) {
    const [alreadyApproved] = await db
      .select({ id: drafts.id })
      .from(drafts)
      .where(
        and(
          eq(drafts.websiteId, website.id),
          eq(drafts.field, fix.field),
          eq(drafts.status, "approved"),
          eq(drafts.proposed, fix.proposed),
        ),
      )
      .limit(1);
    if (alreadyApproved) continue;
    await db.transaction(async (tx) => {
      await tx
        .delete(drafts)
        .where(and(eq(drafts.websiteId, website.id), eq(drafts.field, fix.field), eq(drafts.status, "draft")));
      await tx.insert(drafts).values({ websiteId: website.id, auditId, status: "draft", ...fix });
    });
    created++;
  }
  return created;
}

/** AI-written titles and descriptions for pages with metadata issues. Returns the number of pages drafted. */
async function writeMetaDrafts(auditId: string, website: Website, plan: Plan, crawl: CrawlResult, beat: Beat): Promise<number> {
  if (!aiEnabled() || plan.aiDraftsPerAudit <= 0) return 0;
  const db = getDb();

  const candidates = await db.execute<{
    url: string;
    title: string | null;
    description: string | null;
    text: string | null;
  }>(sql`
    select p.url, p.title, p.description, p.text_excerpt as text
    from pages p
    join issues i on i.audit_id = p.audit_id and i.url = p.url
    where p.audit_id = ${auditId}
      and p.status_code between 200 and 399
      and coalesce(p.words, 0) >= 30
      and i.code in ('TITLE_MISSING', 'TITLE_LENGTH', 'DESCRIPTION_MISSING', 'DESCRIPTION_LENGTH')
    group by p.id
    order by min(case i.severity when 'high' then 0 when 'medium' then 1 else 2 end), p.id
    limit ${plan.aiDraftsPerAudit * 3}
  `);
  if (candidates.rows.length === 0) return 0;

  // Skip pages whose title and description haven't changed since we last drafted them.
  const urls = candidates.rows.map((r) => r.url);
  const existing = await db
    .select({ url: drafts.url, field: drafts.field, currentValue: drafts.currentValue })
    .from(drafts)
    .where(and(eq(drafts.websiteId, website.id), inArray(drafts.url, urls), inArray(drafts.field, ["title", "description"])));
  const drafted = new Set(existing.map((d) => `${d.url}\u0000${d.field}\u0000${d.currentValue ?? ""}`));
  const todo = candidates.rows
    .filter(
      (p) =>
        !(
          drafted.has(`${p.url}\u0000title\u0000${p.title ?? ""}`) &&
          drafted.has(`${p.url}\u0000description\u0000${p.description ?? ""}`)
        ),
    )
    .slice(0, plan.aiDraftsPerAudit);

  let created = 0;
  let consecutiveErrors = 0;
  let stop = false;
  await runPool(todo, 3, async (page) => {
    if (stop) return;
    try {
      const draft = await draftMetadata({
        url: page.url,
        title: page.title ?? "",
        description: page.description ?? "",
        text: page.text ?? "",
      });
      consecutiveErrors = 0;
      const needsReview = draft.unsupportedClaims.length > 0;
      const rationale = needsReview
        ? `${draft.rationale} Review before publishing: may contain unsupported claims (${draft.unsupportedClaims.join("; ")}).`
        : draft.rationale;
      await db.transaction(async (tx) => {
        await tx
          .delete(drafts)
          .where(
            and(
              eq(drafts.websiteId, website.id),
              eq(drafts.url, page.url),
              inArray(drafts.field, ["title", "description"]),
              eq(drafts.status, "draft"),
            ),
          );
        await tx.insert(drafts).values([
          {
            websiteId: website.id,
            auditId,
            url: page.url,
            field: "title",
            currentValue: page.title || null,
            proposed: draft.title,
            rationale,
            needsReview,
          },
          {
            websiteId: website.id,
            auditId,
            url: page.url,
            field: "description",
            currentValue: page.description || null,
            proposed: draft.description,
            rationale,
            needsReview,
          },
        ]);
      });
      created++;
      if (!(await beat(crawl.pagesCrawled, `Writing AI fixes (${created}/${todo.length})`))) stop = true;
    } catch (err) {
      if (err instanceof AiAuthError) {
        console.error(`[audit] ${aiProviderLabel().name} rejected the API key; skipping AI fixes. Check ${aiProviderLabel().keyVar}.`);
        stop = true;
        return;
      }
      consecutiveErrors++;
      console.warn(`[audit ${auditId}] AI draft failed for ${page.url}:`, (err as Error).message);
      if (consecutiveErrors >= 5) stop = true;
    }
  });
  return created;
}

/** Real Search Console queries for the website, when connected. Never throws: keywords work without them. */
async function searchQueriesFor(website: Website): Promise<KeywordInput["searchQueries"]> {
  if (!website.searchConsoleProperty) return [];
  try {
    const perf = await fetchPerformance(website.userId, website.searchConsoleProperty, 90);
    return perf.queries
      .filter((q) => q.query && q.impressions > 0)
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 150)
      .map((q) => ({ query: q.query, clicks: q.clicks, impressions: q.impressions, position: q.position }));
  } catch (err) {
    console.warn(`[keywords] Search Console queries unavailable for ${website.domain}:`, (err as Error).message);
    return [];
  }
}

/**
 * The AI keyword generator (paid plans): finds the keywords the website can rank for and writes
 * title, description and keyword-section fixes for the pages that should rank. Keeps the previous
 * list (and its fixes) while it's under a week old. Never throws: a failure keeps the last list.
 */
async function runKeywords(
  auditId: string,
  website: Website,
  plan: Plan,
  crawl: CrawlResult,
  visibility: VisibilityReport,
  customerQuestions: string[],
  skipNew: boolean,
  beat: Beat,
): Promise<{ plan: KeywordPlan | null; drafts: number }> {
  const db = getDb();
  const [last] = await db
    .select({ keywords: audits.keywords })
    .from(audits)
    .where(and(eq(audits.websiteId, website.id), eq(audits.status, "completed"), sql`${audits.keywords} is not null`))
    .orderBy(desc(audits.finishedAt))
    .limit(1);
  const previous = last?.keywords ?? null;
  if (!aiEnabled() || plan.keywordsPerRun <= 0) return { plan: null, drafts: 0 };
  if (skipNew) return { plan: previous, drafts: 0 };

  let result: { plan: KeywordPlan; fresh: boolean };
  try {
    result = await generateKeywords(
      {
        domain: website.domain.replace(/^www\./, ""),
        brand: visibility.brand ?? "",
        offering: visibility.offering ?? "",
        homepageText: crawl.homepage?.textExcerpt ?? "",
        pages: crawl.pages.map((p) => ({ url: p.url, title: p.title, description: p.description })),
        customerQuestions,
        searchQueries: await searchQueriesFor(website),
        count: plan.keywordsPerRun,
      },
      previous,
    );
  } catch (err) {
    console.error(`[audit ${auditId}] keyword generator failed`, err);
    return { plan: previous, drafts: 0 };
  }
  if (!result.fresh) return { plan: result.plan, drafts: 0 };

  const targets = pagesToFix(result.plan.keywords, plan.keywordPagesPerRun);
  const rows = targets.length
    ? await db
        .select({ url: pages.url, title: pages.title, description: pages.description, text: pages.textExcerpt })
        .from(pages)
        .where(and(eq(pages.auditId, auditId), inArray(pages.url, targets.map((t) => t.url))))
    : [];
  const byUrl = new Map(rows.map((r) => [r.url, r]));
  const fixedPages: string[] = [];
  let consecutiveErrors = 0;
  let stop = false;
  await runPool(targets, 3, async (target) => {
    const page = byUrl.get(target.url);
    if (stop || !page?.text) return;
    try {
      const fix = await writeKeywordPageFix({
        url: target.url,
        title: page.title ?? "",
        description: page.description ?? "",
        text: page.text,
        keywords: target.keywords,
      });
      consecutiveErrors = 0;
      const needsReview = fix.unsupportedClaims.length > 0;
      const base = `Targets the keyword "${target.keywords[0]}"${target.keywords.length > 1 ? ` (also ${target.keywords.slice(1).map((k) => `"${k}"`).join(", ")})` : ""}. ${fix.rationale}`.trim();
      const rationale = needsReview
        ? `${base} Review before publishing: may contain unsupported claims (${fix.unsupportedClaims.join("; ")}).`
        : base;
      const values: Array<typeof drafts.$inferInsert> = [
        { websiteId: website.id, auditId, url: target.url, field: "title", currentValue: page.title || null, proposed: fix.title, rationale, needsReview },
        { websiteId: website.id, auditId, url: target.url, field: "description", currentValue: page.description || null, proposed: fix.description, rationale, needsReview },
      ];
      if (fix.section) {
        // currentValue holds the start of the page text, which helps find the page's source file.
        values.push({ websiteId: website.id, auditId, url: target.url, field: "keyword_section", currentValue: page.text.slice(0, 300), proposed: fix.section, rationale, needsReview });
      }
      const fields = values.map((v) => v.field as DraftField);
      await db.transaction(async (tx) => {
        await tx
          .delete(drafts)
          .where(and(eq(drafts.websiteId, website.id), eq(drafts.url, target.url), inArray(drafts.field, fields), eq(drafts.status, "draft")));
        await tx.insert(drafts).values(values);
      });
      fixedPages.push(target.url);
      if (!(await beat(crawl.pagesCrawled, `Writing keyword fixes (${fixedPages.length}/${targets.length})`))) stop = true;
    } catch (err) {
      if (err instanceof AiAuthError) {
        stop = true;
        return;
      }
      consecutiveErrors++;
      console.warn(`[audit ${auditId}] keyword fix failed for ${target.url}:`, (err as Error).message);
      if (consecutiveErrors >= 5) stop = true;
    }
  });
  // Every page fix failed (an AI outage, say): keep the keywords, but let the next audit try again.
  const retry = targets.length > 0 && fixedPages.length === 0;
  return { plan: { ...result.plan, fixedPages, ...(retry ? { fingerprint: "" } : {}) }, drafts: fixedPages.length };
}

/** Words of visible text a page needs before an answer summary or FAQ is worth writing. */
const CONTENT_DRAFT_MIN_WORDS = 250;

/**
 * GEO content fixes: an answer-first summary and an FAQ section (with FAQPage markup) for the
 * pages AI engines find hardest to quote. Returns the number of pages drafted.
 */
async function writeContentDrafts(
  auditId: string,
  website: Website,
  plan: Plan,
  crawl: CrawlResult,
  customerQuestions: string[],
  beat: Beat,
): Promise<number> {
  if (!aiEnabled() || plan.contentDraftsPerAudit <= 0) return 0;
  const db = getDb();

  // Pages that bury the answer or have no question-led structure, worst first.
  const candidates = await db.execute<{ url: string; title: string | null; text: string | null; problems: number }>(sql`
    select p.url, p.title, p.text_excerpt as text, count(distinct i.code)::int as problems
    from pages p
    join issues i on i.audit_id = p.audit_id and i.url = p.url
    where p.audit_id = ${auditId}
      and p.status_code between 200 and 399
      and coalesce(p.words, 0) >= ${CONTENT_DRAFT_MIN_WORDS}
      and i.code in ('NO_ANSWER_FIRST', 'GEO_NO_QUESTION_HEADINGS', 'GEO_NO_LISTS_OR_TABLES', 'GEO_LONG_PARAGRAPHS')
    group by p.id
    order by count(distinct i.code) desc, p.id
    limit ${plan.contentDraftsPerAudit * 3}
  `);
  if (candidates.rows.length === 0) return 0;

  // A page keeps its existing draft (pending or applied) until its text changes.
  const urls = candidates.rows.map((r) => r.url);
  const existing = await db
    .select({ url: drafts.url, currentValue: drafts.currentValue })
    .from(drafts)
    .where(and(eq(drafts.websiteId, website.id), inArray(drafts.url, urls), inArray(drafts.field, ["answer_summary", "faq"])));
  const fingerprint = (text: string | null) => (text ?? "").slice(0, 300);
  const drafted = new Set(existing.map((d) => `${d.url}\u0000${d.currentValue ?? ""}`));
  const todo = candidates.rows.filter((p) => !drafted.has(`${p.url}\u0000${fingerprint(p.text)}`)).slice(0, plan.contentDraftsPerAudit);

  let created = 0;
  let consecutiveErrors = 0;
  let stop = false;
  await runPool(todo, 3, async (page) => {
    if (stop) return;
    try {
      const draft = await draftAnswerContent({
        url: page.url,
        title: page.title ?? "",
        text: page.text ?? "",
        customerQuestions,
      });
      consecutiveErrors = 0;
      const needsReview = draft.unsupportedClaims.length > 0;
      const rationale = needsReview
        ? `${draft.rationale} Review before publishing: may contain unsupported claims (${draft.unsupportedClaims.join("; ")}).`
        : draft.rationale;
      const rows: Array<typeof drafts.$inferInsert> = [];
      // currentValue holds the start of the page text, so the page is redrafted only when it changes.
      if (draft.answerSummary) {
        rows.push({ websiteId: website.id, auditId, url: page.url, field: "answer_summary", currentValue: fingerprint(page.text), proposed: draft.answerSummary, rationale, needsReview });
      }
      if (draft.faqs.length >= 2) {
        rows.push({ websiteId: website.id, auditId, url: page.url, field: "faq", currentValue: fingerprint(page.text), proposed: buildFaqBlock(draft.faqs), rationale, needsReview });
      }
      if (!rows.length) return;
      await db.transaction(async (tx) => {
        await tx
          .delete(drafts)
          .where(
            and(
              eq(drafts.websiteId, website.id),
              eq(drafts.url, page.url),
              inArray(drafts.field, ["answer_summary", "faq"]),
              eq(drafts.status, "draft"),
            ),
          );
        await tx.insert(drafts).values(rows);
      });
      created++;
      if (!(await beat(crawl.pagesCrawled, `Writing answer & FAQ fixes (${created}/${todo.length})`))) stop = true;
    } catch (err) {
      if (err instanceof AiAuthError) {
        stop = true;
        return;
      }
      consecutiveErrors++;
      console.warn(`[audit ${auditId}] content draft failed for ${page.url}:`, (err as Error).message);
      if (consecutiveErrors >= 5) stop = true;
    }
  });
  return created;
}
