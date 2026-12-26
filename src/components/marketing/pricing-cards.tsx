import { auditIntervalLabel, PLAN_LIST, websitesLabel } from "@/lib/plans";
import { Badge, ButtonLink, CheckIcon, cn } from "../ui";

export function PricingCards() {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {PLAN_LIST.map((plan) => (
        <div
          key={plan.id}
          className={cn(
            "reveal card-glow relative flex flex-col rounded-2xl border bg-surface p-8",
            plan.highlighted ? "border-aurora-600 ring-1 ring-aurora-600" : "border-ink-200",
          )}
        >
          {plan.highlighted && (
            <Badge tone="indigo" className="absolute -top-3 left-8 bg-accent text-on-accent ring-aurora-600">
              Most popular
            </Badge>
          )}
          {plan.id === "free" && (
            <Badge tone="green" className="absolute -top-3 left-2 bg-emerald-500 text-on-accent ring-emerald-500">
              Free
            </Badge>
          )}
          <h3 className="text-lg font-semibold text-ink-900">{plan.name}</h3>
          <p className="mt-1 min-h-10 text-sm text-ink-600">{plan.tagline}</p>
          <p className="mt-6 flex items-baseline gap-1">
            <span className="text-4xl font-bold tracking-tight text-ink-900">{`$${plan.priceMonthly}`}</span>
            <span className="text-sm text-ink-500">/month</span>
          </p>
          <p className="mt-1 text-xs text-ink-500">
            {websitesLabel(plan.maxWebsites)} · {auditIntervalLabel(plan.auditIntervalHours).toLowerCase()} audits · up to {plan.maxPages.toLocaleString("en-US")} pages
          </p>
          <ButtonLink
            href={`/signup?plan=${plan.id}`}
            variant={plan.highlighted ? "primary" : "secondary"}
            className="mt-6 w-full"
          >
            Start with {plan.name}
          </ButtonLink>
          <ul className="mt-8 space-y-3 text-sm text-ink-700">
            {plan.features.map((feature) =>
              // "Everything in Starter, plus:" introduces the list rather than being a feature.
              feature.endsWith(":") ? (
                <li key={feature} className="font-semibold text-ink-900">
                  {feature}
                </li>
              ) : (
                <li key={feature} className="flex gap-2.5">
                  <CheckIcon className="mt-px shrink-0 text-aurora-600" />
                  {feature}
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
