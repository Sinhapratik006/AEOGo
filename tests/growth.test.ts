import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrowth, writeGrowthPlan } from "@/lib/aeo/growth";
import { brandFoundOn, matchesDomain, questionsCiting, type GrowthPlan } from "@/lib/aeo/growth-plan";
import type { VisibilityReport } from "@/lib/aeo/visibility";

const competitor = (domain: string) => ({ domain, name: domain, strengths: "s", how_to_win: "h" });
const platform = (name: string, domain: string) => ({ name, domain, fit: "high", why: "w", steps: ["a"], starter_post: "p" });

test("competitors must come from the evidence; made-up, duplicate and own domains are dropped", () => {
  const plan = parseGrowth(
    {
      audience: "Runners",
      competitors: [competitor("https://www.rival.com/x"), competitor("rival.com"), competitor("invented.com"), competitor("me.com")],
      platforms: [platform("Reddit r/running", "reddit.com"), platform("Reddit r/running", "reddit.com"), platform("Nowhere", "n/a")],
      content_ideas: [],
    },
    "me.com",
    ["rival.com", "me.com"],
  );
  assert.deepEqual(plan.competitors.map((c) => c.domain), ["rival.com"]);
  assert.deepEqual(plan.platforms.map((p) => p.name), ["Reddit r/running"]);
  assert.throws(() => parseGrowth({ platforms: [], content_ideas: [] }, "me.com", []), /empty/);
});

const report = {
  status: "completed",
  brand: "Me",
  offering: "Shoes",
  questions: [
    { question: "a", citedInstead: [{ domain: "en.wikipedia.org", url: "", title: "" }] },
    { question: "b", citedInstead: [], competitorRuns: { "rival.com": 2, "other.com": 0 } },
    { question: "c", citedInstead: [{ domain: "rival.com", url: "", title: "" }], error: "timeout" },
  ],
  offsiteMentions: [{ domain: "old.reddit.com", url: "", title: "" }],
} as unknown as VisibilityReport;

test("the facts beside the plan are counted from the audit", () => {
  assert.equal(questionsCiting(report, "wikipedia.org"), 1);
  assert.equal(questionsCiting(report, "rival.com"), 1, "failed questions don't count");
  assert.equal(questionsCiting(report, "other.com"), 0);
  assert.equal(brandFoundOn(report, "reddit.com"), true);
  assert.equal(matchesDomain("notreddit.com", "reddit.com"), false);
});

test("without a completed visibility check the last plan is kept", async () => {
  const previous = { fingerprint: "x" } as GrowthPlan;
  const failed = { ...report, status: "failed" } as VisibilityReport;
  const input = { domain: "me.com", report: failed, namedCompetitors: [], homepageText: "", pages: [] };
  assert.equal(await writeGrowthPlan(input, previous), previous);
  assert.equal(await writeGrowthPlan(input, null), null);
});
