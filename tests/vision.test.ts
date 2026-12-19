import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVision, sameVision, visionMatch, type PointCheck } from "@/lib/aeo/brand-vision";
import { checkVision, parseVisionCheck } from "@/lib/aeo/vision-check";

const statement = "Simple invoicing for freelance designers.";

test("a vision needs a description and one to five distinct points", () => {
  assert.deepEqual(parseVision({ statement: `  ${statement}  `, knownFor: ["Fast  setup", "", "fast setup", "Fair price"] }), {
    ok: true,
    value: { statement, knownFor: ["fast setup", "Fair price"] },
  });
  assert.equal(parseVision({ statement: "too short", knownFor: ["a"] }).ok, false);
  assert.equal(parseVision({ statement: "x".repeat(401), knownFor: ["a"] }).ok, false);
  assert.equal(parseVision({ statement, knownFor: ["", " "] }).ok, false);
  assert.equal(parseVision({ statement, knownFor: ["1", "2", "3", "4", "5", "6"] }).ok, false);
  assert.equal(parseVision({ statement, knownFor: ["x".repeat(101)] }).ok, false);
  assert.equal(parseVision({ statement }).ok, false);
  assert.equal(parseVision({ statement, knownFor: [1] }).ok, false);
});

test("the match counts what AI says, not what the website says", () => {
  const point = (ai: PointCheck["ai"]): PointCheck => ({ point: "p", ai, site: "yes", note: "" });
  assert.equal(visionMatch([point("yes"), point("partly"), point("no"), point("no")]), 38);
  assert.equal(visionMatch([]), 0);
});

test("results follow the customer's own points, and a skipped point is an error", () => {
  const vision = { statement, knownFor: ["Fast setup", "Fair price"] };
  const raw = {
    points: [
      { number: 2, ai: "no", site: "yes", note: "n2" },
      { number: 1, ai: "yes", site: "partly", note: "n1" },
    ],
    mistakes: [{ said: "It is free", correct: "" }],
    fixes: [{ title: "Rewrite the homepage", where: "/", why: "w", copy: "c" }, { title: "" }],
  };
  const parsed = parseVisionCheck(raw, vision);
  assert.deepEqual(parsed.points.map((p) => [p.point, p.ai, p.site]), [["Fast setup", "yes", "partly"], ["Fair price", "no", "yes"]]);
  assert.deepEqual([parsed.mistakes.length, parsed.fixes.length], [0, 1]);
  assert.throws(() => parseVisionCheck({ ...raw, points: raw.points.slice(1) }, vision), /Fair price/);
  assert.equal(sameVision(vision, { ...vision, knownFor: ["Fair price", "Fast setup"] }), false);
});

test("without any AI key the check fails instead of inventing a result", async () => {
  const saved = { a: process.env.ANTHROPIC_API_KEY, o: process.env.OPENAI_API_KEY };
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const input = { vision: { statement, knownFor: ["a"] }, brand: "b", domain: "b.com", fromMemory: "", homepage: { title: "", description: "", text: "" }, pages: [], mentions: [] };
    await assert.rejects(checkVision(input, null), /No AI assistant answered/);
  } finally {
    if (saved.a !== undefined) process.env.ANTHROPIC_API_KEY = saved.a;
    if (saved.o !== undefined) process.env.OPENAI_API_KEY = saved.o;
  }
});
