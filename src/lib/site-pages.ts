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
    title: "Pricing",
    description:
      "Start free, or from $9/month: automated AEO, SEO and GEO audits, AI-written fixes, llms.txt and schema generation, and continuous monitoring.",
    priority: 0.9,
    changeFrequency: "monthly",
    updated: "2026-12-20",
  },
  {
    path: "/about",
    title: "About CrawlSite.si",
    description: "What CrawlSite.si does, how its AEO, SEO and GEO audits work, and the principles behind the fixes it suggests.",
    priority: 0.5,
    changeFrequency: "monthly",
    updated: "2026-12-20",
  },
  {
    path: "/contact",
    title: "Contact CrawlSite.si",
    description: "Contact CrawlSite.si with questions about audits, plans, billing, privacy or our crawler.",
    priority: 0.5,
    changeFrequency: "yearly",
    updated: "2026-12-20",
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
    description: "The terms that govern your use of CrawlSite.si.",
    priority: 0.2,
    changeFrequency: "yearly",
    updated: "2026-10-21",
  },
  {
    path: "/privacy",
    title: "Privacy Policy",
    description: "How CrawlSite.si collects, uses and protects your data.",
    priority: 0.2,
    changeFrequency: "yearly",
    updated: "2026-10-21",
  },
  {
    path: "/refund-policy",
    title: "Refund Policy",
    description: "CrawlSite.si's cancellation and refund policy.",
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
