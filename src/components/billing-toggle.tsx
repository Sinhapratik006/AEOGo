"use client";

import { BILLING_INTERVALS, type BillingInterval } from "@/lib/constants";
import { cn } from "./ui";

const LABEL: Record<BillingInterval, string> = { monthly: "Monthly", yearly: "Yearly" };

/** Monthly / Yearly switch. Yearly carries a "2 months free" note. */
export function BillingToggle({
  value,
  onChange,
  className,
}: {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Billing" className={cn("inline-flex rounded-full border border-ink-200 bg-surface p-1 text-sm", className)}>
      {BILLING_INTERVALS.map((interval) => (
        <button
          key={interval}
          type="button"
          role="radio"
          aria-checked={value === interval}
          onClick={() => onChange(interval)}
          className={cn(
            "rounded-full px-4 py-1.5 font-medium transition",
            value === interval ? "bg-accent text-on-accent" : "text-ink-600 hover:text-ink-900",
          )}
        >
          {LABEL[interval]}
          {interval === "yearly" && (
            <span className={cn("ml-1.5 text-xs", value === interval ? "opacity-90" : "text-emerald-600")}>2 months free</span>
          )}
        </button>
      ))}
    </div>
  );
}
