"use client";

import { useState } from "react";
import type { BillingInterval } from "@/lib/constants";
import { auditIntervalLabel, hasYearly, PLAN_LIST, websitesLabel, yearlyPerMonth } from "@/lib/plans";
import { BillingToggle } from "../billing-toggle";
import { Badge, ButtonLink, CheckIcon, cn } from "../ui";

export function PricingCards() {
  const [interval, setBilling] = useState<BillingInterval>("monthly");
  return (
    <>
      <div className="mb-10 flex justify-center">
        <BillingToggle value={interval} onChange={setBilling} />
      </div>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Yearly billing lists only the plans that offer it (Agency is monthly only). */}
        {PLAN_LIST.filter((plan) => interval === "monthly" || plan.priceMonthly === 0 || hasYearly(plan)).map((plan) => {
          const yearly = interval === "yearly" && plan.priceYearly > 0;
          return (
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
                <span className="text-4xl font-bold tracking-tight text-ink-900">
                  {yearly ? `$${yearlyPerMonth(plan)}` : `$${plan.priceMonthly}`}
                </span>
                <span className="text-sm text-ink-500">/month</span>
              </p>
              <p className="mt-1 min-h-4 text-xs text-ink-500">
                {yearly
                  ? `$${plan.priceYearly.toLocaleString("en-US")} billed yearly · save $${(plan.priceMonthly * 12 - plan.priceYearly).toLocaleString("en-US")}`
                  : plan.priceMonthly > 0
                    ? "Billed monthly, cancel anytime"
                    : "No card needed"}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {websitesLabel(plan.maxWebsites)} · {auditIntervalLabel(plan.auditIntervalHours).toLowerCase()} audits · up to{" "}
                {plan.maxPages.toLocaleString("en-US")} pages
              </p>
              <ButtonLink
                href={`/signup?plan=${plan.id}${yearly ? "&billing=yearly" : ""}`}
                variant={plan.highlighted ? "primary" : "secondary"}
                className="mt-6 w-full"
              >
                Start with {plan.name}
              </ButtonLink>
              {plan.spotlight && (
                <div className="mt-8 rounded-xl border border-aurora-600/50 bg-aurora-50 p-4 text-sm">
                  <p className="text-xs font-semibold tracking-wide text-aurora-700 uppercase">Only in {plan.name}</p>
                  <p className="mt-1.5 font-semibold text-ink-900">{plan.spotlight.title}</p>
                  <ul className="mt-3 space-y-2 text-ink-800">
                    {plan.spotlight.points.map((point) => (
                      <li key={point} className="flex gap-2.5">
                        <CheckIcon className="mt-px shrink-0 text-aurora-600" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ul className={cn("space-y-3 text-sm text-ink-700", plan.spotlight ? "mt-6" : "mt-8")}>
                {plan.features.map((feature) => (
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
    </>
  );
}
