import assert from "node:assert/strict";
import { test } from "node:test";
import { isPlaceableField } from "../src/lib/aeo/code-placement";
import { buildKeywordSection, pagesToFix, parseKeywords, parsePageFix, samePage } from "../src/lib/aeo/keywords";
import { PLAN_LIST, PLANS } from "../src/lib/plans";

const PAGES = ["https://shop.example/", "https://shop.example/pricing", "https://shop.example/blog/guide"];

test("the keyword generator is for paid plans only, and listed on their cards", () => {
  assert.equal(PLANS.free.keywordsPerRun, 0);
  assert.ok(!PLANS.free.features.join("\n").toLowerCase().includes("keyword generator"));
  for (const plan of PLAN_LIST.filter((p) => p.priceMonthly > 0)) {
    assert.ok(plan.keywordsPerRun > 0 && plan.keywordPagesPerRun > 0, plan.name);
    assert.ok(plan.features.some((f) => f.includes(`${plan.keywordsPerRun} keywords`)), plan.name);
  }
  assert.ok(PLANS.growth.keywordsPerRun > PLANS.starter.keywordsPerRun && PLANS.pro.keywordsPerRun > PLANS.growth.keywordsPerRun);
});

test("keywords keep real target pages only, drop duplicates and match Search Console data", () => {
  const { niche, keywords } = parseKeywords(
    {
      niche: "Online shop for X",
      keywords: [
        { keyword: "Best X For Beginners", intent: "commercial", potential: "high", difficulty: "medium", why: "w", target_url: "http://www.shop.example/pricing/", new_page_title: "", new_page_slug: "", new_page_outline: [] },
        { keyword: "best x for beginners", intent: "commercial", potential: "high", difficulty: "low", why: "dupe", target_url: "", new_page_title: "", new_page_slug: "", new_page_outline: [] },
        { keyword: "x vs y", intent: "weird", potential: "huge", difficulty: "??", why: "", target_url: "https://other.site/page", new_page_title: "X vs Y: which to pick", new_page_slug: "X vs Y!!", new_page_outline: ["Price", "Quality"] },
        { keyword: "", intent: "informational", potential: "medium", difficulty: "low", why: "", target_url: "", new_page_title: "", new_page_slug: "", new_page_outline: [] },
        { keyword: "third", intent: "informational", potential: "medium", difficulty: "low", why: "", target_url: "", new_page_title: "", new_page_slug: "", new_page_outline: [] },
      ],
    },
    PAGES,
    [{ query: "best x for beginners", clicks: 3, impressions: 400, position: 8.2 }],
    2,
  );
  assert.equal(niche, "Online shop for X");
  assert.equal(keywords.length, 2);
  assert.equal(keywords[0].keyword, "best x for beginners");
  assert.equal(keywords[0].targetUrl, "https://shop.example/pricing");
  assert.deepEqual(keywords[0].measured, { clicks: 3, impressions: 400, position: 8.2 });
  // A page the site doesn't have is never used as a target: it becomes a new page.
  assert.equal(keywords[1].targetUrl, null);
  assert.deepEqual(keywords[1].newPage, { title: "X vs Y: which to pick", slug: "/x-vs-y", outline: ["Price", "Quality"] });
  assert.equal(keywords[1].intent, "informational");
  assert.equal(keywords[1].potential, "medium");
  assert.equal(keywords[1].difficulty, "medium");
  assert.throws(() => parseKeywords({ keywords: [] }, PAGES, [], 10));
});

test("pages with the strongest keywords are fixed first", () => {
  const k = (keyword: string, targetUrl: string | null, potential: "high" | "medium", measured = false) => ({
    keyword,
    intent: "commercial" as const,
    potential,
    difficulty: "medium" as const,
    why: "",
    targetUrl,
    ...(measured ? { measured: { clicks: 1, impressions: 10, position: 9 } } : {}),
  });
  const picked = pagesToFix(
    [k("a", PAGES[0], "medium"), k("b", PAGES[1], "high", true), k("c", null, "high"), k("d", PAGES[0], "medium"), k("e", PAGES[2], "medium")],
    2,
  );
  assert.deepEqual(picked, [
    { url: PAGES[1], keywords: ["b"] },
    { url: PAGES[0], keywords: ["a", "d"] },
  ]);
});

test("page fixes need a title and description, and the section is escaped HTML", () => {
  const fix = parsePageFix({
    title: "Best X for beginners | Shop",
    description: "Compare X for beginners: prices, sizes and what to pick first.",
    section_heading: "Choosing X <as a beginner>",
    section_paragraphs: ["Start with the small one & grow."],
    section_points: ["Point one"],
    unsupported_claims: [],
    rationale: "Targets best x for beginners.",
  });
  assert.equal(fix.title, "Best X for beginners | Shop");
  assert.ok(fix.section.includes("<h2>Choosing X &lt;as a beginner&gt;</h2>"));
  assert.ok(fix.section.includes("<p>Start with the small one &amp; grow.</p>"));
  assert.ok(fix.section.includes("<li>Point one</li>"));
  assert.equal(parsePageFix({ title: "T", description: "D", section_heading: "", section_paragraphs: [] }).section, "");
  assert.throws(() => parsePageFix({ title: "", description: "D" }));
  assert.equal(buildKeywordSection("H", ["P"], []), '<section class="keyword-section">\n  <h2>H</h2>\n  <p>P</p>\n</section>');
});

test("keyword sections are placed in the code by AI like other content", () => {
  assert.ok(isPlaceableField("keyword_section"));
  assert.ok(isPlaceableField("faq"));
  assert.ok(!isPlaceableField("title"));
  assert.ok(samePage("https://www.shop.example/a/", "http://shop.example/a"));
});

test("keyword titles and descriptions stay inside the audit's own length limits", async () => {
  const { fitLength, MAX_TITLE, parsePageFix } = await import("../src/lib/aeo/keywords");
  assert.equal(fitLength("Short | Brand", 65), "Short | Brand");
  assert.equal(fitLength("A long keyword title that runs on and on here · CrawlSite.si", 50), "A long keyword title that runs on and on here");
  assert.equal(fitLength("One two three four five six seven eight", 20), "One two three four");
  const fix = parsePageFix({ title: "x".repeat(10) + " word ".repeat(20), description: "Word ".repeat(60) });
  assert.ok(fix.title.length <= MAX_TITLE && fix.description.length <= 165);
});
