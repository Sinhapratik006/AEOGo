import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AgencyPlanForm } from "@/components/dashboard/agency-billing";
import { AgencyTabs } from "@/components/dashboard/agency-tabs";
import { EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { CHECKOUT_ALLOWED_STATUSES } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { findAgency } from "@/lib/server/agency";
import { requireUser } from "@/lib/server/auth";
import { Clients } from "./clients";
import { PaymentNotice } from "./payment-notice";

export const metadata: Metadata = { title: "Agency" };

export default function AgencyPage() {
  return (
    <>
      <PageHeader title="Agency" description="All your client websites and how they are doing." />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <AgencyView />
      </Suspense>
    </>
  );
}

async function AgencyView() {
  const user = await requireUser();
  // Relative times ("in 6 days") read the clock, so this must render at request time.
  await connection();
  const agency = await findAgency(user.id);
  if (!agency || CHECKOUT_ALLOWED_STATUSES.includes(agency.status)) {
    if (!agency && !agencyPlansOnSale()) {
      return <EmptyState title="Agency plans aren't available yet" description="Please check back soon." />;
    }
    return (
      <div className="space-y-6">
        {agency?.periodEnd && (
          <Notice tone="amber" title="Your agency plan has ended">
            Audits are stopped for your client websites. Choose a plan to start them again.
            {agency.topupCredits > 0 && ` Your ${agency.topupCredits} top-up credits are still here.`}
          </Notice>
        )}
        <AgencyPlanForm initialName={agency?.name ?? ""} initialTier={agency?.tier ?? "agency_starter"} />
        {agency && <Clients agency={agency} />}
      </div>
    );
  }
  return (
    <>
      <AgencyTabs />
      <div className="space-y-6">
        <PaymentNotice agency={agency} />
        <Clients agency={agency} />
      </div>
    </>
  );
}
