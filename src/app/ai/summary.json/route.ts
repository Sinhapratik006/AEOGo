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
    pages: SITE_PAGES.map((p) => ({ title: p.title, url: `${base}${p.path}`, description: p.description, updated: p.updated })),
    faq: `${base}/ai/faq.json`,
    llmsTxt: `${base}/llms.txt`,
  });
}
