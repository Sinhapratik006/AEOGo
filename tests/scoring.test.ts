import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePillar } from "@/lib/aeo/ai-review";
import { compareScores } from "@/lib/aeo/progress";
import { buildScoring, PILLARS, REVIEW_CRITERIA, sameScoring, type AiReview, type Pillar, type Scoring } from "@/lib/aeo/scoring";

const open = { aiBlocked: 0, searchBlocked: 0, homepageNoindex: false };
const checks = { aeo: 90, seo: 60, geo: 100 };
const pillar = (p: Pillar, grade: number) => ({
  criteria: Object.fromEntries(REVIEW_CRITERIA[p].map((c) => [c.id, { score: grade, reason: "" }])),
  improvements: [],
});
const review = (grade: number): AiReview => ({
  engine: "anthropic",
  reviewedAt: "2026-12-19T00:00:00Z",
  urls: [],
  fingerprint: "x",
  pillars: { aeo: pillar("aeo", grade), seo: pillar("seo", grade), geo: pillar("geo", grade) },
});
const finals = (s: Scoring) => PILLARS.map((p) => s.pillars[p].final);

test("scores are 70% checks and 30% AI review; without a review the checks count fully", () => {
  assert.deepEqual(finals(buildScoring(checks, review(2), open)), [69, 48, 76]);
  assert.deepEqual(finals(buildScoring(checks, null, open)), [90, 60, 100]);
});

test("blocked crawlers limit the scores they affect, in proportion", () => {
  assert.deepEqual(finals(buildScoring(checks, null, { ...open, aiBlocked: 1 })), [40, 60, 40]);
  assert.deepEqual(finals(buildScoring(checks, null, { ...open, aiBlocked: 0.25 })), [85, 60, 85]);
  assert.deepEqual(finals(buildScoring(checks, null, { ...open, searchBlocked: 1 })), [90, 40, 100]);
  assert.deepEqual(finals(buildScoring(checks, null, { ...open, homepageNoindex: true })), [90, 40, 100]);
  assert.equal(buildScoring({ ...checks, aeo: 20 }, null, { ...open, aiBlocked: 1 }).pillars.aeo.final, 20, "never raises a score");
});

test("AI grades are clamped, and a missing grade is an error instead of a zero", () => {
  const raw = {
    direct_answers: { score: 14, reason: " ok " },
    question_coverage: { score: -3, reason: "" },
    clarity: { score: 5, reason: "fine" },
    improvements: ["a", "", 3, "b", "c", "d"],
  };
  const parsed = parsePillar("aeo", raw);
  assert.deepEqual([parsed.criteria.direct_answers, parsed.criteria.question_coverage.score], [{ score: 10, reason: "ok" }, 0]);
  assert.deepEqual(parsed.improvements, ["a", "b", "c"]);
  assert.throws(() => parsePillar("aeo", { ...raw, clarity: undefined }), /aeo\.clarity/);
});

test("scores from different formulas aren't compared", () => {
  const withReview = buildScoring(checks, review(5), open);
  const without = buildScoring(checks, null, open);
  assert.equal(sameScoring(withReview, withReview), true);
  assert.equal(sameScoring(withReview, without), false);
  assert.equal(sameScoring(null, without), false);
  assert.equal(sameScoring(null, null), true);
  const audit = (scoring: Scoring | null) => ({ scoring, score: 80, seoScore: 70, geoScore: 60, visibilityScore: null, visibility: null });
  assert.deepEqual(compareScores(audit(null), audit(withReview)).slice(1).map((s) => s.before), [null, null, null]);
  assert.deepEqual(compareScores(audit(withReview), audit(withReview)).slice(1).map((s) => s.before), [80, 70, 60]);
});
