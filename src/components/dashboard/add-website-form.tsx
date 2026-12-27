"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import type { BillingInterval, PlanId } from "@/lib/constants";
import { auditIntervalLabel, hasYearly, PLAN_LIST, PLANS, priceLabel, websitesLabel, yearlyPerMonth } from "@/lib/plans";
import { BillingToggle } from "../billing-toggle";
import { Field, FormError, Spinner } from "../form";
import { Badge, buttonClasses, CheckIcon, cn } from "../ui";

export function AddWebsiteForm({
  initialPlan,
  initialInterval = "monthly",
  initialUrl,
  freeTrialUsed,
}: {
  initialPlan: PlanId;
  initialInterval?: BillingInterval;
  initialUrl: string;
  /** Whether the user's lifetime free trial has already been claimed (then the Free plan is disabled). */
  freeTrialUsed: boolean;
}) {
  const [url, setUrl] = useState(initialUrl);
  // When the trial is used and the page was opened on the Free plan, start the
  // user on a paid plan so they can't end up submitting Free.
  const [plan, setPlan] = useState<PlanId>(freeTrialUsed && initialPlan === "free" ? "starter" : initialPlan);
  const [interval, setInterval_] = useState<BillingInterval>(
    initialInterval === "yearly" && PLANS[initialPlan].priceMonthly > 0 && !hasYearly(PLANS[initialPlan]) ? "monthly" : initialInterval,
  );
  // Agency is monthly only: switching to yearly moves an Agency pick to Pro, the same plan without Reddit.
  const setBilling = (next: BillingInterval) => {
    setInterval_(next);
    if (next === "yearly" && PLANS[plan].priceMonthly > 0 && !hasYearly(PLANS[plan])) setPlan("pro");
  };
  const [error, setError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [unreachable, setUnreachable] = useState<string | null>(null);
  const [existingWebsiteId, setExistingWebsiteId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function startCheckout(skipReachabilityCheck: boolean) {
    setError(null);
    setUrlError(null);
    setExistingWebsiteId(null);
    setPending(true);
    try {
      const res = await api<{ checkoutUrl?: string; websiteId?: string }>("/api/websites", {
        body: { url, plan, interval: yearly ? "yearly" : "monthly", skipReachabilityCheck },
      });
      // Free sites without a checkout, and sites added to a free slot of an existing multi-website plan,
      // activate immediately — no checkout page to visit.
      if (!res.checkoutUrl) {
        window.location.assign(res.websiteId ? `/dashboard/websites/${res.websiteId}` : "/dashboard");
        return;
      }
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      setPending(false);
      if (err instanceof ApiError && err.code === "UNREACHABLE") {
        setUnreachable(err.message);
        return;
      }
      setUnreachable(null);
      if (err instanceof ApiError && err.code === "ALREADY_SUBSCRIBED" && typeof err.data.websiteId === "string") {
        setExistingWebsiteId(err.data.websiteId);
      }
      if (err instanceof ApiError && err.field === "url") setUrlError(err.message);
      else setError(errorMessage(err));
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!url.trim()) {
      setUrlError("Enter your website address.");
      return;
    }
    void startCheckout(false);
  }

  const selected = PLANS[plan];
  const yearly = interval === "yearly" && selected.priceYearly > 0;

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <section className="rounded-xl border border-ink-200 bg-surface p-6 shadow-sm">
        <h2 className="text-base font-semibold text-ink-900">1. Your website</h2>
        <p className="mt-1 text-sm text-ink-600">We&apos;ll audit the whole site, starting from its homepage.</p>
        <Field
          id="url"
          name="url"
          label="Website address"
          placeholder="example.com"
          inputMode="url"
          autoComplete="url"
          autoFocus={!initialUrl}
          className="mt-5 max-w-lg"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setUnreachable(null);
            setUrlError(null);
          }}
          error={urlError}
          required
        />
        {existingWebsiteId && (
          <p className="mt-3 text-sm">
            <Link href={`/dashboard/websites/${existingWebsiteId}`} className="font-semibold text-aurora-600 hover:text-aurora-500">
              Go to this website&apos;s dashboard →
            </Link>
          </p>
        )}
      </section>

      <section className="rounded-xl border border-ink-200 bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink-900">2. Choose a plan</h2>
          <BillingToggle value={interval} onChange={setBilling} />
        </div>
        <fieldset className="mt-5">
          <legend className="sr-only">Plan</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PLAN_LIST.filter((option) => interval === "monthly" || option.priceMonthly === 0 || hasYearly(option)).map((option) => (
              <label
                key={option.id}
                className={cn(
                  "relative flex cursor-pointer flex-col rounded-xl border p-5 transition",
                  plan === option.id ? "border-aurora-600 bg-aurora-50/40 ring-1 ring-aurora-600" : "border-ink-200 hover:border-ink-300",
                  freeTrialUsed && option.id === "free" && "cursor-not-allowed opacity-60",
                )}
              >
                <input
                  type="radio"
                  name="plan"
                  value={option.id}
                  checked={plan === option.id}
                  disabled={freeTrialUsed && option.id === "free"}
                  onChange={() => setPlan(option.id)}
                  className="sr-only"
                />
                <span className="flex items-center justify-between">
                  <span className="font-semibold text-ink-900">{option.name}</span>
                  {option.highlighted && <Badge tone="indigo">Popular</Badge>}
                </span>
                <span className="mt-2 text-2xl font-bold text-ink-900">
                  {option.priceMonthly === 0 ? "Free" : `$${interval === "yearly" ? yearlyPerMonth(option) : option.priceMonthly}`}
                  {option.priceMonthly > 0 && <span className="text-sm font-normal text-ink-500">/mo</span>}
                </span>
                {interval === "yearly" && option.priceYearly > 0 && (
                  <span className="text-xs text-ink-500">${option.priceYearly.toLocaleString("en-US")} billed yearly</span>
                )}
                <span className="mt-3 flex flex-col gap-1.5 text-sm text-ink-600">
                  <span className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 text-aurora-600" />
                    {websitesLabel(option.maxWebsites)}
                  </span>
                  <span className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 text-aurora-600" />
                    Up to {option.maxPages.toLocaleString("en-US")} pages
                  </span>
                  <span className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 text-aurora-600" />
                    {auditIntervalLabel(option.auditIntervalHours)} audits
                  </span>
                  <span className="flex items-center gap-2">
                    <CheckIcon className="h-4 w-4 text-aurora-600" />
                    {option.aiDraftsPerAudit} AI fixes per audit
                  </span>
                </span>
              </label>
            ))}
          </div>
          {freeTrialUsed && (
            <p className="mt-4 text-sm text-ink-500">
              You have already used your free trial. Please choose a paid plan to continue.
            </p>
          )}
        </fieldset>
      </section>

      {unreachable && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>{unreachable}</p>
          <button
            type="button"
            onClick={() => void startCheckout(true)}
            disabled={pending}
            className={cn(buttonClasses("secondary", "sm"), "mt-3")}
          >
            My site is online, continue anyway
          </button>
        </div>
      )}
      <FormError message={error} />

      <div className="flex flex-col gap-4 rounded-xl border border-ink-200 bg-ink-50 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-ink-600">
          <p className="font-semibold text-ink-900">
            {selected.priceMonthly === 0
              ? `${selected.name} plan · Free`
              : `${selected.name} plan · ${priceLabel(selected, yearly ? "yearly" : "monthly")}${yearly ? " (2 months free)" : ""}`}
          </p>
          <p className="mt-1">
            {selected.priceMonthly === 0
              ? "No payment required. Your website is added immediately and the AEO audit starts right away."
              : selected.maxWebsites > 1
                ? `Covers ${selected.maxWebsites} websites. If your current ${selected.name} plan has a free slot, this website is added to it at no extra cost; otherwise you'll complete payment securely with Dodo Payments.`
                : "You'll complete payment securely with Dodo Payments. The automation starts as soon as it's confirmed."}
          </p>
        </div>
        <button type="submit" disabled={pending} className={buttonClasses("primary", "lg")}>
          {pending && <Spinner />}
          {selected.priceMonthly === 0 ? "Start free audit" : "Continue to checkout"}
        </button>
      </div>
    </form>
  );
}
