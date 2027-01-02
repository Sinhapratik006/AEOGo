"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, errorMessage } from "@/lib/client/api";
import type { BillingInterval, PlanId } from "@/lib/constants";
import { hasYearly, PLAN_LIST } from "@/lib/plans";
import { BillingToggle } from "../billing-toggle";
import { Spinner } from "../form";
import { buttonClasses, cn } from "../ui";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function ActionButton({
  children,
  onAction,
  variant = "secondary",
  confirmText,
  disabled,
}: {
  children: ReactNode;
  onAction: () => Promise<void>;
  variant?: Variant;
  confirmText?: string;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    setPending(true);
    try {
      await onAction();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button type="button" onClick={run} disabled={disabled || pending} className={buttonClasses(variant, "sm")}>
        {pending && <Spinner />}
        {children}
      </button>
      {error && (
        <span role="alert" className="mt-1 max-w-xs text-xs text-rose-600">
          {error}
        </span>
      )}
    </span>
  );
}

export function RunAuditButton({
  websiteId,
  disabled,
  nextAvailable,
  cost,
  compact,
}: {
  websiteId: string;
  disabled?: boolean;
  /** Set when the plan's on-demand audits are used up, e.g. "in 6 days". */
  nextAvailable?: string;
  /** Credits it costs, for an agency's client website. */
  cost?: number;
  /** Less prominent, for lists. */
  compact?: boolean;
}) {
  const router = useRouter();
  if (nextAvailable) {
    return (
      <div className="flex flex-col items-start lg:items-end">
        <button type="button" disabled className={buttonClasses("primary", "sm")}>
          Run audit now
        </button>
        <span className="mt-1 text-xs text-ink-500">On-demand audit used. Next one available {nextAvailable}.</span>
      </div>
    );
  }
  return (
    <ActionButton
      variant={compact ? "secondary" : "primary"}
      disabled={disabled}
      onAction={async () => {
        await api(`/api/websites/${websiteId}/audit`);
        router.refresh();
      }}
    >
      {compact ? "Run audit" : "Run audit now"}
      {cost !== undefined && ` · ${cost} credit${cost === 1 ? "" : "s"}`}
    </ActionButton>
  );
}

export function CheckoutButton({
  websiteId,
  label,
  variant = "primary",
  plan,
  interval,
}: {
  websiteId: string;
  label: string;
  variant?: Variant;
  /** Plan to buy. Defaults to the plan the website is already on. */
  plan?: PlanId;
  /** Billing interval to buy. Defaults to monthly. */
  interval?: BillingInterval;
}) {
  return (
    <ActionButton
      variant={variant}
      onAction={async () => {
        const res = await api<{ checkoutUrl?: string }>(`/api/websites/${websiteId}/checkout`, { body: { plan, interval } });
        // No checkout URL: the website joined a free slot of an existing multi-website plan.
        if (!res.checkoutUrl) {
          window.location.reload();
          return;
        }
        window.location.assign(res.checkoutUrl);
        await new Promise(() => undefined); // Keep the spinner while the browser navigates away.
      }}
    >
      {label}
    </ActionButton>
  );
}

export function CancelPlanButton({ websiteId, sharedFrom }: { websiteId: string; sharedFrom?: string }) {
  const router = useRouter();
  return (
    <ActionButton
      variant="danger"
      confirmText={
        sharedFrom
          ? `Remove this website from the plan you pay for on ${sharedFrom}? Automation stops now and the slot becomes free for another website.`
          : "Cancel this plan? It stays active until the end of the current billing period, then automation stops for every website it covers."
      }
      onAction={async () => {
        await api(`/api/websites/${websiteId}/cancel`, { body: { resume: false } });
        router.refresh();
      }}
    >
      {sharedFrom ? "Remove from plan" : "Cancel plan"}
    </ActionButton>
  );
}

export function ResumePlanButton({ websiteId }: { websiteId: string }) {
  const router = useRouter();
  return (
    <ActionButton
      variant="primary"
      onAction={async () => {
        await api(`/api/websites/${websiteId}/cancel`, { body: { resume: true } });
        router.refresh();
      }}
    >
      Keep my plan
    </ActionButton>
  );
}

export function RemoveWebsiteButton({
  websiteId,
  isClient = false,
  listedAs,
}: {
  websiteId: string;
  isClient?: boolean;
  /** The client's name, when the button is in the client list: the question names it, and the list stays open. */
  listedAs?: string;
}) {
  const router = useRouter();
  return (
    <ActionButton
      variant="danger"
      confirmText={
        isClient
          ? `Remove ${listedAs ?? "this client"} and its audit history? This can't be undone, and its report link stops working. Credits for work that hasn't started are returned.`
          : "Remove this website and its audit history? This can't be undone."
      }
      onAction={async () => {
        await api(`/api/websites/${websiteId}`, { method: "DELETE" });
        if (!listedAs) router.push(isClient ? "/dashboard/agency" : "/dashboard");
        router.refresh();
      }}
    >
      {listedAs ? (
        <>
          Remove<span className="sr-only"> {listedAs}</span>
        </>
      ) : isClient ? (
        "Remove client"
      ) : (
        "Remove website"
      )}
    </ActionButton>
  );
}

export function ManageBillingButton({ label = "Manage billing", variant = "secondary" }: { label?: string; variant?: Variant }) {
  return (
    <ActionButton
      variant={variant}
      onAction={async () => {
        const res = await api<{ url: string }>("/api/billing/portal");
        window.location.assign(res.url);
        await new Promise(() => undefined);
      }}
    >
      {label}
    </ActionButton>
  );
}

export function ExportLink({ auditId }: { auditId: string }) {
  return (
    <a href={`/api/audits/${auditId}/export`} className={cn(buttonClasses("secondary", "sm"))} download>
      Export CSV
    </a>
  );
}

/** Upgrade buttons for a Free website: one per paid plan, monthly or yearly. */
export function UpgradeChoices({ websiteId }: { websiteId: string }) {
  const [interval, setBilling] = useState<BillingInterval>("monthly");
  return (
    <div className="flex flex-col items-start gap-3">
      <BillingToggle value={interval} onChange={setBilling} />
      <div className="flex flex-wrap gap-2">
        {PLAN_LIST.filter((p) => p.priceMonthly > 0 && (interval === "monthly" || hasYearly(p))).map((p) => (
          <CheckoutButton
            key={`${p.id}-${interval}`}
            websiteId={websiteId}
            plan={p.id}
            interval={interval}
            label={`${p.name} · ${interval === "yearly" ? `$${p.priceYearly.toLocaleString("en-US")}/yr` : `$${p.priceMonthly}/mo`}`}
            variant={p.highlighted ? "primary" : "secondary"}
          />
        ))}
      </div>
    </div>
  );
}
