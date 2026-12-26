/** Public, indexable pages. Used by the sitemap, the RSS feed and IndexNow. */
export const SITE_PAGES: ReadonlyArray<{
  path: string;
  title: string;
  description: string;
  priority: number;
  changeFrequency: "weekly" | "monthly" | "yearly";
  /** Date (YYYY-MM-DD) of the last real content change. Shown to visitors and search engines: bump it only when the content changes. */
  updated: string;
}> = [
  {
    path: "/",
    title: "Rank on Google, get cited by AI: AEO & SEO | CrawlSite.si",
    description:
      "CrawlSite.si audits your site for Google, ChatGPT and Perplexity, writes the AEO, SEO and GEO fixes with AI, and tracks your scores automatically.",
    priority: 1,
    changeFrequency: "weekly",
    updated: "2026-12-20",
  },
  {
    path: "/pricing",
    title: "Pricing: AEO, SEO & GEO Audits from $0",
    description:
      "Start free, or from $9/month: automated AEO, SEO and GEO audits, AI-written fixes, llms.txt and schema generation, and continuous monitoring.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-20",
  },
  {
    path: "/ai-visibility-checker",
    title: "Free AI Visibility Checker: SEO, AEO & GEO",
    description:
      "Check if Google, ChatGPT, Claude and Perplexity can find and cite your website. Free SEO, AEO and GEO scores in under a minute, no signup.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-22",
  },
  {
    path: "/aeo-checker",
    title: "Free AEO Checker: Answer Engine Optimization",
    description:
      "Free AEO checker: test whether GPTBot, ClaudeBot and PerplexityBot can read your site, and get an answer engine optimization score with fixes.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-21",
  },
  {
    path: "/seo-audit",
    title: "Free SEO Audit Tool: Check Your Website",
    description:
      "Free SEO audit of your homepage: indexing, robots.txt, sitemap, canonical, titles, meta descriptions, headings, HTTPS and more, with how to fix each.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-21",
  },
  {
    path: "/why-not-ranking",
    title: "Why Isn't My Website Ranking? Free Checker",
    description:
      "Find out why your website isn't ranking on Google, Bing, ChatGPT or Perplexity: blockers, indexing problems, thin content and domain age, with fixes.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-24",
  },
  {
    path: "/geo-optimization",
    title: "GEO Optimization: Free Checker and Guide",
    description:
      "What generative engine optimization (GEO) is, what research says works, and a free checker that scores how citable your site is for AI engines.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-21",
  },
  {
    path: "/llms-txt-generator",
    title: "Free llms.txt Generator for Any Website",
    description:
      "Generate an llms.txt file from your website's own pages in under a minute. Free, no signup. Copy or download it, then upload it to your site.",
    priority: 0.8,
    changeFrequency: "monthly",
    updated: "2026-12-21",
  },
  {
    path: "/schema-markup",
    title: "Schema Markup Checker and JSON-LD Guide for SEO",
    description:
      "Check your website's schema markup for free, then learn which JSON-LD types to add, with copy-ready Organization and Article examples.",
    priority: 0.8,
    changeFrequency: "monthly",
    updated: "2026-12-22",
  },
  {
    path: "/guides",
    title: "AEO, SEO & GEO Guides",
    description: "Plain-English guides to ranking on Google and getting cited by ChatGPT, Perplexity and Google AI Overviews, with sources for every claim.",
    priority: 0.7,
    changeFrequency: "weekly",
    updated: "2026-12-26",
  },
  {
    path: "/guides/aeo-vs-seo-vs-geo",
    title: "AEO vs SEO vs GEO: What's the Difference?",
    description: "SEO ranks you on Google, AEO lets AI assistants read and answer from your site, GEO gets you cited. What each needs, and which to do first.",
    priority: 0.8,
    changeFrequency: "monthly",
    updated: "2026-12-26",
  },
  {
    path: "/about",
    title: "About CrawlSite.si",
    description: "What CrawlSite.si does, how its AEO, SEO and GEO audits work step by step, what each audit checks, and the principles behind its fixes.",
    priority: 0.5,
    changeFrequency: "monthly",
    updated: "2026-12-26",
  },
  {
    path: "/contact",
    title: "Contact CrawlSite.si",
    description: "Contact CrawlSite.si about audits, plans, billing, privacy or CrawlSiteBot. Send a message and we reply to you by email.",
    priority: 0.5,
    changeFrequency: "yearly",
    updated: "2026-12-26",
  },
  {
    path: "/bot",
    title: "About CrawlSiteBot",
    description: "Information about CrawlSiteBot, the crawler that audits websites for CrawlSite.si customers.",
    priority: 0.3,
    changeFrequency: "yearly",
    updated: "2026-12-20",
  },
  {
    path: "/terms",
    title: "Terms of Service",
    description: "The terms that govern your use of CrawlSite.si: accounts, plans and billing, acceptable use, audits and AI-written fixes, and liability.",
    priority: 0.2,
    changeFrequency: "yearly",
    updated: "2026-10-21",
  },
  {
    path: "/privacy",
    title: "Privacy Policy",
    description: "How CrawlSite.si collects, uses and protects your data, including Google sign-in and Search Console data, AI providers and your rights.",
    priority: 0.2,
    changeFrequency: "yearly",
    updated: "2026-12-26",
  },
  {
    path: "/refund-policy",
    title: "Refund Policy",
    description: "CrawlSite.si's cancellation and refund policy: how to cancel a plan, what happens to your websites, and when refunds are given.",
    priority: 0.2,
    changeFrequency: "yearly",
    updated: "2026-10-21",
  },
];

export function sitePage(path: string) {
  const page = SITE_PAGES.find((p) => p.path === path);
  if (!page) throw new Error(`No entry for ${path} in SITE_PAGES`);
  return page;
}
