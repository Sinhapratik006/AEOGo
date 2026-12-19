"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { AUTOMATION_STATUSES, type PlanId, type WebsiteStatus } from "@/lib/constants";
import { Spinner } from "../form";
import { buttonClasses, CheckIcon, cn } from "../ui";
import { CheckoutButton } from "./website-actions";

interface StatusResponse {
  website: { plan: PlanId; status: WebsiteStatus };
}

/** A website upgrading from Free is already running, so then only a paid plan counts as activated. */
function isActivated(site: StatusResponse["website"], boughtPlan: PlanId): boolean {
  return (site.plan !== "free" || boughtPlan === "free") && AUTOMATION_STATUSES.includes(site.status);
}

const POLL_INTERVAL_MS = 3000;
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;

export function CheckoutStatus({
  websiteId,
  domain,
  initialPlan,
  initialStatus,
  boughtPlan,
  subscriptionId,
  paymentStatus,
}: {
  websiteId: string;
  domain: string;
  initialPlan: PlanId;
  initialStatus: WebsiteStatus;
  /** The plan of the latest checkout. */
  boughtPlan: PlanId;
  /** From Dodo's return URL; verified on the server. */
  subscriptionId?: string;
  paymentStatus: string | null;
}) {
  const router = useRouter();
  const [site, setSite] = useState<StatusResponse["website"]>({ plan: initialPlan, status: initialStatus });
  const [timedOut, setTimedOut] = useState(false);
  const startedAt = useRef<number | null>(null);

  const active = isActivated(site, boughtPlan);
  const onFree = site.plan === "free" && AUTOMATION_STATUSES.includes(site.status);
  const failed = !active && (site.status === "payment_failed" || paymentStatus === "failed" || paymentStatus === "cancelled");

  useEffect(() => {
    if (active || failed) return;
    startedAt.current ??= Date.now();
    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      try {
        const data = await api<StatusResponse>(`/api/websites/${websiteId}/sync`, { body: { subscriptionId } });
        if (cancelled) return;
        setSite(data.website);
        if (isActivated(data.website, boughtPlan)) return;
      } catch {
        // Keep polling; transient errors are expected while the payment settles.
      }
      if (cancelled) return;
      if (Date.now() - (startedAt.current ?? Date.now()) > GIVE_UP_AFTER_MS) {
        setTimedOut(true);
        return;
      }
      timer = window.setTimeout(poll, POLL_INTERVAL_MS);
    }
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [websiteId, boughtPlan, subscriptionId, active, failed]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => router.push(`/dashboard/websites/${websiteId}`), 2500);
    return () => window.clearTimeout(timer);
  }, [active, router, websiteId]);

  if (failed) {
    return (
      <div className="text-center">
        <h1 className="text-2xl font-bold text-ink-900">Payment didn&apos;t go through</h1>
        <p className="mt-2 text-sm text-ink-600">
          No charge was made for {domain}. {onFree ? "It keeps running on the Free plan, and you can" : "You can"} try again
          with the same or a different payment method.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {onFree ? (
            <Link href={`/dashboard/websites/${websiteId}#upgrade`} className={buttonClasses("primary", "sm")}>
              Choose a plan
            </Link>
          ) : (
            <CheckoutButton websiteId={websiteId} label="Try again" />
          )}
          <Link href="/dashboard" className={buttonClasses("secondary", "sm")}>
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Activation and the first audit are queued in the same database transaction.
  const steps = [
    { label: boughtPlan === "free" ? "Checkout completed" : "Payment received", done: true },
    { label: "Subscription activated", done: active },
    { label: "First AEO audit started", done: active },
  ];

  return (
    <div className="text-center">
      <h1 className="text-2xl font-bold text-ink-900">{active ? "You're all set!" : boughtPlan === "free" ? "Setting up your free plan…" : "Confirming your payment…"}</h1>
      <p className="mt-2 text-sm text-ink-600">
        {active
          ? `The AEO automation for ${domain} is running. Taking you to your dashboard…`
          : "This usually takes a few seconds. Please keep this page open."}
      </p>
      <ol className="mx-auto mt-8 max-w-xs space-y-4 text-left">
        {steps.map((step, index) => {
          const current = !step.done && steps.slice(0, index).every((s) => s.done);
          return (
            <li key={step.label} className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                  step.done ? "bg-emerald-600 text-on-accent" : current ? "bg-aurora-100 text-aurora-600" : "bg-ink-100 text-ink-400",
                )}
              >
                {step.done ? <CheckIcon className="h-4 w-4" /> : current ? <Spinner /> : index + 1}
              </span>
              <span className={cn("text-sm", step.done ? "font-medium text-ink-900" : "text-ink-500")}>{step.label}</span>
            </li>
          );
        })}
      </ol>
      {timedOut && !active && (
        <div className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          This is taking longer than usual. Your payment is still being confirmed by the payment provider (some payment
          methods take a few minutes). We&apos;ll start the audit automatically and email you, so it&apos;s safe to leave
          this page.
        </div>
      )}
      <div className="mt-8">
        <Link href={`/dashboard/websites/${websiteId}`} className={buttonClasses(active ? "primary" : "secondary", "sm")}>
          Go to {domain}
        </Link>
      </div>
    </div>
  );
}
