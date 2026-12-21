import { AEO_CATEGORIES, GEO_CATEGORIES, passedLabel, SEO_CATEGORIES } from "./issues";
import type { Pillar } from "./scoring";

/**
 * Checks that need more than the homepage (duplicates across pages, sitemap entries) or an
 * outside service (Core Web Vitals). The free check can't run them, so it neither reports
 * them nor shows them as passed.
 */
export const NOT_MEASURED_IN_FREE_CHECK = new Set([
  "SEO_DUPLICATE_TITLE",
  "SEO_DUPLICATE_DESCRIPTION",
  "SEO_SITEMAP_BAD_URL",
  "SEO_CWV_LCP",
  "SEO_CWV_INP",
  "SEO_CWV_CLS",
  "SEO_MOBILE_PERFORMANCE",
  "SPEED_NOT_MEASURED",
  "CRAWL_TIME_LIMIT",
]);

const CATEGORIES = { aeo: AEO_CATEGORIES, seo: SEO_CATEGORIES, geo: GEO_CATEGORIES };

/** Issue codes the free check scores for one pillar. */
export function freeCheckCodes(pillar: Pillar): Set<string> {
  return new Set(CATEGORIES[pillar].flatMap((c) => c.codes).filter((code) => !NOT_MEASURED_IN_FREE_CHECK.has(code)));
}

/** What the free check tests for one pillar, grouped as in the full report. */
export function freeCheckGroups(pillar: Pillar): Array<{ label: string; checks: string[] }> {
  return CATEGORIES[pillar]
    .map((c) => ({ label: c.label, checks: c.codes.filter((code) => !NOT_MEASURED_IN_FREE_CHECK.has(code)).map(passedLabel) }))
    .filter((group) => group.checks.length > 0);
}
