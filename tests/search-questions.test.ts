import { test } from "node:test";
import assert from "node:assert/strict";
import {
  candidateProperties,
  groupByQuery,
  guessPage,
  isLongQuery,
  isOpportunity,
  LONG_QUERY_REGEX,
  parseSearchConsoleCsv,
  pickProperty,
  rankQuestions,
  toCsv,
} from "@/lib/aeo/search-questions";

const LONG = "how much does it cost to repair a cracked phone screen";

test("long queries are 8 or more words, matching the Search Console regex", () => {
  const re = new RegExp(LONG_QUERY_REGEX);
  for (const q of [LONG, "one two three four five six seven eight", "one two three four five six seven"]) {
    assert.equal(isLongQuery(q), re.test(q), q);
  }
  assert.equal(isLongQuery("one two three four five six seven"), false);
  assert.equal(isLongQuery("one two three four five six seven eight"), true);
});

test("API rows collapse to one row per query, keeping the page with most impressions", () => {
  const rows = groupByQuery([
    { keys: [LONG, "https://x.com/a"], clicks: 1, impressions: 40, ctr: 0.025, position: 7.33 },
    { keys: [LONG, "https://x.com/b"], clicks: 0, impressions: 160, ctr: 0, position: 4.04 },
    { keys: ["short query", "https://x.com/c"], clicks: 5, impressions: 900 },
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { query: LONG, page: "https://x.com/b", clicks: 1, impressions: 200, ctr: 0.005, position: 4, otherPages: 1 });
});

test("opportunities have enough impressions and a low CTR, and rank by missed clicks", () => {
  const base = { page: null, position: 5, otherPages: 0 };
  const a = { ...base, query: "a", impressions: 500, clicks: 1, ctr: 0.002 };
  const b = { ...base, query: "b", impressions: 50, clicks: 0, ctr: 0 };
  const c = { ...base, query: "c", impressions: 900, clicks: 90, ctr: 0.1 };
  const d = { ...base, query: "d", impressions: 5, clicks: 0, ctr: 0 };
  assert.equal(isOpportunity(c), false);
  assert.equal(isOpportunity(d), false);
  assert.deepEqual(rankQuestions([d, c, b, a]).map((r) => r.query), ["a", "b", "c", "d"]);
  assert.match(toCsv([a]), /^Query,Page,.*\n"a","",500,1,0.2,5,"yes",24$/);
});

test("Search Console Queries.csv exports parse, skipping short queries", () => {
  const csv = `\uFEFFTop queries,Clicks,Impressions,CTR,Position\n"${LONG}",3,"1,204",0.25%,6.2\nshort one,10,100,10%,1\n`;
  const parsed = parseSearchConsoleCsv(csv);
  assert.ok(parsed.ok);
  assert.equal(parsed.skipped, 1);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].impressions, 1204);
  assert.equal(parsed.rows[0].page, null);
  assert.ok(Math.abs(parsed.rows[0].ctr - 3 / 1204) < 1e-9);
  assert.equal(parseSearchConsoleCsv("Country,Clicks\nIndia,3").ok, false);
});

test("CSV rows without a page are matched to the most relevant crawled page", () => {
  const pages = [
    { url: "https://x.com/", title: "Home", description: "Phone repairs in Pune" },
    { url: "https://x.com/screen-repair", title: "Cracked screen repair prices", description: null },
  ];
  assert.equal(guessPage(LONG, pages), "https://x.com/screen-repair");
  assert.equal(guessPage("what is the weather like in paris today then", pages), null);
});

test("the website's Search Console property is picked from the account's list", () => {
  assert.deepEqual(candidateProperties("https://www.x.com", "www.x.com").slice(0, 2), ["https://www.x.com/", "sc-domain:x.com"]);
  assert.equal(pickProperty(["sc-domain:y.com", "sc-domain:x.com"], "https://www.x.com", "www.x.com"), "sc-domain:x.com");
  assert.equal(pickProperty(["sc-domain:y.com"], "https://x.com", "x.com"), null);
});

test("after connecting, users only ever return to a dashboard page", async () => {
  const { searchConsoleReturnPath } = await import("@/lib/search-console-return");
  assert.equal(searchConsoleReturnPath("/dashboard/settings#search-console"), "/dashboard/settings#search-console");
  assert.equal(searchConsoleReturnPath("/dashboard/websites/abc?tab=search-questions"), "/dashboard/websites/abc?tab=search-questions");
  assert.equal(searchConsoleReturnPath("/login"), null);
  assert.equal(searchConsoleReturnPath("//evil.com/dashboard"), null);
  assert.equal(searchConsoleReturnPath("https://evil.com/dashboard"), null);
  assert.equal(searchConsoleReturnPath("/dashboardx"), null);
});

test("pages on page 1 with a weak CTR, and pages just off page 1, are fix-first opportunities", async () => {
  const { pageOpportunities, expectedCtr, change } = await import("@/lib/aeo/seo-analytics");
  assert.equal(expectedCtr(1), 0.28);
  assert.equal(expectedCtr(35), 0.01);
  const rows = [
    { id: "weak", clicks: 2, impressions: 1000, ctr: 0.002, position: 3 },
    { id: "healthy", clicks: 120, impressions: 1000, ctr: 0.12, position: 3 },
    { id: "close", clicks: 1, impressions: 800, ctr: 0.001, position: 14 },
    { id: "tiny", clicks: 0, impressions: 10, ctr: 0, position: 2 },
    { id: "far", clicks: 0, impressions: 5000, ctr: 0, position: 45 },
  ];
  const ops = pageOpportunities(rows);
  assert.deepEqual(ops.map((o) => [o.row.id, o.reason]), [["weak", "low_ctr"], ["close", "striking_distance"]]);
  assert.equal(ops[0].lostClicks, 98);
  assert.equal(change(150, 100), 0.5);
  assert.equal(change(5, 0), null);
});

test("Search Console API errors say what to fix", async () => {
  const { explainApiError } = await import("@/lib/server/search-console");
  const disabled = explainApiError(403, {
    status: "PERMISSION_DENIED",
    message: "Google Search Console API has not been used in project 123 before or it is disabled.",
    details: [{ reason: "SERVICE_DISABLED" }],
  });
  assert.match(disabled.message, /enable "Google Search Console API"/);
  assert.equal(explainApiError(403, { errors: [{ reason: "insufficientPermissions" }] }).reconnect, true);
  assert.match(explainApiError(403, { message: "User does not have sufficient permission for site 'x'." }).message, /can't read that Search Console property/);
});

test("the fixes CSV has one row per fix, opens in Excel and can't smuggle in formulas", async () => {
  const { fixesToCsv, csvCell } = await import("@/lib/aeo/fix-export");
  assert.equal(csvCell("=HYPERLINK(\"x\")"), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell("-5 tips"), '"\'-5 tips"');
  assert.equal(csvCell(12), "12");
  const csv = fixesToCsv([
    { type: "Page fix", page: "https://x.com/a", problem: "Ranks, few clicks", impressions: 900, clicks: 3, ctr: 0.0033, position: 4.2, newTitle: "New", addToPage: ["One", "Two"] },
    { type: "Question answer", page: "https://x.com/b", problem: "Long question", impressions: 40, clicks: 0, ctr: 0, position: 9, question: "q", answer: "a" },
  ]);
  assert.ok(csv.startsWith("\uFEFF\"Type\""));
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^"Page fix","https:\/\/x.com\/a","Ranks, few clicks",900,3,0.3,4.2,"","New","","","One\nTwo"/);
});

test("the Free plan gets one on-demand audit a week; paid plans get theirs daily", async () => {
  const { PLANS, manualAuditLabel } = await import("@/lib/plans");
  assert.equal(PLANS.free.manualAuditWindowHours, 168);
  assert.equal(manualAuditLabel(PLANS.free), "1 on-demand audit per week");
  assert.equal(manualAuditLabel(PLANS.growth), "3 on-demand audits per day");
  assert.equal(manualAuditLabel(PLANS.growth).replace(/ on-demand audits?/, ""), "3 per day");
});

test("every page can be fixed, even on a site with almost no Google traffic", async () => {
  const { fixCandidates } = await import("@/lib/aeo/seo-analytics");
  const list = fixCandidates(
    [
      { page: "http://x.com/", clicks: 1, impressions: 6, ctr: 0.16, position: 1.8 },
      { page: "https://www.x.com/", clicks: 0, impressions: 7, ctr: 0, position: 14.9 },
      { page: "https://www.x.com/aeo", clicks: 0, impressions: 10, ctr: 0, position: 87.9 },
      { page: "https://www.x.com/big", clicks: 1, impressions: 900, ctr: 0.001, position: 3 },
    ],
    ["https://www.x.com/aeo/", "https://www.x.com/pricing"],
  );
  assert.deepEqual(
    list.map((c) => [c.page, c.reason]),
    [
      ["https://www.x.com/big", "low_ctr"],
      ["https://www.x.com/aeo", "improve"],
      ["https://www.x.com/", "improve"],
      ["https://www.x.com/pricing", "no_data"],
    ],
  );
});

test("SEO analytics is for Starter, Growth and Pro; admins can use it on any plan", async () => {
  const { canUseSeoAnalytics, PLANS } = await import("@/lib/plans");
  assert.equal(canUseSeoAnalytics("free"), false);
  assert.equal(canUseSeoAnalytics("starter"), true);
  assert.equal(canUseSeoAnalytics("growth"), true);
  assert.equal(canUseSeoAnalytics("pro"), true);
  assert.equal(canUseSeoAnalytics("free", true), true);
  assert.equal(PLANS.free.searchAnswersPerDay, 0);
});
