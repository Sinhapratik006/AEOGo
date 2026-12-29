import { PLAN_IDS, type BillingInterval, type PlanId } from "./constants";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** Display price in USD. The amount actually charged comes from the Dodo product. */
  priceMonthly: number;
  /** Display price in USD for a year paid up front (two months free). 0: no yearly billing (Free, Agency). */
  priceYearly: number;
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
  /** Keywords the AI keyword generator finds for the website in each run. 0: not included. */
  keywordsPerRun: number;
  /** Pages that get keyword fixes (title, description, keyword section) in each run. */
  keywordPagesPerRun: number;
  /** Ready-to-edit Reddit posts (with subreddits and an account warm-up plan) in each growth plan. 0: not included. */
  redditPosts: number;
  highlighted?: boolean;
  /** The plan's headline feature, shown first on its card and highlighted, as a title and points. */
  spotlight?: { title: string; points: string[] };
  features: string[];
}

/** Pro's plan. Agency copies it and adds Reddit marketing. */
const PRO_LIMITS: Omit<Plan, "features"> = {
  id: "pro",
  name: "Pro",
  tagline: "For content-heavy sites that compete for every AI answer.",
  priceMonthly: 79,
  priceYearly: 790,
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
  redditPosts: 0,
  keywordsPerRun: 100,
  keywordPagesPerRun: 30,
  searchAnswersPerDay: 150,
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Try CrawlSite.si on one website at no cost.",
    priceMonthly: 0,
    priceYearly: 0,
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
    redditPosts: 0,
    keywordsPerRun: 0,
    keywordPagesPerRun: 0,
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
    priceYearly: 90,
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
    redditPosts: 0,
    keywordsPerRun: 25,
    keywordPagesPerRun: 5,
    searchAnswersPerDay: 20,
    features: [],
  },
  growth: {
    id: "growth",
    name: "Growth",
    tagline: "For growing businesses that want to be cited by AI answers.",
    priceMonthly: 29,
    priceYearly: 290,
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
    redditPosts: 0,
    keywordsPerRun: 50,
    keywordPagesPerRun: 15,
    searchAnswersPerDay: 50,
    highlighted: true,
    features: [],
  },
  pro: { ...PRO_LIMITS, features: [] },
  agency: {
    // Everything in Pro, plus Reddit marketing.
    ...PRO_LIMITS,
    id: "agency",
    name: "Agency",
    tagline: "Everything in Pro, plus Reddit marketing to get your brand into the threads AI cites.",
    priceMonthly: 800,
    // Monthly billing only.
    priceYearly: 0,
    redditPosts: 10,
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
    `AI keyword generator: ${p.keywordsPerRun} keywords for your niche every week, each matched to the page that should rank, with new titles, descriptions and content written for ${p.keywordPagesPerRun} pages`,
    `SEO analytics: your Google Search Console clicks, rankings and searches, with ${p.searchAnswersPerDay} AI page fixes a day, exported as CSV`,
    `${p.githubPullRequestsPerMonth} GitHub pull requests a month: crawlsite-si[bot] puts every fix in your code, keyword fixes included, with AI adding new content to ${p.aiPagesPerPullRequest} pages each`,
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
PLANS.pro.features = paidFeatures(PLANS.pro, ["Priority crawling queue: your audits run ahead of Starter and Growth"]);
PLANS.agency.features = paidFeatures(PLANS.agency, ["Priority crawling queue: your audits run ahead of Starter and Growth"]);
PLANS.agency.spotlight = {
  title: "Reddit marketing",
  points: [
    `${PLANS.agency.redditPosts} ready-to-post Reddit posts every week`,
    "Written to rank in Google and get cited by ChatGPT",
    "The subreddits where your customers ask questions",
    "A step-by-step warm-up plan for your account",
  ],
};

/**
 * Whether new customers can buy the plan. The old single-customer Agency plan can't be bought any
 * more (agency-plans.ts replaced it), but keeps working for websites already on it.
 */
export function isPlanForSale(id: PlanId): boolean {
  return id !== "agency";
}

/** The plans on sale, for pricing and plan pickers. */
export const PLAN_LIST: Plan[] = PLAN_IDS.filter(isPlanForSale).map((id) => PLANS[id]);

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

/** "Starter, Growth and Pro": the paid plans on sale, for messages about what they include. */
export const PAID_PLAN_NAMES = (() => {
  const names = PLAN_LIST.filter((p) => p.id !== "free").map((p) => p.name);
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
})();

/** Whether the plan can be paid yearly. */
export function hasYearly(plan: Plan): boolean {
  return plan.priceYearly > 0;
}

/** Paid plans that can be billed yearly, for messages: "Starter, Growth and Pro". */
export const YEARLY_PLAN_NAMES = (() => {
  const names = PLAN_LIST.filter(hasYearly).map((p) => p.name);
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
})();

/** The interval a checkout really uses: yearly only for plans that offer it. */
export function billingFor(plan: Plan, requested: BillingInterval): BillingInterval {
  return requested === "yearly" && hasYearly(plan) ? "yearly" : "monthly";
}

/** Price for one billing period: "$29/month" or "$290/year". */
export function priceLabel(plan: Plan, interval: BillingInterval): string {
  return interval === "yearly" ? `$${plan.priceYearly.toLocaleString("en-US")}/year` : `$${plan.priceMonthly}/month`;
}

/** What a yearly plan costs per month, rounded to cents: 290 → "24.17". */
export function yearlyPerMonth(plan: Plan): string {
  return (plan.priceYearly / 12).toFixed(2).replace(/\.00$/, "");
}

/** Months saved by paying yearly (2 for every paid plan). */
export function yearlySavingMonths(plan: Plan): number {
  return plan.priceMonthly > 0 ? Math.round(12 - plan.priceYearly / plan.priceMonthly) : 0;
}

export const SEO_ANALYTICS_PLAN_MESSAGE = `SEO analytics is included in the ${PAID_PLAN_NAMES} plans. Upgrade this website to use it.`;

/** GitHub pull requests are a paid-plan feature; admins can use them on any plan. */
export function canUseGithubPullRequests(plan: PlanId, isAdmin = false): boolean {
  return isAdmin || PLANS[plan].githubPullRequests;
}

export const GITHUB_PLAN_MESSAGE = `Fixes as GitHub pull requests are included in the ${PAID_PLAN_NAMES} plans. Upgrade this website to use them.`;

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
