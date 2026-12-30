import { AGENCY_TIERS, CREDIT_COSTS } from "@/lib/agency-plans";
import { AGENCY_TIER_IDS, CONTACT_EMAIL } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { appUrl } from "@/lib/env";
import { auditIntervalLabel, PLAN_LIST, websitesLabel } from "@/lib/plans";

export function GET() {
  const base = appUrl();
  const plans = PLAN_LIST.map(
    (p) =>
      `- ${p.name}: $${p.priceMonthly}/month${p.priceYearly ? ` or $${p.priceYearly}/year` : ""} for ${websitesLabel(p.maxWebsites)}, up to ${p.maxPages} pages per audit, ${auditIntervalLabel(p.auditIntervalHours).toLowerCase()} automatic audits, ${p.aiDraftsPerAudit} AI-written fixes per audit.`,
  ).join("\n");

  const agencyPlans = agencyPlansOnSale()
    ? `
## Agency plans

An audit costs ${CREDIT_COSTS.audit} credit and a GitHub pull request with fixes costs ${CREDIT_COSTS.pull_request}.

${AGENCY_TIER_IDS.map((id) => AGENCY_TIERS[id])
  .map((t) => `- ${t.name}: $${t.priceMonthly}/month for ${t.maxSites === null ? "unlimited" : `up to ${t.maxSites}`} client websites, ${t.monthlyCredits} credits a month${t.whiteLabel ? ", white-label client reports" : ""}.`)
  .join("\n")}
`
    : "";

  const body = `# CrawlSite.si

> CrawlSite.si is an automated AEO (Answer Engine Optimization), SEO (Search Engine Optimization) and GEO (Generative Engine Optimization) service. It audits websites for Google and for AI engines such as ChatGPT, Perplexity, Claude, Gemini and Google AI Overviews, scores each of the three separately, writes the fixes with AI, and re-audits automatically.

Customers subscribe to a plan (Growth covers 2 websites, Pro covers 3, other plans 1) and enter the website's URL. Once payment is confirmed, CrawlSite.si crawls the site and checks AEO signals (AI crawler access in robots.txt, llms.txt, structured data, answer-first content, JavaScript-dependent content), SEO signals (sitemaps, indexing, canonicals, titles and meta descriptions, headings, image alt text, internal links, HTTPS, speed and mobile) and GEO signals (statistics, cited sources, author and date signals, lists and tables, quotable paragraphs and brand entity markup). It then generates AI-written metadata, an llms.txt file, a corrected robots.txt and schema markup. Fixes are suggestions or GitHub pull requests that customers review and publish themselves.

## Plans

${plans}
${agencyPlans}
## Pages

- [Home](${base}/): What CrawlSite.si does, how it works and frequently asked questions.
- [Pricing](${base}/pricing): Plans and a feature comparison.
- [Free AI visibility checker](${base}/ai-visibility-checker): Free SEO, AEO and GEO scores for any website's homepage, with fixes.
- [Free AEO checker](${base}/aeo-checker): Tests whether GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot can read a site.
- [Free SEO audit](${base}/seo-audit): Technical and on-page SEO check of a homepage.
- [Why isn't my website ranking?](${base}/why-not-ranking): Free checker that explains why a site isn't ranking on Google, Bing or in AI answers, with fixes.
- [GEO optimization guide and checker](${base}/geo-optimization): What generative engine optimization is, what research says works, and a free GEO score.
- [Free llms.txt generator](${base}/llms-txt-generator): Drafts an llms.txt file from a website's own pages.
- [Schema markup checker and guide](${base}/schema-markup): Checks a website's JSON-LD and explains which schema types to add.
- [Guides](${base}/guides): Plain-English AEO, SEO and GEO guides with sources for every claim.
- [AEO vs SEO vs GEO](${base}/guides/aeo-vs-seo-vs-geo): What each discipline covers, how they compare, and which to do first.
- [About](${base}/about): What CrawlSite.si does and how it works.
- [Contact](${base}/contact): Questions about audits, plans, billing or the crawler. Email: ${CONTACT_EMAIL}
- [About CrawlSiteBot](${base}/bot): How the CrawlSite.si crawler identifies itself and behaves.
- [Terms of Service](${base}/terms)
- [Privacy Policy](${base}/privacy)
- [Refund Policy](${base}/refund-policy)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
