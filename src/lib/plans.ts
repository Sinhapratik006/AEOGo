import { PLAN_IDS, type PlanId } from "./constants";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** Display price in USD. The amount actually charged comes from the Dodo product. */
  priceMonthly: number;
  /** Websites one subscription to this plan covers. */
  maxWebsites: number;
  /** Maximum pages crawled per audit. */
  maxPages: number;
  /** Hours between automatic re-audits. */
  auditIntervalHours: number;
  /** Maximum AI-written metadata fixes per audit. */
  aiDraftsPerAudit: number;
  /** Customer questions asked to AI search per audit to measure real visibility. */
  visibilityQuestions: number;
  /** Times each question is asked on each AI engine; repeats turn noisy single answers into a citation rate. */
  visibilityRuns: number;
  /** Pages measured with Google PageSpeed Insights (Core Web Vitals) per audit. */
  speedChecks: number;
  /** AI-written answer-first summaries and FAQ sections per audit. */
  contentDraftsPerAudit: number;
  /** Manual "run audit now" requests allowed per `manualAuditWindowHours`. */
  manualAuditsPerDay: number;
  /** Window the manual audit allowance resets over: 24 (daily) or 168 (weekly). */
  manualAuditWindowHours: number;
  /** Checks of commits pushed to a connected GitHub repo per 24 hours. 0: not included. */
  commitAuditsPerDay: number;
  /** Emails a progress report about once a week. */
  progressEmails: boolean;
  /** Key pages the AI reads and grades for the AEO, SEO and GEO scores. */
  aiReviewPages: number;
  /** Customers can replace the AI-picked visibility questions with their own. */
  customQuestions: boolean;
  /** Competitors compared in AI answers. */
  maxCompetitors: number;
  /** Competitors, platforms, content ideas and brand vision fixes shown (each). */
  growthPlanItems: number;
  /** SEO analytics: Google Search Console data with AI page fixes and question answers. */
  seoAnalytics: boolean;
  /** AI page fixes, answer drafts and AI search lookups in SEO analytics, per website per 24 hours. */
  searchAnswersPerDay: number;
  /** Fixes applied as a GitHub pull request the customer's developer reviews and merges. */
  githubPullRequests: boolean;
  /** Pull requests opened per website in any 30 days (failed or empty runs don't count). */
  githubPullRequestsPerMonth: number;
  /** Page files AI may add new content to in one pull request. */
  aiPagesPerPullRequest: number;
  highlighted?: boolean;
  features: string[];
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Try CrawlSite.si on one website at no cost.",
    priceMonthly: 0,
    maxWebsites: 1,
    maxPages: 10,
    auditIntervalHours: 24 * 7,
    aiDraftsPerAudit: 0,
    visibilityQuestions: 3,
    visibilityRuns: 1,
    speedChecks: 1,
    contentDraftsPerAudit: 1,
    manualAuditsPerDay: 1,
    manualAuditWindowHours: 168,
    commitAuditsPerDay: 0,
    progressEmails: false,
    aiReviewPages: 1,
    customQuestions: false,
    maxCompetitors: 0,
    growthPlanItems: 1,
    seoAnalytics: false,
    githubPullRequests: false,
    githubPullRequestsPerMonth: 0,
    aiPagesPerPullRequest: 0,
    searchAnswersPerDay: 0,
    features: [
      "1 website, up to 10 pages per audit",
      "Weekly automated AEO, SEO & GEO audits",
      "AI crawler access, robots.txt & firewall checks",
      "Real AI visibility check on 3 customer questions",
      "Claude AI content review of your homepage",
      "Your biggest issues, plus your top competitor and marketing platform",
      "See how AI describes you compared with your vision",
      "Core Web Vitals for your homepage",
      "llms.txt and schema markup generator",
      "AEO, SEO & GEO score tracking",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For small sites taking their first step into AI search.",
    priceMonthly: 9,
    maxWebsites: 1,
    maxPages: 100,
    auditIntervalHours: 24 * 7,
    aiDraftsPerAudit: 20,
    visibilityQuestions: 5,
    visibilityRuns: 2,
    speedChecks: 3,
    contentDraftsPerAudit: 5,
    manualAuditsPerDay: 1,
    manualAuditWindowHours: 24,
    commitAuditsPerDay: 5,
    progressEmails: true,
    aiReviewPages: 3,
    customQuestions: true,
    maxCompetitors: 2,
    growthPlanItems: 10,
    seoAnalytics: true,
    githubPullRequests: true,
    githubPullRequestsPerMonth: 4,
    aiPagesPerPullRequest: 3,
    searchAnswersPerDay: 20,
    features: [],
  },
  growth: {
    id: "growth",
    name: "Growth",
    tagline: "For growing businesses that want to be cited by AI answers.",
    priceMonthly: 29,
    maxWebsites: 2,
    maxPages: 500,
    auditIntervalHours: 72,
    aiDraftsPerAudit: 60,
    visibilityQuestions: 8,
    visibilityRuns: 2,
    speedChecks: 5,
    contentDraftsPerAudit: 15,
    manualAuditsPerDay: 3,
    manualAuditWindowHours: 24,
    commitAuditsPerDay: 10,
    progressEmails: true,
    aiReviewPages: 5,
    customQuestions: true,
    maxCompetitors: 5,
    growthPlanItems: 10,
    seoAnalytics: true,
    githubPullRequests: true,
    githubPullRequestsPerMonth: 12,
    aiPagesPerPullRequest: 10,
    searchAnswersPerDay: 50,
    highlighted: true,
    features: [],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For content-heavy sites that compete for every AI answer.",
    priceMonthly: 79,
    maxWebsites: 3,
    maxPages: 2000,
    auditIntervalHours: 24,
    aiDraftsPerAudit: 150,
    visibilityQuestions: 12,
    visibilityRuns: 3,
    speedChecks: 10,
    contentDraftsPerAudit: 40,
    manualAuditsPerDay: 10,
    manualAuditWindowHours: 24,
    commitAuditsPerDay: 25,
    progressEmails: true,
    aiReviewPages: 8,
    customQuestions: true,
    maxCompetitors: 10,
    growthPlanItems: 10,
    seoAnalytics: true,
    githubPullRequests: true,
    githubPullRequestsPerMonth: 40,
    aiPagesPerPullRequest: 25,
    searchAnswersPerDay: 150,
    features: [],
  },
};

/**
 * Every paid plan lists the same features in the same order, each with its own numbers, so a bigger
 * plan visibly gets more of everything. Built from the plan's limits so the text can't drift.
 */
function paidFeatures(p: Plan, extras: string[] = []): string[] {
  const n = (value: number) => value.toLocaleString("en-US");
  const days = p.auditIntervalHours / 24;
  const audits = days <= 1 ? "Daily automated AEO, SEO & GEO audits" : days < 7 ? `Automated AEO, SEO & GEO audits every ${days} days` : "Weekly automated AEO, SEO & GEO audits";
  const growthPlan = days <= 1 ? "Daily growth plan" : days < 7 ? `Growth plan every ${days} days` : "Weekly growth plan";
  const manual = manualAuditLabel(p);
  return [
    `${websitesLabel(p.maxWebsites)}, up to ${n(p.maxPages)} pages per audit${p.maxWebsites > 1 ? " each" : ""}`,
    audits,
    `${manual[0].toUpperCase()}${manual.slice(1)}`,
    `${p.aiDraftsPerAudit} AI-written title & description fixes per audit`,
    `${p.contentDraftsPerAudit} AI-written answer & FAQ blocks per audit`,
    `AI visibility tracking: ${p.visibilityQuestions} questions, asked ${p.visibilityRuns === 2 ? "twice" : `${p.visibilityRuns} times`} each`,
    `Choose your own questions and compare with ${p.maxCompetitors} competitors in AI answers`,
    `Claude AI content review of ${p.aiReviewPages} key pages`,
    `${growthPlan}: competitors, best platforms to market on, ready-to-edit posts & content ideas`,
    "Brand vision: every fix to make AI describe you the way you want",
    `SEO analytics: your Google Search Console clicks, rankings and searches, with ${p.searchAnswersPerDay} AI page fixes a day, exported as CSV`,
    `${p.githubPullRequestsPerMonth} GitHub pull requests a month: crawlsite-si[bot] puts your fixes in the code, with AI adding new content to ${p.aiPagesPerPullRequest} pages each`,
    `GitHub commit checks: a dated AEO, SEO & GEO fix list, up to ${p.commitAuditsPerDay} a day`,
    "Weekly progress email: problems fixed, AI answers won & lost",
    `Core Web Vitals on ${p.speedChecks} key pages`,
    "AI crawler access, robots.txt & firewall checks",
    "llms.txt and schema markup generator",
    "CSV export of every issue",
    "AEO, SEO & GEO score tracking",
    ...extras,
  ];
}

PLANS.starter.features = paidFeatures(PLANS.starter);
PLANS.growth.features = paidFeatures(PLANS.growth);
PLANS.pro.features = paidFeatures(PLANS.pro, ["Priority crawling queue: your audits run first"]);

export const PLAN_LIST: Plan[] = PLAN_IDS.map((id) => PLANS[id]);

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value);
}

export function getPlan(id: PlanId): Plan {
  return PLANS[id];
}

export function websitesLabel(count: number): string {
  return count === 1 ? "1 website" : `${count} websites`;
}

export function auditIntervalLabel(hours: number): string {
  if (hours % (24 * 7) === 0) {
    const weeks = hours / (24 * 7);
    return weeks === 1 ? "Weekly" : `Every ${weeks} weeks`;
  }
  if (hours % 24 === 0) {
    const days = hours / 24;
    return days === 1 ? "Daily" : `Every ${days} days`;
  }
  return `Every ${hours} hours`;
}

/** "1 on-demand audit per week", "3 on-demand audits per day". */
export function manualAuditLabel(plan: Pick<Plan, "manualAuditsPerDay" | "manualAuditWindowHours">): string {
  const n = plan.manualAuditsPerDay;
  const period = plan.manualAuditWindowHours >= 168 ? "week" : "day";
  return `${n} on-demand audit${n === 1 ? "" : "s"} per ${period}`;
}

/** SEO analytics is a paid-plan feature; admins can use it on any plan to support customers. */
export function canUseSeoAnalytics(plan: PlanId, isAdmin = false): boolean {
  return isAdmin || PLANS[plan].seoAnalytics;
}

export const SEO_ANALYTICS_PLAN_MESSAGE = "SEO analytics is included in the Starter, Growth and Pro plans. Upgrade this website to use it.";

/** GitHub pull requests are a paid-plan feature; admins can use them on any plan. */
export function canUseGithubPullRequests(plan: PlanId, isAdmin = false): boolean {
  return isAdmin || PLANS[plan].githubPullRequests;
}

export const GITHUB_PLAN_MESSAGE =
  "Fixes as GitHub pull requests are included in the Starter, Growth and Pro plans. Upgrade this website to use them.";

/** Pull request allowance for a website. Admins get at least Pro's, on any plan, to support customers. */
export function githubLimits(plan: PlanId, isAdmin = false): { perMonth: number; aiPages: number } {
  const own = PLANS[plan];
  const pro = PLANS.pro;
  return isAdmin
    ? {
        perMonth: Math.max(own.githubPullRequestsPerMonth, pro.githubPullRequestsPerMonth),
        aiPages: Math.max(own.aiPagesPerPullRequest, pro.aiPagesPerPullRequest),
      }
    : { perMonth: own.githubPullRequestsPerMonth, aiPages: own.aiPagesPerPullRequest };
}
