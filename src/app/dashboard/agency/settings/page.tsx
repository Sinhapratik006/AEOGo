import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgencyPlanActions, TopupButtons } from "@/components/dashboard/agency-billing";
import { AgencyTabs } from "@/components/dashboard/agency-tabs";
import { Card, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { getDb } from "@/db";
import { creditLedger, subscriptions, websites, type CreditLedgerKind } from "@/db/schema";
import { AGENCY_TIERS, CREDIT_COSTS, CREDIT_PACKS, type CreditPackId } from "@/lib/agency-plans";
import { CHECKOUT_ALLOWED_STATUSES, isAutomationStatus } from "@/lib/constants";
import { productIdForPack } from "@/lib/dodo";
import { formatDate } from "@/lib/format";
import { findAgency } from "@/lib/server/agency";
import { requireUser } from "@/lib/server/auth";
import { BrandingCard } from "../branding-card";
import { DomainCard } from "../domain-card";
import { PaymentNotice } from "../payment-notice";

export const metadata: Metadata = { title: "Agency settings" };

const LEDGER_LABEL: Record<CreditLedgerKind, string> = {
  monthly_grant: "Monthly credits",
  monthly_expiry: "Unused monthly credits expired",
  topup: "Top-up",
  topup_reversal: "Top-up refunded",
  audit: "Audit",
  pull_request: "Fixes pull request",
  page_fix: "AI page fix",
  refund: "Credits returned",
};

export default function AgencySettingsPage() {
  return (
    <>
      <PageHeader title="Agency" description="Your plan and credits, and how client reports look." />
      <AgencyTabs />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <SettingsView />
      </Suspense>
    </>
  );
}

async function SettingsView() {
  const user = await requireUser();
  await connection();
  const agency = await findAgency(user.id);
  // Without a plan there's nothing to set up: the agency page offers one.
  if (!agency || CHECKOUT_ALLOWED_STATUSES.includes(agency.status)) redirect("/dashboard/agency");
  const db = getDb();
  const [[subscription], history] = await Promise.all([
    db
      .select({ cancelling: subscriptions.cancelAtPeriodEnd, renews: subscriptions.nextBillingDate })
      .from(subscriptions)
      .where(eq(subscriptions.id, agency.subscriptionId ?? "")),
    db
      .select({
        id: creditLedger.id,
        kind: creditLedger.kind,
        monthlyDelta: creditLedger.monthlyDelta,
        topupDelta: creditLedger.topupDelta,
        balanceAfter: creditLedger.balanceAfter,
        createdAt: creditLedger.createdAt,
        domain: websites.domain,
      })
      .from(creditLedger)
      .leftJoin(websites, eq(websites.id, creditLedger.websiteId))
      .where(eq(creditLedger.agencyId, agency.id))
      .orderBy(desc(creditLedger.id))
      .limit(20),
  ]);
  const tier = AGENCY_TIERS[agency.tier];
  const running = isAutomationStatus(agency.status);
  const cancelling = subscription?.cancelling ?? false;
  const balance = agency.monthlyCredits + agency.topupCredits;
  const packs = (Object.keys(CREDIT_PACKS) as CreditPackId[]).filter(productIdForPack);

  return (
    <div className="space-y-6">
      <PaymentNotice agency={agency} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-ink-900">{agency.name}</h2>
              <p className="mt-1 text-sm text-ink-600">
                {tier.name}, ${tier.priceMonthly}/month.{" "}
                {tier.maxSites === null ? "Unlimited client sites." : `Up to ${tier.maxSites} client sites.`}
              </p>
              {subscription?.renews && (
                <p className="mt-1 text-sm text-ink-600">
                  {cancelling
                    ? `Ends on ${formatDate(subscription.renews)}.`
                    : agency.pendingTier
                      ? `Moves to ${AGENCY_TIERS[agency.pendingTier].name} on ${formatDate(subscription.renews)}.`
                      : `Renews on ${formatDate(subscription.renews)}.`}
                </p>
              )}
            </div>
            <StatusBadge status={agency.status} />
          </div>
          <AgencyPlanActions tier={agency.tier} pendingTier={agency.pendingTier} canChange={agency.status === "active"} cancelling={cancelling} />
        </Card>
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold text-ink-900">{balance} credit{balance === 1 ? "" : "s"} left</h2>
            <p className="mt-1 text-sm text-ink-600">
              {agency.monthlyCredits} monthly
              {agency.periodEnd && ` (expire on ${formatDate(agency.periodEnd)})`} and {agency.topupCredits} from top-ups.
            </p>
            <p className="mt-1 text-sm text-ink-600">
              An audit costs {CREDIT_COSTS.audit}, a pull request with fixes {CREDIT_COSTS.pull_request} and an AI page fix {CREDIT_COSTS.page_fix}.
            </p>
          </div>
          {running && <TopupButtons packs={packs} />}
        </Card>
      </div>
      <BrandingCard agency={agency} />
      <DomainCard agency={agency} />
      {history.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="px-4 py-3 text-left font-semibold text-ink-900">Credit history</caption>
            <thead className="border-y border-ink-200 bg-ink-50 text-xs text-ink-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Date</th>
                <th scope="col" className="px-4 py-3 font-medium">Activity</th>
                <th scope="col" className="px-4 py-3 font-medium">Website</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Credits</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 text-ink-700">
              {history.map((row) => {
                const change = row.monthlyDelta + row.topupDelta;
                return (
                  <tr key={row.id}>
                    <td className="px-4 py-3">{formatDate(row.createdAt)}</td>
                    <td className="px-4 py-3">{LEDGER_LABEL[row.kind]}</td>
                    <td className="px-4 py-3">{row.domain ?? "-"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{change > 0 ? `+${change}` : change}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.balanceAfter}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
