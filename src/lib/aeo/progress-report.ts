import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { issues, pages, type Audit } from "@/db/schema";
import { compareIssues, compareQuestions, compareScores, compareStandings, type AuditDetail, type ProgressReport } from "./progress";

export async function loadDetail(auditId: string): Promise<AuditDetail> {
  const db = getDb();
  const [pageRows, issueRows] = await Promise.all([
    db.select({ url: pages.url, statusCode: pages.statusCode }).from(pages).where(eq(pages.auditId, auditId)),
    db.select({ url: issues.url, code: issues.code, severity: issues.severity }).from(issues).where(eq(issues.auditId, auditId)),
  ]);
  return { pages: pageRows, issues: issueRows };
}

/** Compares two completed audits of the same website. */
export async function buildProgressReport(before: Audit, after: Audit): Promise<ProgressReport> {
  const [oldDetail, newDetail] = await Promise.all([loadDetail(before.id), loadDetail(after.id)]);
  // The worker deletes page-level detail of old audits; without it nothing can be called fixed.
  const diff = oldDetail.pages.length && newDetail.pages.length ? compareIssues(oldDetail, newDetail) : null;
  const questions = compareQuestions(before.visibility, after.visibility);
  return {
    since: before.finishedAt,
    scores: compareScores(before, after),
    fixed: diff?.fixed ?? null,
    regressed: diff?.regressed ?? null,
    questionsWon: questions.won,
    questionsLost: questions.lost,
    questionsCompared: questions.compared,
    standings: compareStandings(before.visibility, after.visibility),
    nextAction: after.visibility?.status === "completed" ? (after.visibility.actions[0] ?? null) : null,
  };
}
