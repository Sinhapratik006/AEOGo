import { test } from "node:test";
import assert from "node:assert/strict";
import { bareDomain, mentionsBrand, questionCredit, visibilityScore, type QuestionResult } from "@/lib/aeo/visibility";

const q = (cited: boolean, error?: string): QuestionResult => ({
  question: "best running shoes",
  cited,
  inResults: cited,
  citedInstead: [],
  answer: "",
  error,
});

test("visibility score: 60% citations, 20% brand search, 20% brand knowledge", () => {
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: false, questions: [q(false), q(false)] }), 0);
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: true, questions: [q(true), q(false)] }), 50);
  assert.equal(visibilityScore({ aiKnowsBrand: true, brandSearchFindsSite: true, questions: [q(true)] }), 100);
});

test("questions that couldn't be checked don't count against the site", () => {
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: false, questions: [q(true), q(false, "timeout")] }), 60);
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: false, questions: [] }), 0);
});

test("bareDomain normalizes www and case", () => {
  assert.equal(bareDomain("https://WWW.Example.com/a?b"), "example.com");
  assert.equal(bareDomain("not a url"), "");
});

test("repeated runs score by citation rate, and naming the brand earns half credit", () => {
  const runs = (citedRuns: number, mentionedRuns: number, total = 4): QuestionResult => ({
    ...q(citedRuns > 0),
    runs: total,
    citedRuns,
    mentionedRuns,
  });
  // Cited in 2 of 4 answers: half the citation weight.
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: false, questions: [runs(2, 2)] }), 30);
  // Never linked but named in every answer: half credit.
  assert.equal(visibilityScore({ aiKnowsBrand: false, brandSearchFindsSite: false, questions: [runs(0, 4)] }), 30);
  assert.equal(questionCredit(runs(4, 4)), 1);
  assert.equal(questionCredit(runs(0, 0)), 0);
});

test("mentionsBrand matches whole words only and ignores very short names", () => {
  assert.equal(mentionsBrand("Try Acme Plumbing for leaks.", "Acme Plumbing"), true);
  assert.equal(mentionsBrand("acme plumbing is great", "Acme Plumbing"), true);
  assert.equal(mentionsBrand("Acmeplumbingco is great", "Acme Plumbing"), false);
  assert.equal(mentionsBrand("Notion (notion.so) is popular", "Notion"), true);
  assert.equal(mentionsBrand("anything", "AB"), false);
  assert.equal(mentionsBrand("Uses C++ daily", "C++"), true);
});
