import { test } from "node:test";
import assert from "node:assert/strict";
import { compareScores, compareStandings } from "@/lib/aeo/progress";
import { parseCompetitors, parseQuestions, trackingForPlan } from "@/lib/aeo/tracking";
import type { QuestionResult, VisibilityReport } from "@/lib/aeo/visibility";
import { PLANS } from "@/lib/plans";

test("questions are cleaned, deduplicated and limited by plan; an empty list hands the choice back to AI", () => {
  assert.deepEqual(parseQuestions(["  best   shoes for running? ", "Best shoes for running?", ""], 5), {
    ok: true,
    value: ["best shoes for running?"],
  });
  assert.deepEqual(parseQuestions(["", " "], 5), { ok: true, value: null });
  assert.equal(parseQuestions(["best shoes one", "best shoes two"], 1).ok, false);
  assert.equal(parseQuestions(["short"], 5).ok, false);
  assert.equal(parseQuestions(["x".repeat(201)], 5).ok, false);
  assert.equal(parseQuestions("best shoes", 5).ok, false);
  assert.equal(parseQuestions([1], 5).ok, false);
});

test("competitors are normalized to domains; the customer's own site is refused", () => {
  assert.deepEqual(parseCompetitors(["https://www.Rival.com/pricing", "rival.com", "shop.other.co"], 2, "example.com"), {
    ok: true,
    value: ["rival.com", "shop.other.co"],
  });
  assert.equal(parseCompetitors(["www.example.com"], 2, "example.com").ok, false);
  assert.equal(parseCompetitors(["not a site"], 2, "example.com").ok, false);
  assert.equal(parseCompetitors(["a.com", "b.com"], 1, "example.com").ok, false);
});

test("saved choices are cut to the current plan after a downgrade", () => {
  const site = { trackedQuestions: Array.from({ length: 12 }, (_, i) => `question number ${i}`), competitors: ["a.com", "b.com", "c.com"] };
  assert.equal(trackingForPlan(site, PLANS.starter).questions?.length, PLANS.starter.visibilityQuestions);
  assert.equal(trackingForPlan(site, PLANS.starter).competitors.length, PLANS.starter.maxCompetitors);
  assert.deepEqual(trackingForPlan(site, PLANS.free), { questions: null, competitors: [] });
});

const q = (question: string, citedRuns: number, competitorRuns?: Record<string, number>, error?: string): QuestionResult => ({
  question,
  cited: citedRuns > 0,
  citedRuns,
  runs: 2,
  inResults: false,
  citedInstead: [],
  answer: "",
  competitorRuns,
  error,
});
const report = (questions: QuestionResult[], competitors?: string[]) =>
  ({ status: "completed", questions, competitors }) as VisibilityReport;

test("standings rank you against competitors and skip questions that failed", () => {
  const after = report([q("a", 1, { "x.com": 2 }), q("b", 0, { "x.com": 1 }), q("c", 0, undefined, "timeout")], ["x.com", "new.com"]);
  const before = report([q("a", 0, { "x.com": 2 }), q("b", 0, { "x.com": 2 }), q("c", 0, { "x.com": 0 })], ["x.com"]);
  assert.deepEqual(compareStandings(before, after), [
    { domain: "x.com", cited: 3, runs: 4, before: { cited: 4, runs: 6 } },
    { domain: null, cited: 1, runs: 4, before: { cited: 0, runs: 6 } },
    { domain: "new.com", cited: 0, runs: 4, before: null },
  ]);
  assert.deepEqual(compareStandings(before, report([q("a", 1)])), [], "no competitors chosen");
});

test("changing the questions stops the visibility score being compared", () => {
  const audit = (visibilityScore: number, questions: string[]) => ({
    visibilityScore,
    scoring: null,
    score: 50,
    seoScore: 50,
    geoScore: 50,
    visibility: report(questions.map((x) => q(x, 1))),
  });
  assert.equal(compareScores(audit(20, ["a", "b"]), audit(80, ["B", "a"]))[0].before, 20);
  assert.equal(compareScores(audit(20, ["a", "b"]), audit(80, ["a", "c"]))[0].before, null);
  const standings = compareStandings(report([q("a", 1)], ["x.com"]), report([q("c", 1)], ["x.com"]));
  assert.ok(standings.every((s) => s.before === null));
});
