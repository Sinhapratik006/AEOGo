/** The free tool pages, linked from each other, the footer and the sitemap. */
export const TOOL_LINKS = [
  { href: "/ai-visibility-checker", label: "AI visibility checker", blurb: "SEO, AEO and GEO scores in one check" },
  { href: "/aeo-checker", label: "AEO checker", blurb: "Can ChatGPT, Claude and Perplexity read your site?" },
  { href: "/seo-audit", label: "SEO audit", blurb: "Indexing, titles, HTTPS and technical SEO" },
  { href: "/why-not-ranking", label: "Ranking checker", blurb: "Find out why your site isn't ranking on Google or in AI" },
  { href: "/geo-optimization", label: "GEO checker", blurb: "Will AI engines trust and cite your content?" },
  { href: "/llms-txt-generator", label: "llms.txt generator", blurb: "Draft an llms.txt from your own pages" },
  { href: "/schema-markup", label: "Schema markup checker", blurb: "Check your JSON-LD and see which types to add" },
] as const;
