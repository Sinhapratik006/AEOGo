"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AGENCY_TIERS, CREDIT_PACKS, type CreditPackId } from "@/lib/agency-plans";
import { api, errorMessage } from "@/lib/client/api";
import { AGENCY_TIER_IDS, type AgencyTierId } from "@/lib/constants";
import { Field, FormError, Spinner } from "../form";
import { buttonClasses, Card, cn } from "../ui";
import { ActionButton } from "./website-actions";

async function goToCheckout(path: string, body: unknown): Promise<never> {
  const { checkoutUrl } = await api<{ checkoutUrl: string }>(path, { body });
  window.location.assign(checkoutUrl);
  return new Promise<never>(() => undefined); // Keep the spinner while the browser navigates away.
}

const sitesLabel = (tier: AgencyTierId) => {
  const { maxSites } = AGENCY_TIERS[tier];
  return maxSites === null ? "Unlimited client sites" : `Up to ${maxSites} client sites`;
};

/** Name and plan for a new agency, or one whose plan ended. */
export function AgencyPlanForm({ initialName, initialTier }: { initialName: string; initialTier: AgencyTierId }) {
  const [name, setName] = useState(initialName);
  const [tier, setTier] = useState<AgencyTierId>(initialTier);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await goToCheckout("/api/agency", { name, tier });
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit} className="space-y-6">
        <Field id="agency-name" label="Agency name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} className="max-w-md" />
        <fieldset>
          <legend className="text-sm font-medium text-ink-800">Plan</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {AGENCY_TIER_IDS.map((id) => (
              <label
                key={id}
                className={cn(
                  "cursor-pointer rounded-xl border p-4 text-sm has-focus-visible:ring-2 has-focus-visible:ring-aurora-600",
                  tier === id ? "border-aurora-600 bg-aurora-50" : "border-ink-200",
                )}
              >
                <input type="radio" name="tier" value={id} checked={tier === id} onChange={() => setTier(id)} className="sr-only" />
                <span className="font-semibold text-ink-900">{AGENCY_TIERS[id].name}</span>
                <span className="mt-1 block text-ink-700">${AGENCY_TIERS[id].priceMonthly}/month</span>
                <span className="mt-2 block text-ink-600">{sitesLabel(id)}</span>
                <span className="block text-ink-600">{AGENCY_TIERS[id].monthlyCredits} credits a month</span>
              </label>
            ))}
          </div>
        </fieldset>
        <FormError message={error} />
        <button type="submit" disabled={pending} className={buttonClasses("primary")}>
          {pending && <Spinner />}
          Continue to payment
        </button>
      </form>
    </Card>
  );
}

export function TopupButtons({ packs }: { packs: CreditPackId[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {packs.map((pack) => (
        <ActionButton key={pack} onAction={() => goToCheckout("/api/agency/topup", { pack })}>
          {`Add ${CREDIT_PACKS[pack].credits} credits · $${CREDIT_PACKS[pack].price}`}
        </ActionButton>
      ))}
    </div>
  );
}

/** Upgrade, downgrade, cancel and undo buttons for a running plan. */
export function AgencyPlanActions({
  tier,
  pendingTier,
  canChange,
  cancelling,
}: {
  tier: AgencyTierId;
  pendingTier: AgencyTierId | null;
  canChange: boolean;
  cancelling: boolean;
}) {
  const router = useRouter();
  const change = (to: AgencyTierId) => async () => {
    await api("/api/agency/plan", { body: { tier: to } });
    // Picks up the payment for an upgrade without waiting for the webhook.
    await api("/api/agency/sync").catch(() => undefined);
    router.refresh();
  };
  const cancel = (resume: boolean) => async () => {
    await api("/api/agency/cancel", { body: { resume } });
    router.refresh();
  };
  if (cancelling) {
    return <ActionButton onAction={cancel(true)}>Keep my plan</ActionButton>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {canChange &&
        AGENCY_TIER_IDS.filter((id) => id !== (pendingTier ?? tier)).map((id) => {
          const { name, priceMonthly } = AGENCY_TIERS[id];
          const upgrade = priceMonthly > AGENCY_TIERS[tier].priceMonthly;
          return (
            <ActionButton
              key={id}
              onAction={change(id)}
              confirmText={
                id === tier
                  ? undefined
                  : upgrade
                    ? `Upgrade to ${name} for $${priceMonthly} a month? You pay now, less the unused part of your current plan. A new billing month starts with ${AGENCY_TIERS[id].monthlyCredits} credits, and unused monthly credits expire. Top-ups are kept.`
                    : `Move to ${name} for $${priceMonthly} a month at your next renewal? You keep your current plan until then.`
              }
            >
              {id === tier ? `Stay on ${name}` : `${upgrade ? "Upgrade" : "Move down"} to ${name} · $${priceMonthly}/mo`}
            </ActionButton>
          );
        })}
      <ActionButton variant="danger" onAction={cancel(false)} confirmText="Cancel your agency plan? It stays active until the end of the billing period, then audits stop for every client website.">
        Cancel plan
      </ActionButton>
    </div>
  );
}

const POLL_MS = 3000;
const GIVE_UP_MS = 3 * 60_000;

/** Waits for a checkout to be confirmed, then returns to the agency page. */
export function AgencyCheckoutStatus({ failed }: { failed: boolean }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (failed) return;
    const startedAt = Date.now();
    let stopped = false;
    let timer: number | undefined;
    async function poll() {
      try {
        const { done } = await api<{ done: boolean }>("/api/agency/sync");
        if (stopped) return;
        if (done) {
          router.replace("/dashboard/agency");
          router.refresh();
          return;
        }
      } catch {
        // Keep polling; transient errors are expected while the payment settles.
      }
      if (stopped) return;
      if (Date.now() - startedAt > GIVE_UP_MS) return setTimedOut(true);
      timer = window.setTimeout(poll, POLL_MS);
    }
    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [failed, router]);

  return (
    <div className="text-center">
      <h1 className="flex items-center justify-center gap-3 text-2xl font-bold text-ink-900">
        {!failed && !timedOut && <Spinner className="h-5 w-5" />}
        {failed ? "Payment didn't go through" : "Confirming your payment"}
      </h1>
      <p className="mt-2 text-sm text-ink-600">
        {failed
          ? "Nothing was charged. You can try again with the same or a different payment method."
          : timedOut
            ? "This is taking longer than usual. Your plan or credits will appear as soon as the payment is confirmed, so it's safe to leave this page."
            : "This usually takes a few seconds. Please keep this page open."}
      </p>
      <Link href="/dashboard/agency" className={cn(buttonClasses("secondary", "sm"), "mt-8")}>
        Back to agency
      </Link>
    </div>
  );
}
