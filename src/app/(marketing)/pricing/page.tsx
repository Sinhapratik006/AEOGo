import { AgencyPricing } from "@/components/marketing/agency-pricing";
import { AGENCY_FAQ_ITEMS, Faq } from "@/components/marketing/faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { JsonLd } from "@/components/ui";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { appUrl } from "@/lib/env";
import { pageMetadata } from "@/lib/page-metadata";
import { auditIntervalLabel, manualAuditLabel, PLAN_LIST, websitesLabel } from "@/lib/plans";

export const metadata = pageMetadata("/pricing");

const ROWS: Array<{ label: string; value: (plan: (typeof PLAN_LIST)[number]) => string }> = [
  { label: "Price, billed monthly", value: (p) => (p.priceMonthly ? `$${p.priceMonthly}/mo` : "Free") },
  { label: "Price, billed yearly", value: (p) => (p.priceYearly ? `$${p.priceYearly.toLocaleString("en-US")}/yr` : p.priceMonthly ? "Monthly only" : "Free") },
  { label: "Websites", value: (p) => websitesLabel(p.maxWebsites).replace(/ websites?/, "") },
  { label: "Pages per audit", value: (p) => p.maxPages.toLocaleString("en-US") },
  { label: "Automatic audits", value: (p) => auditIntervalLabel(p.auditIntervalHours) },
  { label: "AI-written fixes per audit", value: (p) => String(p.aiDraftsPerAudit) },
  { label: "On-demand audits", value: (p) => manualAuditLabel(p).replace(/ on-demand audits?/, "") },
  { label: "AI keyword generator: keywords per week", value: (p) => (p.keywordsPerRun ? String(p.keywordsPerRun) : "—") },
  { label: "Pages given keyword fixes, per week", value: (p) => (p.keywordPagesPerRun ? String(p.keywordPagesPerRun) : "—") },
  { label: "SEO analytics: AI page fixes per day", value: (p) => (p.seoAnalytics ? String(p.searchAnswersPerDay) : "—") },
  { label: "GitHub pull requests per month", value: (p) => (p.githubPullRequests ? String(p.githubPullRequestsPerMonth) : "—") },
  { label: "Pages AI adds content to, per pull request", value: (p) => (p.githubPullRequests ? String(p.aiPagesPerPullRequest) : "—") },
  { label: "AI crawler & robots.txt checks", value: () => "✓" },
  { label: "llms.txt & schema generator", value: () => "✓" },
  { label: "Score history & email reports", value: () => "✓" },
];

function pricingJsonLd(): Record<string, unknown> {
  const base = appUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${base}/pricing#webpage`,
        name: "CrawlSite.si pricing",
        url: `${base}/pricing`,
        inLanguage: "en",
        isPartOf: { "@id": `${base}/#website` },
        mainEntity: { "@id": `${base}/pricing#software` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${base}/pricing#software`,
        name: "CrawlSite.si",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: `${base}/`,
        publisher: { "@id": `${base}/#organization` },
        offers: [...PLAN_LIST.map((plan) => ({
          "@type": "Offer",
          name: `${plan.name} plan`,
          description: plan.tagline,
          price: plan.priceMonthly.toFixed(2),
          priceCurrency: "USD",
          url: `${base}/pricing`,
          ...(plan.priceMonthly > 0 && !plan.priceYearly && {
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: plan.priceMonthly.toFixed(2),
              priceCurrency: "USD",
              billingDuration: 1,
              billingIncrement: 1,
              unitCode: "MON",
            },
          }),
          ...(plan.priceYearly > 0 && {
            priceSpecification: [
              {
                "@type": "UnitPriceSpecification",
                price: plan.priceMonthly.toFixed(2),
                priceCurrency: "USD",
                billingDuration: 1,
                billingIncrement: 1,
                unitCode: "MON",
              },
              {
                "@type": "UnitPriceSpecification",
                price: plan.priceYearly.toFixed(2),
                priceCurrency: "USD",
                billingDuration: 1,
                billingIncrement: 1,
                unitCode: "ANN",
              },
            ],
          }),
        })),
        ...(agencyPlansOnSale() ? AGENCY_TIER_IDS.map((id) => AGENCY_TIERS[id]) : []).map((tier) => ({
          "@type": "Offer",
          name: `${tier.name} plan`,
          description: `${tier.maxSites === null ? "Unlimited client websites" : `Up to ${tier.maxSites} client websites`} and ${tier.monthlyCredits} credits a month`,
          price: tier.priceMonthly.toFixed(2),
          priceCurrency: "USD",
          url: `${base}/pricing#agencies`,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: tier.priceMonthly.toFixed(2),
            priceCurrency: "USD",
            billingDuration: 1,
            billingIncrement: 1,
            unitCode: "MON",
          },
        }))],
      },
    ],
  };
}

export default function PricingPage() {
  return (
    <>
      <JsonLd data={pricingJsonLd()} />
      <section className="bg-linear-to-b from-aurora-50/80 to-canvas">
        <div className="mx-auto max-w-6xl px-4 pt-16 pb-10 text-center sm:px-6">
          <h1 className="text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">Pricing</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-600">
            Growth covers 2 websites and Pro covers 3 on a single subscription. Pay monthly, or pay yearly and get 2 months free. Managing websites for clients? See the{" "}<a href="#agencies" className="font-medium text-aurora-600 hover:underline">agency plans</a>. Start with the free plan, or subscribe and enter your URL — the AEO automation starts immediately.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <h2 className="sr-only">Plans</h2>
        <PricingCards />
        <AgencyPricing />
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-ink-900">Compare plans</h2>
        <div className="mt-6 overflow-x-auto rounded-2xl border border-ink-200 bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink-50 text-ink-600">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Feature
                </th>
                {PLAN_LIST.map((plan) => (
                  <th key={plan.id} scope="col" className="px-5 py-3 font-semibold text-ink-900">
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="px-5 py-3 font-normal text-ink-700">
                    {row.label}
                  </th>
                  {PLAN_LIST.map((plan) => (
                    <td key={plan.id} className="px-5 py-3 text-ink-900">
                      {row.value(plan)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-ink-500">
          Prices in USD, excluding applicable taxes. Payments are processed by{" "}
          <a href="https://dodopayments.com/" target="_blank" rel="noopener" className="font-medium text-aurora-600 hover:underline">
            Dodo Payments
          </a>
          , our merchant of record.
        </p>
      </section>

      <section className="bg-ink-50">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-ink-900">Questions</h2>
          <div className="mt-6">
            <Faq />
          </div>
          <h2 className="mt-14 text-2xl font-bold tracking-tight text-ink-900">Questions about agency plans</h2>
          <div className="mt-6">
            <Faq items={AGENCY_FAQ_ITEMS} />
          </div>
        </div>
      </section>
    </>
  );
}
