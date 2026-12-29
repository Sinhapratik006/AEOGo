import { AGENCY_SITE_PLAN, AGENCY_TIERS, CREDIT_COSTS, CREDIT_PACKS } from "@/lib/agency-plans";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { PLANS } from "@/lib/plans";
import { customDomainsAvailable } from "@/lib/vercel";
import { Badge, ButtonLink, CheckIcon } from "../ui";

const depth = PLANS[AGENCY_SITE_PLAN];

/** Agency plans. They can be bought once their Dodo products are set; until then they're announced. */
export function AgencyPricing() {
  const onSale = agencyPlansOnSale();
  return (
    <div id="agencies" className="mt-20 scroll-mt-20">
      <div className="mb-10 text-center">
        <h2 className="text-3xl font-bold tracking-tight text-ink-900">Agency plans</h2>
        <p className="mx-auto mt-3 max-w-2xl text-ink-600">
          Run audits and fixes for all your clients from one subscription. An audit costs {CREDIT_COSTS.audit} credit and a GitHub
          pull request with fixes costs {CREDIT_COSTS.pull_request}. Need more? Add {CREDIT_PACKS.credits_25.credits} credits for $
          {CREDIT_PACKS.credits_25.price}.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {AGENCY_TIER_IDS.map((id) => {
          const tier = AGENCY_TIERS[id];
          const features = [
            tier.maxSites === null ? "Unlimited client websites" : `Up to ${tier.maxSites} client websites`,
            `${tier.monthlyCredits} credits every month`,
            `Up to ${depth.maxPages.toLocaleString("en-US")} pages per audit`,
            `AI visibility tracking: ${depth.visibilityQuestions} questions per client`,
            "Weekly or monthly automatic audits for each client",
            "A private report link for each client",
            ...(tier.whiteLabel ? ["White-label reports: your logo and colors, no CrawlSite.si branding", customDomainsAvailable() ? "Reports on your own domain" : "Reports on your own domain (coming soon)"] : []),
          ];
          return (
            <div key={id} className="relative flex flex-col rounded-2xl border border-ink-200 bg-surface p-8">
              {!onSale && (
                <Badge tone="indigo" className="absolute -top-3 left-8 bg-accent text-on-accent ring-aurora-600">
                  Coming soon
                </Badge>
              )}
              <h3 className="text-lg font-semibold text-ink-900">{tier.name}</h3>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-ink-900">${tier.priceMonthly}</span>
                <span className="text-sm text-ink-500">/month</span>
              </p>
              <p className="mt-1 text-xs text-ink-500">Billed monthly, cancel anytime</p>
              <ButtonLink href={onSale ? "/signup?next=/dashboard/agency" : "/contact"} variant="secondary" className="mt-6 w-full">
                {onSale ? `Start with ${tier.name}` : "Contact us"}
              </ButtonLink>
              <ul className="mt-8 space-y-3 text-sm text-ink-700">
                {features.map((feature) => (
                  <li key={feature} className="flex gap-2.5">
                    <CheckIcon className="mt-px shrink-0 text-aurora-600" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
