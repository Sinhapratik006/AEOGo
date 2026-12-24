import { test } from "node:test";
import assert from "node:assert/strict";
import type { IssueInput } from "@/lib/aeo/analyze";
import { buildRankingDiagnosis, registrableDomain, type DiagnosisInput } from "@/lib/aeo/ranking";

const HOME = "https://example.com/";
const NOW = new Date("2026-12-24T00:00:00Z");

function diagnose(issues: IssueInput[], extra: Partial<DiagnosisInput> = {}) {
  return buildRankingDiagnosis({
    url: HOME,
    domain: "example.com",
    homepageUrl: HOME,
    issues,
    pagesChecked: 5,
    sitemapFound: true,
    registeredAt: new Date("2015-01-01T00:00:00Z"),
    now: NOW,
    ...extra,
  });
}

test("a clean, established site has no blockers", () => {
  const d = diagnose([]);
  assert.equal(d.verdict, "clear");
  assert.deepEqual(d.reasons, []);
  assert.ok(d.engines.every((e) => e.state === "clear"));
});

test("noindex on the homepage blocks every engine; on another page it is minor", () => {
  const home = diagnose([{ url: HOME, code: "NOINDEX", severity: "high", detail: "robots meta tag" }]);
  assert.equal(home.verdict, "blocked");
  assert.equal(home.reasons[0].impact, "blocker");
  assert.ok(home.engines.every((e) => e.state === "blocked"));

  const other = diagnose([{ url: `${HOME}thanks`, code: "NOINDEX", severity: "high", detail: null }]);
  assert.equal(other.reasons[0].impact, "minor");
  assert.equal(other.verdict, "clear");
});

test("a Googlebot block affects Google only; AI blocks affect AI engines only", () => {
  const d = diagnose([
    { url: `${HOME}robots.txt`, code: "SEARCH_BOT_BLOCKED", severity: "high", detail: "Googlebot disallowed" },
    { url: `${HOME}robots.txt`, code: "AI_BOT_BLOCKED", severity: "high", detail: "GPTBot" },
  ]);
  const state = Object.fromEntries(d.engines.map((e) => [e.engine, e.state]));
  assert.deepEqual(state, { google: "blocked", bing: "clear", ai: "blocked" });
});

test("a new domain holds a site back; issues on several pages are merged with a count", () => {
  const d = diagnose(
    [
      { url: HOME, code: "THIN_CONTENT", severity: "medium", detail: "80 words" },
      { url: `${HOME}about`, code: "THIN_CONTENT", severity: "medium", detail: "40 words" },
    ],
    { registeredAt: new Date("2026-10-01T00:00:00Z") },
  );
  assert.equal(d.verdict, "held-back");
  assert.ok(d.reasons.some((r) => r.code === "NEW_DOMAIN" && r.impact === "major"));
  const thin = d.reasons.find((r) => r.code === "THIN_CONTENT");
  assert.equal(thin?.impact, "major");
  assert.match(thin?.detail ?? "", /^2 of 5 pages checked/);
});

test("registrableDomain strips subdomains and keeps country second levels", () => {
  assert.equal(registrableDomain("www.example.com"), "example.com");
  assert.equal(registrableDomain("shop.example.co.uk"), "example.co.uk");
  assert.equal(registrableDomain("example.si"), "example.si");
  assert.equal(registrableDomain("127.0.0.1"), null);
  assert.equal(registrableDomain("localhost"), null);
});
