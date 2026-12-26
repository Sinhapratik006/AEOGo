import assert from "node:assert/strict";
import { test } from "node:test";
import { githubLimits, PLAN_LIST, PLANS } from "../src/lib/plans";

test("pull request allowances grow with each plan", () => {
  assert.deepEqual(githubLimits("free"), { perMonth: 0, aiPages: 0 });
  assert.deepEqual(githubLimits("starter"), { perMonth: 4, aiPages: 3 });
  assert.deepEqual(githubLimits("growth"), { perMonth: 12, aiPages: 10 });
  assert.deepEqual(githubLimits("pro"), { perMonth: 40, aiPages: 25 });
  // Admins get at least Pro's allowance on any plan.
  assert.deepEqual(githubLimits("free", true), { perMonth: 40, aiPages: 25 });
});

test("every paid plan lists its own SEO analytics and pull request numbers", () => {
  for (const plan of PLAN_LIST.filter((p) => p.githubPullRequests)) {
    const text = plan.features.join("\n");
    assert.ok(text.includes(`${plan.searchAnswersPerDay} AI page fixes a day`), `${plan.name}: SEO analytics`);
    assert.ok(text.includes(`${plan.githubPullRequestsPerMonth} GitHub pull requests a month`), `${plan.name}: pull requests`);
    assert.ok(text.includes(`${plan.aiPagesPerPullRequest} pages each`), `${plan.name}: AI pages`);
  }
  assert.ok(!PLANS.free.features.join("\n").includes("pull request"));
});
