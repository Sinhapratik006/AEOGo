import type { VisibilityReport } from "./visibility";

/* The growth plan's shape, and the measured facts shown next to it. No AI or database imports. */

export interface CompetitorInsight {
  domain: string;
  name: string;
  strengths: string;
  howToWin: string;
}

export interface PlatformPick {
  name: string;
  domain: string;
  fit: "high" | "medium";
  why: string;
  steps: string[];
  /** Ready-to-edit first post or listing text. */
  starterPost: string;
}

export interface ContentIdea {
  title: string;
  format: string;
  /** The customer question it answers. */
  question: string;
  why: string;
  outline: string[];
}

export interface Subreddit {
  /** "r/smallbusiness". */
  name: string;
  why: string;
  /** What to check in its rules before posting, such as self-promotion days. */
  rulesToCheck: string;
}

export interface WarmupStage {
  /** "Days 1–7". */
  stage: string;
  goal: string;
  actions: string[];
}

export interface RedditPost {
  subreddit: string;
  /** Such as helpful answer, discussion, case study. */
  kind: string;
  /** The question people ask Google or ChatGPT that the post is written to rank and be cited for. */
  targetQuestion?: string;
  title: string;
  body: string;
  why: string;
}

/** Reddit marketing (Agency): where to post, how to warm up the brand's own account, and ready-to-edit posts. */
export interface RedditKit {
  subreddits: Subreddit[];
  warmup: WarmupStage[];
  posts: RedditPost[];
}

export interface GrowthPlan {
  generatedAt: string;
  /** Identifies what the plan is based on. */
  fingerprint: string;
  audience: string;
  competitors: CompetitorInsight[];
  platforms: PlatformPick[];
  contentIdeas: ContentIdea[];
  /** Only on plans with Reddit marketing. */
  reddit?: RedditKit;
}

/** Same site, ignoring subdomains: en.wikipedia.org and wikipedia.org match. */
export function matchesDomain(a: string, b: string): boolean {
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

/** Questions (of those answered) where AI cited the domain. Counted from the audit, not written by the AI. */
export function questionsCiting(report: VisibilityReport, domain: string): number {
  return report.questions.filter(
    (q) =>
      !q.error &&
      (q.citedInstead.some((s) => matchesDomain(s.domain, domain)) ||
        Object.entries(q.competitorRuns ?? {}).some(([d, runs]) => runs > 0 && matchesDomain(d, domain))),
  ).length;
}

/** Whether the audit found the brand mentioned on the platform. */
export function brandFoundOn(report: VisibilityReport, domain: string): boolean {
  return (report.offsiteMentions ?? []).some((s) => matchesDomain(s.domain, domain));
}
