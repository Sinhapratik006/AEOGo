import type { Audit } from "@/db/schema";
import type { Severity } from "../constants";
import { INFORMATIONAL_CODES, issueInfo, SEVERITY_RANK } from "./issues";
import { sameScoring } from "./scoring";
import type { QuestionResult, VisibilityAction, VisibilityReport } from "./visibility";

/*
 * Progress reports: what actually changed between two audits. Every claim here is shown to
 * customers as proof of results, so anything that can't be confirmed is left out.
 * No database imports: lib/email uses this, and client components import lib/email.
 */

/**
 * Measurements that move on their own from run to run (lab speed, response times, one-off
 * network failures). Their coming and going isn't something the customer fixed or broke.
 */
const NOISY_CODES = new Set([
  "FETCH_FAILED",
  "SEO_SLOW_RESPONSE",
  "SEO_CWV_LCP",
  "SEO_CWV_INP",
  "SEO_CWV_CLS",
  "SEO_MOBILE_PERFORMANCE",
]);

export interface AuditDetail {
  pages: Array<{ url: string; statusCode: number | null }>;
  issues: Array<{ url: string; code: string; severity: Severity }>;
}

export interface IssueChange {
  code: string;
  title: string;
  severity: Severity;
  /** Pages affected. Empty for site-wide checks. */
  urls: string[];
}

export interface QuestionChange {
  question: string;
  before: { cited: number; runs: number };
  after: { cited: number; runs: number };
}

export interface ScoreChange {
  label: string;
  before: number | null;
  after: number | null;
}

export interface ProgressReport {
  since: Date | null;
  scores: ScoreChange[];
  /** Null when the older audit's page-level detail is no longer stored. */
  fixed: IssueChange[] | null;
  regressed: IssueChange[] | null;
  /** Customer questions where AI search cites the site now and didn't before, and the reverse. */
  questionsWon: QuestionChange[];
  questionsLost: QuestionChange[];
  /** Questions measured in both audits. */
  questionsCompared: number;
  /** The site against its chosen competitors. */
  standings: Standing[];
  nextAction: VisibilityAction | null;
}

const isHealthy = (statusCode: number | null) => statusCode !== null && statusCode >= 200 && statusCode < 400;

/**
 * Issues in `from` that are gone in `to`. A page's issue only counts as gone when that page loaded
 * in `to`: a page that wasn't reached proves nothing. Site-wide issues must be gone altogether.
 */
function goneIssues(from: AuditDetail, to: AuditDetail): IssueChange[] {
  const fromPages = new Set(from.pages.map((p) => p.url));
  const toPages = new Set(to.pages.filter((p) => isHealthy(p.statusCode)).map((p) => p.url));
  const toCodes = new Set(to.issues.map((i) => i.code));
  const toKeys = new Set(to.issues.map((i) => `${i.code} ${i.url}`));

  const byCode = new Map<string, { severity: Severity; urls: Set<string> }>();
  for (const issue of from.issues) {
    if (INFORMATIONAL_CODES.has(issue.code) || NOISY_CODES.has(issue.code)) continue;
    const onPage = fromPages.has(issue.url);
    const gone = onPage
      ? toPages.has(issue.url) && !toKeys.has(`${issue.code} ${issue.url}`)
      : !toCodes.has(issue.code);
    if (!gone) continue;
    const entry = byCode.get(issue.code) ?? { severity: issue.severity, urls: new Set<string>() };
    if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[entry.severity]) entry.severity = issue.severity;
    if (onPage) entry.urls.add(issue.url);
    byCode.set(issue.code, entry);
  }
  return [...byCode.entries()]
    .map(([code, e]) => ({ code, title: issueInfo(code).title, severity: e.severity, urls: [...e.urls] }))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.urls.length - a.urls.length);
}

export function compareIssues(before: AuditDetail, after: AuditDetail): { fixed: IssueChange[]; regressed: IssueChange[] } {
  // Regressions are the same comparison backwards: in `after`, not in `before`, on pages that worked before.
  return { fixed: goneIssues(before, after), regressed: goneIssues(after, before) };
}

const citations = (q: QuestionResult) => ({ cited: q.citedRuns ?? (q.cited ? 1 : 0), runs: q.runs ?? 1 });

export function compareQuestions(
  before: VisibilityReport | null | undefined,
  after: VisibilityReport | null | undefined,
): { won: QuestionChange[]; lost: QuestionChange[]; compared: number } {
  const won: QuestionChange[] = [];
  const lost: QuestionChange[] = [];
  let compared = 0;
  if (before?.status === "completed" && after?.status === "completed") {
    const prior = new Map(before.questions.filter((q) => !q.error).map((q) => [q.question.toLowerCase(), q]));
    for (const q of after.questions) {
      const old = prior.get(q.question.toLowerCase());
      if (!old || q.error) continue;
      compared++;
      const change = { question: q.question, before: citations(old), after: citations(q) };
      if (change.before.cited === 0 && change.after.cited > 0) won.push(change);
      if (change.before.cited > 0 && change.after.cited === 0) lost.push(change);
    }
  }
  return { won, lost, compared };
}

/** True when both lists hold the same questions, so their results can be compared. */
export function sameQuestions(a: Array<{ question: string }>, b: Array<{ question: string }>): boolean {
  const keys = (list: Array<{ question: string }>) => [...new Set(list.map((q) => q.question.toLowerCase()))].sort().join("\n");
  return keys(a) === keys(b);
}

export interface Standing {
  /** Null for the customer's own site. */
  domain: string | null;
  /** Answers citing the site, out of all answers collected. */
  cited: number;
  runs: number;
  /** Null when the earlier audit didn't measure the same thing. */
  before: { cited: number; runs: number } | null;
}

function tally(report: VisibilityReport, domain: string | null): { cited: number; runs: number } {
  const answered = report.questions.filter((q) => !q.error);
  return {
    cited: answered.reduce((n, q) => n + (domain === null ? citations(q).cited : (q.competitorRuns?.[domain] ?? 0)), 0),
    runs: answered.reduce((n, q) => n + citations(q).runs, 0),
  };
}

/** The site and its chosen competitors, most cited first. Empty when no competitors were tracked. */
export function compareStandings(
  before: VisibilityReport | null | undefined,
  after: VisibilityReport | null | undefined,
): Standing[] {
  if (after?.status !== "completed" || !after.competitors?.length) return [];
  const prior = before?.status === "completed" && sameQuestions(before.questions, after.questions) ? before : null;
  return [null, ...after.competitors]
    .map((domain) => ({
      domain,
      ...tally(after, domain),
      before: prior && (domain === null || prior.competitors?.includes(domain)) ? tally(prior, domain) : null,
    }))
    .sort((a, b) => b.cited - a.cited);
}

type ScoredAudit = Pick<Audit, "visibility" | "visibilityScore" | "scoring" | "score" | "seoScore" | "geoScore">;

export function compareScores(before: ScoredAudit, after: ScoredAudit): ScoreChange[] {
  // A score for different questions measures something else, so it isn't a before and after.
  const comparable = sameQuestions(before.visibility?.questions ?? [], after.visibility?.questions ?? []);
  const sameFormula = sameScoring(before.scoring, after.scoring);
  return [
    { label: "Real visibility", before: comparable ? before.visibilityScore : null, after: after.visibilityScore },
    { label: "AEO", before: sameFormula ? before.score : null, after: after.score },
    { label: "SEO", before: sameFormula ? before.seoScore : null, after: after.seoScore },
    { label: "GEO", before: sameFormula ? before.geoScore : null, after: after.geoScore },
  ];
}

/** One per affected page, plus one per site-wide check. */
export function countChanges(changes: IssueChange[]): number {
  return changes.reduce((n, c) => n + Math.max(1, c.urls.length), 0);
}

/** Audits run up to daily; reports go out at most this often (about weekly on every plan's schedule). */
const REPORT_INTERVAL_MS = 6 * 24 * 3_600_000;

export function isReportDue(lastReportAt: Date | null, now: Date): boolean {
  return !lastReportAt || now.getTime() - lastReportAt.getTime() >= REPORT_INTERVAL_MS;
}
