import assert from "node:assert/strict";
import { test } from "node:test";
import { parseReddit } from "../src/lib/aeo/growth";
import { productEnvName, productIdForPlan, productInfo } from "../src/lib/dodo";
import { billingFor, githubLimits, PAID_PLAN_NAMES, YEARLY_PLAN_NAMES, PLAN_LIST, PLANS, priceLabel, yearlyPerMonth, yearlySavingMonths } from "../src/lib/plans";

test("pull request allowances grow with each plan", () => {
  assert.deepEqual(githubLimits("free"), { perMonth: 0, aiPages: 0 });
  assert.deepEqual(githubLimits("starter"), { perMonth: 4, aiPages: 3 });
  assert.deepEqual(githubLimits("growth"), { perMonth: 12, aiPages: 10 });
  assert.deepEqual(githubLimits("pro"), { perMonth: 40, aiPages: 25 });
  assert.deepEqual(githubLimits("agency"), { perMonth: 40, aiPages: 25 });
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

test("each paid plan gives at least as much as the plan below it", () => {
  const paid = PLAN_LIST.filter((p) => p.priceMonthly > 0);
  const limits = ["maxWebsites", "maxPages", "aiDraftsPerAudit", "contentDraftsPerAudit", "visibilityQuestions", "speedChecks",
    "manualAuditsPerDay", "commitAuditsPerDay", "aiReviewPages", "maxCompetitors", "searchAnswersPerDay",
    "githubPullRequestsPerMonth", "aiPagesPerPullRequest", "priceMonthly"] as const;
  for (let i = 1; i < paid.length; i++) {
    for (const key of limits) assert.ok(paid[i][key] >= paid[i - 1][key], `${paid[i].name} ${key}`);
    assert.ok(paid[i].features.length >= paid[i - 1].features.length, `${paid[i].name} lists fewer features`);
  }
  assert.equal(PAID_PLAN_NAMES, "Starter, Growth and Pro");
});

test("yearly billing costs 10 months", () => {
  for (const plan of PLAN_LIST.filter((p) => p.priceMonthly > 0)) {
    assert.equal(plan.priceYearly, plan.priceMonthly * 10, plan.name);
    assert.equal(yearlySavingMonths(plan), 2, plan.name);
  }
  assert.equal(PLANS.free.priceYearly, 0);
  assert.equal(yearlyPerMonth(PLANS.growth), "24.17");
  assert.equal(PLANS.agency.priceYearly, 0, "Agency is monthly only");
  assert.equal(billingFor(PLANS.agency, "yearly"), "monthly");
  assert.equal(billingFor(PLANS.pro, "yearly"), "yearly");
  assert.equal(YEARLY_PLAN_NAMES, "Starter, Growth and Pro");
  assert.equal(priceLabel(PLANS.pro, "yearly"), "$790/year");
  assert.equal(priceLabel(PLANS.pro, "monthly"), "$79/month");
});

test("monthly and yearly Dodo products map back to their plan and interval", () => {
  const saved = { ...process.env };
  try {
    process.env.DODO_PRODUCT_ID_FREE = "prod_free";
    process.env.DODO_PRODUCT_ID_PRO = "prod_pro_m";
    process.env.DODO_PRODUCT_ID_PRO_YEARLY = "prod_pro_y";
    process.env.DODO_PRODUCT_ID_AGENCY = "prod_agency_m";
    process.env.DODO_PRODUCT_ID_AGENCY_YEARLY = "prod_agency_y";
    assert.equal(productEnvName("agency", "yearly"), "DODO_PRODUCT_ID_AGENCY_YEARLY");
    assert.deepEqual(productInfo("prod_pro_m"), { plan: "pro", interval: "monthly" });
    assert.deepEqual(productInfo("prod_pro_y"), { plan: "pro", interval: "yearly" });
    assert.deepEqual(productInfo("prod_agency_m"), { plan: "agency", interval: "monthly" });
    // Agency has no yearly billing, so a yearly product id set by mistake is never used.
    assert.equal(productInfo("prod_agency_y"), null);
    assert.equal(productIdForPlan("agency", "yearly"), null);
    assert.deepEqual(productInfo("prod_free"), { plan: "free", interval: "monthly" });
    assert.equal(productInfo("prod_unknown"), null);
    assert.equal(productIdForPlan("free", "yearly"), null);
  } finally {
    process.env = saved;
  }
});

test("the old Agency plan isn't sold but keeps its Reddit posts", () => {
  assert.deepEqual(PLAN_LIST.map((p) => p.id), ["free", "starter", "growth", "pro"]);
  assert.equal(PLANS.agency.redditPosts, 10);
  assert.ok(PLANS.agency.spotlight?.points.includes(`${PLANS.agency.redditPosts} ready-to-post Reddit posts every week`));
});

test("Agency is Pro plus Reddit marketing", () => {
  const differs = (Object.keys(PLANS.pro) as Array<keyof typeof PLANS.pro>).filter(
    (key) => JSON.stringify(PLANS.pro[key]) !== JSON.stringify(PLANS.agency[key]),
  );
  assert.deepEqual(differs.sort(), ["id", "name", "priceMonthly", "priceYearly", "redditPosts", "tagline"]);
  assert.deepEqual(PLANS.agency.features, PLANS.pro.features);
});

test("Reddit posts keep only real subreddit names and complete posts", () => {
  const kit = parseReddit(
    {
      subreddits: [
        { name: "/r/smallbusiness", why: "owners ask", rules_to_check: "promo days" },
        { name: "r/SmallBusiness", why: "dupe", rules_to_check: "" },
        { name: "not a subreddit!", why: "x", rules_to_check: "" },
      ],
      warmup: [{ stage: "Days 1–7", goal: "Learn", actions: ["Read the rules"] }, { stage: "Empty", goal: "", actions: [] }],
      posts: [
        { subreddit: "smallbusiness", kind: "tips", target_question: "how do I get cited by ChatGPT?", title: "A", body: "Body A", why: "" },
        { subreddit: "r/x y", kind: "tips", title: "B", body: "Body B", why: "" },
        { subreddit: "r/marketing", kind: "discussion", title: "C", body: "", why: "" },
        { subreddit: "r/marketing", kind: "discussion", title: "D", body: "Body D", why: "" },
        { subreddit: "r/marketing", kind: "discussion", title: "E", body: "Body E", why: "" },
      ],
    },
    2,
  );
  assert.deepEqual(kit.subreddits.map((s) => s.name), ["r/smallbusiness"]);
  assert.deepEqual(kit.warmup.map((w) => w.stage), ["Days 1–7"]);
  assert.deepEqual(kit.posts.map((p) => `${p.subreddit} ${p.title}`), ["r/smallbusiness A", "r/marketing D"]);
  assert.equal(kit.posts[0].targetQuestion, "how do I get cited by ChatGPT?");
  assert.throws(() => parseReddit({ posts: [] }, 10));
});
