import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePageSpeed, speedIssues } from "@/lib/aeo/pagespeed";

test("field data (real users) is preferred and CLS is unscaled", () => {
  const r = parsePageSpeed("https://example.com/", {
    loadingExperience: {
      metrics: {
        LARGEST_CONTENTFUL_PAINT_MS: { percentile: 4600 },
        INTERACTION_TO_NEXT_PAINT: { percentile: 320 },
        CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 },
      },
    },
    lighthouseResult: { categories: { performance: { score: 0.42 } }, audits: {} },
  });
  assert.equal(r.source, "field");
  assert.equal(r.cls, 0.05);
  const codes = speedIssues(r).map((i) => `${i.code}:${i.severity}`);
  assert.deepEqual(codes, ["SEO_CWV_LCP:medium", "SEO_CWV_INP:low", "SEO_MOBILE_PERFORMANCE:medium"]);
});

test("falls back to the Lighthouse lab run without field data", () => {
  const r = parsePageSpeed("https://example.com/", {
    lighthouseResult: {
      categories: { performance: { score: 0.95 } },
      audits: { "largest-contentful-paint": { numericValue: 1800 }, "cumulative-layout-shift": { numericValue: 0.3 } },
    },
  });
  assert.equal(r.source, "lab");
  assert.equal(r.inpMs, null);
  assert.deepEqual(speedIssues(r).map((i) => i.code), ["SEO_CWV_CLS"]);
});
