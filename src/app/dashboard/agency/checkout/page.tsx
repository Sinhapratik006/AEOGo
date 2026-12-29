import type { Metadata } from "next";
import { Suspense } from "react";
import { AgencyCheckoutStatus } from "@/components/dashboard/agency-billing";
import { Card, Skeleton } from "@/components/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Confirming your payment" };

/** Dodo redirects here after an agency plan or top-up checkout (the return_url). */
export default function AgencyCheckoutPage({ searchParams }: PageProps<"/dashboard/agency/checkout">) {
  return (
    <div className="mx-auto max-w-lg">
      <Card className="p-8">
        <Suspense fallback={<Skeleton className="h-32" />}>
          <CheckoutResult searchParams={searchParams} />
        </Suspense>
      </Card>
    </div>
  );
}

async function CheckoutResult({ searchParams }: Pick<PageProps<"/dashboard/agency/checkout">, "searchParams">) {
  await requireUser();
  const { status } = await searchParams;
  return <AgencyCheckoutStatus failed={status === "failed" || status === "cancelled"} />;
}
