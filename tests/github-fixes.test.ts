import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  applyInsertEdits,
  containsFixText,
  findPageFile,
  fixBranchName,
  markPlaced,
  pageFileCandidates,
  planFixes,
  pullRequestBody,
  readTarball,
  titleCores,
  type FixInput,
  type RepoSnapshot,
} from "../src/lib/github-fixes";

/** A minimal ustar archive, laid out like GitHub's (one top-level folder plus a pax global header). */
function tarball(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = [];
  const entry = (name: string, data: Buffer, type: string) => {
    const header = Buffer.alloc(512);
    header.write(name, 0, 100);
    header.write("0000644\0", 100);
    header.write("0000000\0", 108);
    header.write("0000000\0", 116);
    header.write(data.length.toString(8).padStart(11, "0") + "\0", 124);
    header.write("00000000000\0", 136);
    header.write("        ", 148);
    header.write(type, 156);
    header.write("ustar\0", 257);
    header.write("00", 263);
    let sum = 0;
    for (const b of header) sum += b;
    header.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  };
  entry("pax_global_header", Buffer.from("52 comment=0123456789abcdef0123456789abcdef01234567\n"), "g");
  for (const [path, content] of Object.entries(files)) entry(`owner-repo-abc123/${path}`, Buffer.from(content), "0");
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

function snap(files: Record<string, string>): RepoSnapshot {
  return readTarball(tarball(files));
}

let n = 0;
const fix = (f: Omit<FixInput, "id">): FixInput => ({ id: `d${++n}`, ...f });

test("readTarball strips GitHub's folder and keeps only editable text", () => {
  const s = snap({ "index.html": "<html></html>", "node_modules/x/index.js": "x", "logo.png": "png" });
  assert.deepEqual(s.paths.sort(), ["index.html", "logo.png", "node_modules/x/index.js"]);
  assert.deepEqual([...s.text.keys()], ["index.html"]);
});

test("replaces a title and description in Next.js metadata", () => {
  const s = snap({ "app/about/page.tsx": 'export const metadata = { title: "Old about title", description: "Old about description." };' });
  const plan = planFixes(s, [
    fix({ field: "title", url: "https://ex.com/about", currentValue: "Old about title", proposed: 'New "about" title' }),
    fix({ field: "description", url: "https://ex.com/about", currentValue: "Old about description.", proposed: "New description." }),
  ]);
  assert.equal(plan.changes.length, 1);
  assert.equal(plan.changes[0].content, 'export const metadata = { title: "New \\"about\\" title", description: "New description." };');
  assert.ok(plan.outcomes.every((o) => o.status === "changed"));
});

test("replaces HTML-escaped titles and meta tags", () => {
  const s = snap({ "index.html": '<title>Tom &amp; Co</title><meta property="og:title" content="Tom &amp; Co">' });
  const plan = planFixes(s, [fix({ field: "title", url: "https://ex.com/", currentValue: "Tom & Co", proposed: "Tom & Co <Bakery>" })]);
  assert.equal(plan.changes[0].content, '<title>Tom &amp; Co &lt;Bakery&gt;</title><meta property="og:title" content="Tom &amp; Co &lt;Bakery&gt;">');
});

test("titles from a template change only the page part, and only when it's unique", () => {
  assert.deepEqual(titleCores("About · Brand", "About our team · Brand"), { from: "About", to: "About our team" });
  const ok = snap({ "lib/pages.ts": '{ path: "/about", title: "About" }' });
  assert.equal(planFixes(ok, [fix({ field: "title", url: "https://ex.com/about", currentValue: "About · Brand", proposed: "About our team · Brand" })]).changes[0].content, '{ path: "/about", title: "About our team" }');
  const ambiguous = snap({ "lib/pages.ts": '{ title: "About" }, { label: "About" }' });
  const plan = planFixes(ambiguous, [fix({ field: "title", url: "https://ex.com/about", currentValue: "About · Brand", proposed: "About our team · Brand" })]);
  assert.equal(plan.changes.length, 0);
  assert.equal(plan.outcomes[0].status, "manual");
});

test("leaves text found in several files, shared by several pages, or not found, to do by hand", () => {
  const s = snap({ "a.html": "<title>Same</title>", "b.html": "<title>Same</title>" });
  const plan = planFixes(s, [
    fix({ field: "title", url: "https://ex.com/a", currentValue: "Same", proposed: "A" }),
    fix({ field: "description", url: "https://ex.com/x", currentValue: "Missing text", proposed: "B" }),
  ]);
  assert.equal(plan.changes.length, 0);
  assert.match((plan.outcomes[0] as { reason: string }).reason, /more than one place/);
  assert.match((plan.outcomes[1] as { reason: string }).reason, /Couldn't find/);

  const shared = planFixes(snap({ "layout.tsx": 'description: "Default"' }), [
    fix({ field: "description", url: "https://ex.com/a", currentValue: "Default", proposed: "A" }),
    fix({ field: "description", url: "https://ex.com/b", currentValue: "Default", proposed: "B" }),
  ]);
  assert.equal(shared.changes.length, 0);
  assert.match((shared.outcomes[0] as { reason: string }).reason, /site-wide default/);
});

test("edits unquoted front matter in Markdown", () => {
  const s = snap({ "content/about.md": "---\ntitle: About our bakery\n---\nHello" });
  const plan = planFixes(s, [fix({ field: "title", url: "https://ex.com/about", currentValue: "About our bakery", proposed: "About Tom's bakery" })]);
  assert.equal(plan.changes[0].content, "---\ntitle: About Tom's bakery\n---\nHello");
});

test("puts robots.txt and llms.txt where the site serves files, and respects generators", () => {
  const robots = fix({ field: "robots_txt", url: "https://ex.com/robots.txt", currentValue: null, proposed: "User-agent: *\nAllow: /" });
  const llms = fix({ field: "llms_txt", url: "https://ex.com/llms.txt", currentValue: null, proposed: "# Ex" });
  const nextSite = planFixes(snap({ "app/robots.ts": "export default ...", "public/favicon.ico": "" }), [robots, llms]);
  assert.equal(nextSite.outcomes[0].status, "manual");
  assert.deepEqual(nextSite.changes.map((c) => [c.path, c.created]), [["public/llms.txt", true]]);
  const existing = planFixes(snap({ "robots.txt": "old", "index.html": "<html>" }), [robots]);
  assert.deepEqual(existing.changes.map((c) => [c.path, c.created, c.content]), [["robots.txt", false, "User-agent: *\nAllow: /\n"]]);
  assert.equal(planFixes(snap({ "src/main.go": "" }), [robots]).outcomes[0].status, "manual");
});

test("adds homepage JSON-LD before </head> unless one exists", () => {
  const jsonld = fix({ field: "jsonld", url: "https://ex.com/", currentValue: null, proposed: '<script type="application/ld+json">{"@type":"Organization"}</script>' });
  const plan = planFixes(snap({ "index.html": "<html>\n  <head>\n  </head>\n</html>" }), [jsonld]);
  assert.match(plan.changes[0].content, /<script type="application\/ld\+json">\{"@type":"Organization"\}<\/script>\n  <\/head>/);
  const has = planFixes(snap({ "index.html": '<head><script type="application/ld+json">{}</script></head>' }), [jsonld]);
  assert.equal(has.outcomes[0].status, "manual");
});

test("content fixes go in the pull request description", () => {
  const plan = planFixes(snap({ "index.html": "<title>Old title here</title>" }), [
    fix({ field: "title", url: "https://ex.com/", currentValue: "Old title here", proposed: "New title here" }),
    fix({ field: "faq", url: "https://ex.com/", currentValue: null, proposed: "Q? ```A```" }),
  ]);
  const body = pullRequestBody("ex.com", plan, "https://app/dash");
  assert.match(body, /### Changed \(1\)/);
  assert.match(body, /### To do by hand \(1\)/);
  assert.match(body, /````\nQ\? ```A```\n````/);
  assert.equal(fixBranchName(new Date("2026-12-26T14:05:09Z")), "crawlsite/fixes-2026-12-26-1405");
});


test("finds the file that renders a page across frameworks", () => {
  const paths = ["src/app/(marketing)/terms/page.tsx", "src/app/page.tsx", "pages/about.vue", "src/routes/blog/+page.svelte", "docs/faq.html", "content/team.md"];
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/terms"), ["src/app/(marketing)/terms/page.tsx"]);
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/"), ["src/app/page.tsx"]);
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/about/"), ["pages/about.vue"]);
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/blog"), ["src/routes/blog/+page.svelte"]);
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/faq"), ["docs/faq.html"]);
  assert.deepEqual(pageFileCandidates(paths, "https://ex.com/team"), ["content/team.md"]);
});

test("falls back to the file containing the page's text", () => {
  const files = new Map([
    ["components/Pricing.tsx", "<p>We don&apos;t charge setup fees for any plan at all.</p><p>Every plan includes unlimited seats for your whole team.</p>"],
    ["components/Other.tsx", "<p>Something else entirely, nothing to see here.</p>"],
  ]);
  const text = "Pricing. We don't charge setup fees for any plan at all. Every plan includes unlimited seats for your whole team.";
  assert.equal(findPageFile([...files.keys()], files, "https://ex.com/plans/[x]", text), "components/Pricing.tsx");
  assert.equal(findPageFile([...files.keys()], files, "https://ex.com/nope", "Short."), null);
});

test("AI edits may only insert, at a unique anchor", () => {
  const file = "<h1>Terms</h1>\n<p>Intro</p>\n";
  assert.deepEqual(applyInsertEdits(file, [{ find: "<h1>Terms</h1>", replace: "<h1>Terms</h1>\n<p>Summary</p>" }]), {
    content: "<h1>Terms</h1>\n<p>Summary</p>\n<p>Intro</p>\n",
  });
  assert.ok("error" in applyInsertEdits(file, [{ find: "<p>Intro</p>", replace: "<p>Changed</p>" }]));
  assert.ok("error" in applyInsertEdits("<p>a</p><p>a</p>", [{ find: "<p>a</p>", replace: "<p>a</p><p>b</p>" }]));
  assert.ok("error" in applyInsertEdits(file, [{ find: "missing", replace: "missing more" }]));
  assert.ok("error" in applyInsertEdits(file, []));
});

test("checks the fix's text really went in, and marks it placed by AI", () => {
  const faq = '<section class="faq">\n  <h2>Frequently asked questions</h2>\n  <h3>Can I cancel?</h3>\n  <p>Yes, any time.</p>\n</section>\n<script type="application/ld+json">{}</script>';
  assert.ok(containsFixText("<h2>Frequently asked questions</h2><h3>Can I cancel?</h3><p>Yes, any time.</p>", faq));
  assert.ok(!containsFixText("<h3>Something else</h3>", faq));
  assert.ok(containsFixText("<p>We don&apos;t sell data.</p>", "We don't sell data."));

  const draft = { id: "x", field: "faq" as const, url: "https://ex.com/terms", currentValue: null, proposed: faq };
  const plan = markPlaced({ changes: [], outcomes: [{ draft, status: "manual", reason: "r" }] }, "app/terms/page.tsx", "new", ["x"]);
  assert.deepEqual(plan.changes, [{ path: "app/terms/page.tsx", content: "new", created: false }]);
  assert.equal(plan.outcomes[0].status, "changed");
  assert.match(pullRequestBody("ex.com", plan, "https://d"), /placed by AI/);
});

test("automatic pull requests follow the same rules as the button", async () => {
  const { autoPullRequestDecision } = await import("../src/lib/server/github-pr");
  const ok = { autoOn: true, allowed: true, connected: true, states: ["merged", "closed"], pendingFixes: 3, used: 1, perMonth: 4 };
  assert.equal(autoPullRequestDecision(ok), null);
  assert.equal(autoPullRequestDecision({ ...ok, autoOn: false }), "off");
  assert.equal(autoPullRequestDecision({ ...ok, allowed: false }), "not_allowed");
  assert.equal(autoPullRequestDecision({ ...ok, connected: false }), "not_connected");
  assert.equal(autoPullRequestDecision({ ...ok, states: ["running"] }), "busy");
  assert.equal(autoPullRequestDecision({ ...ok, states: ["open"] }), "open");
  assert.equal(autoPullRequestDecision({ ...ok, pendingFixes: 0 }), "no_fixes");
  assert.equal(autoPullRequestDecision({ ...ok, used: 4 }), "limit");
});

test("an automatic pull request says so in its description", () => {
  const plan = { changes: [], outcomes: [] };
  assert.ok(pullRequestBody("a.com", plan, "https://x/dashboard/github", { automatic: true }).includes("opened automatically"));
  assert.ok(!pullRequestBody("a.com", plan, "https://x/dashboard/github").includes("opened automatically"));
});

test("automatic pull requests don't repeat a run that placed nothing on the same fixes", async () => {
  const { autoPullRequestDecision } = await import("../src/lib/server/github-pr");
  const now = new Date("2026-12-27T12:00:00Z");
  const base = { autoOn: true, allowed: true, connected: true, states: ["empty"], pendingFixes: 3, used: 0, perMonth: 4, now };
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
  // Empty run after the newest fix: wait for new fixes.
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "empty", at: hoursAgo(1) }, newestFixAt: hoursAgo(5) }), "nothing_new");
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "empty", at: hoursAgo(90) }, newestFixAt: hoursAgo(95) }), "nothing_new");
  // New fixes since then: try again.
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "empty", at: hoursAgo(5) }, newestFixAt: hoursAgo(1) }), null);
  // A failure is retried after a day even with the same fixes.
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "failed", at: hoursAgo(2) }, newestFixAt: hoursAgo(5) }), "nothing_new");
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "failed", at: hoursAgo(30) }, newestFixAt: hoursAgo(35) }), null);
  // A pull request someone closed unmerged isn't opened again with the same fixes.
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "closed", at: hoursAgo(100) }, newestFixAt: hoursAgo(120) }), "nothing_new");
  assert.equal(autoPullRequestDecision({ ...base, lastEnded: { state: "closed", at: hoursAgo(100) }, newestFixAt: hoursAgo(2) }), null);
});
