import assert from "node:assert";
import { test } from "node:test";
import type { KeywordIdea } from "@/lib/aeo/keyword-plan";
import { keywordMoves, trendOf, type TrendAudit } from "@/lib/aeo/trend";

const day = (n: number) => new Date(Date.UTC(2027, 0, n));
const audit = (n: number, values: Partial<TrendAudit> = {}): TrendAudit => ({
  finishedAt: day(n),
  visibility: 10 * n,
  aeo: 50 + n,
  seo: null,
  geo: null,
  cited: 0,
  answers: 0,
  questionsKey: "a",
  scoringKey: "1:true",
  ...values,
});

test("a trend compares the latest audit with the first comparable one", () => {
  const trend = trendOf([audit(1), audit(2), audit(4)], "visibility");
  assert.deepEqual([trend.points.map((p) => p.value), trend.latest, trend.change], [[10, 20, 40], 40, 30]);
});

test("audits with other questions or another scoring are left out", () => {
  const audits = [audit(1, { questionsKey: "old" }), audit(2, { scoringKey: "0:true" }), audit(3)];
  assert.deepEqual(trendOf(audits, "visibility").points.map((p) => p.value), [20, 30]);
  assert.deepEqual(trendOf(audits, "aeo").points.map((p) => p.value), [51, 53]);
});

test("a failed visibility check keeps the last measured score, and one audit has no change", () => {
  const trend = trendOf([audit(1), audit(2, { visibility: null, questionsKey: null })], "visibility");
  assert.deepEqual([trend.latest, trend.change], [10, null]);
  assert.deepEqual(trendOf([audit(1)], "seo"), { points: [], latest: null, change: null });
});

const keyword = (name: string, position?: number, impressions = 10): KeywordIdea => ({
  keyword: name,
  intent: "commercial",
  potential: "high",
  difficulty: "low",
  why: "",
  targetUrl: null,
  ...(position !== undefined && { measured: { clicks: 1, impressions, position } }),
});

test("keyword moves run from the first measured position to the latest", () => {
  const moves = keywordMoves([
    { at: day(1), keywords: [keyword("Invoices"), keyword("time tracking", 20)] },
    { at: day(8), keywords: [keyword("invoices", 12)] },
    { at: day(15), keywords: [keyword("invoices", 7.5, 50), keyword("time tracking", 21, 90), keyword("new", 3), keyword("unmeasured")] },
  ]);
  assert.deepEqual(
    moves.map((m) => [m.keyword, m.before, m.now, m.since?.getUTCDate() ?? null]),
    [["time tracking", 20, 21, 1], ["invoices", 12, 7.5, 8], ["new", null, 3, null]],
  );
  assert.deepEqual(keywordMoves([{ at: day(1), keywords: [keyword("a")] }]), []);
});
