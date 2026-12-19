import { test } from "node:test";
import assert from "node:assert/strict";
import { compareIssues, compareQuestions, countChanges, isReportDue, type AuditDetail, type ProgressReport } from "@/lib/aeo/progress";
import { progressReportEmail } from "@/lib/email";
import type { QuestionResult, VisibilityReport } from "@/lib/aeo/visibility";

const A = "https://example.com/a";
const B = "https://example.com/b";
const page = (url: string, statusCode = 200) => ({ url, statusCode });
const issue = (url: string, code: string) => ({ url, code, severity: "medium" as const });
const detail = (pages: AuditDetail["pages"], issues: AuditDetail["issues"]): AuditDetail => ({ pages, issues });

test("an issue counts as fixed only on a page that loaded in the newer audit", () => {
  const before = detail([page(A), page(B)], [issue(A, "TITLE_MISSING"), issue(B, "TITLE_MISSING")]);
  assert.deepEqual(compareIssues(before, detail([page(A), page(B)], [])).fixed[0].urls, [A, B]);
  assert.deepEqual(compareIssues(before, detail([page(A)], [])).fixed[0].urls, [A], "B wasn't crawled");
  assert.deepEqual(compareIssues(before, detail([page(A), page(B, 500)], [])).fixed[0].urls, [A], "B is down");
});

test("a page that starts failing is a regression; a page never seen before is not", () => {
  const before = detail([page(A)], []);
  const after = detail([page(A, 404), page(B)], [issue(A, "HTTP_ERROR"), issue(B, "TITLE_MISSING")]);
  const { fixed, regressed } = compareIssues(before, after);
  assert.equal(fixed.length, 0);
  assert.deepEqual(regressed.map((r) => [r.code, r.urls]), [["HTTP_ERROR", [A]]]);
});

test("site-wide issues compare by check, and noisy or informational checks are ignored", () => {
  const llms = issue("https://example.com/llms.txt", "LLMS_TXT_MISSING");
  const before = detail([page(A)], [llms, issue(A, "SEO_CWV_LCP"), issue(A, "CRAWL_TIME_LIMIT")]);
  const { fixed } = compareIssues(before, detail([page(A)], []));
  assert.deepEqual(fixed.map((f) => f.code), ["LLMS_TXT_MISSING"]);
  assert.equal(countChanges(fixed), 1);
  const movedHost = detail([page(A)], [{ ...llms, url: "https://www.example.com/llms.txt" }]);
  assert.equal(compareIssues(before, movedHost).fixed.length, 0);
});

test("questions won and lost skip failed and newly added questions", () => {
  const q = (question: string, citedRuns: number, error?: string): QuestionResult => ({
    question,
    cited: citedRuns > 0,
    citedRuns,
    runs: 2,
    inResults: false,
    citedInstead: [],
    answer: "",
    error,
  });
  const report = (questions: QuestionResult[]) => ({ status: "completed", questions }) as VisibilityReport;
  const r = compareQuestions(
    report([q("won", 0), q("lost", 1), q("same", 2), q("failed", 2)]),
    report([q("won", 1), q("lost", 0), q("same", 1), q("failed", 0, "timeout"), q("new", 2)]),
  );
  assert.deepEqual([r.won.map((c) => c.question), r.lost.map((c) => c.question), r.compared], [["won"], ["lost"], 3]);
  assert.equal(compareQuestions(null, report([])).compared, 0);
});

test("reports are due about weekly", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
  assert.equal(isReportDue(null, now), true);
  assert.equal(isReportDue(daysAgo(5), now), false);
  assert.equal(isReportDue(daysAgo(7), now), true);
});

test("the progress email reports losses too and escapes HTML", () => {
  process.env.APP_URL ??= "http://localhost:3000";
  const report: ProgressReport = {
    since: new Date("2026-12-12T00:00:00Z"),
    scores: [
      { label: "AEO", before: 60, after: 72 },
      { label: "SEO", before: null, after: 80 },
    ],
    fixed: [{ code: "X", title: "Missing <title>", severity: "high", urls: [A, B] }],
    regressed: null,
    questionsWon: [],
    questionsLost: [{ question: "best shoes", before: { cited: 1, runs: 2 }, after: { cited: 0, runs: 2 } }],
    questionsCompared: 1,
    standings: [{ domain: null, cited: 1, runs: 4, before: null }],
    nextAction: null,
  };
  const mail = progressReportEmail("a@b.co", "Sam", "example.com", "id", report);
  assert.equal(mail.subject, "example.com: 1 AI answer lost, 2 fixes confirmed");
  assert.match(mail.text, /AEO: 72\/100 \(\+12\)/);
  assert.match(mail.text, /SEO: 80\/100\n/);
  assert.match(mail.text, /You: cited in 1 of 4 AI answers/);
  assert.match(mail.html, /Missing &lt;title&gt; \(2 pages\)/);
});
