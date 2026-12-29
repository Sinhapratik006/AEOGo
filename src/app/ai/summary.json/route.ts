import { AGENCY_TIERS } from "@/lib/agency-plans";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { appUrl } from "@/lib/env";
import { PLAN_LIST } from "@/lib/plans";
import { SITE_PAGES, sitePage } from "@/lib/site-pages";

export function GET() {
  const base = appUrl();
  const { description, updated } = sitePage("/");
  return Response.json({
    name: "CrawlSite.si",
    url: `${base}/`,
    description,
    updated,
    plans: PLAN_LIST.map((p) => ({ name: p.name, priceMonthlyUsd: p.priceMonthly, priceYearlyUsd: p.priceYearly, websites: p.maxWebsites, pagesPerAudit: p.maxPages })),
    ...(agencyPlansOnSale() && {
      agencyPlans: AGENCY_TIER_IDS.map((id) => AGENCY_TIERS[id]).map((t) => ({ name: t.name, priceMonthlyUsd: t.priceMonthly, clientWebsites: t.maxSites ?? "unlimited", creditsPerMonth: t.monthlyCredits })),
    }),
    pages: SITE_PAGES.map((p) => ({ title: p.title, url: `${base}${p.path}`, description: p.description, updated: p.updated })),
    faq: `${base}/ai/faq.json`,
    llmsTxt: `${base}/llms.txt`,
  });
}
