import type { ReactNode } from "react";

export const GUIDE_HEADING = "text-xl font-semibold text-ink-900";
export const GUIDE_TEXT = "mt-3 leading-relaxed text-ink-600";

export const SOURCES = {
  pew: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/",
  geo: "https://arxiv.org/abs/2311.09735",
  google: "https://developers.google.com/search/docs/fundamentals/ai-optimization-guide",
  openai: "https://developers.openai.com/api/docs/bots",
  anthropic:
    "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler",
  perplexity: "https://docs.perplexity.ai/docs/resources/perplexity-crawlers",
  robots: "https://www.rfc-editor.org/rfc/rfc9309.html",
  llmstxt: "https://llmstxt.org/",
  seoStarter: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
  canonical: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
  titleLinks: "https://developers.google.com/search/docs/appearance/title-link",
  snippets: "https://developers.google.com/search/docs/appearance/snippet",
  sitemaps: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview",
  structuredData: "https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data",
  sdPolicies: "https://developers.google.com/search/docs/appearance/structured-data/sd-policies",
  richResultsTest: "https://search.google.com/test/rich-results",
  schemaValidator: "https://validator.schema.org/",
  faqChanges: "https://developers.google.com/search/blog/2023/08/howto-faq-changes",
  schemaOrganization: "https://schema.org/Organization",
};

/** Link to the source of a claim. */
export function Cite({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="font-medium text-aurora-600 hover:underline">
      {children}
    </a>
  );
}
