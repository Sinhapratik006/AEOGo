import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/signup-form";
import { JsonLd } from "@/components/ui";
import { appUrl } from "@/lib/env";
import { authPageJsonLd, authPageMetadata } from "@/lib/page-metadata";
import { hasYearly, isPlanForSale, isPlanId, PLANS } from "@/lib/plans";
import { getCurrentUser } from "@/lib/server/auth";
import { safeNextPath } from "@/lib/url";
import { AuthFormFallback } from "../auth-fallback";

const TITLE = "Create your account";
const DESCRIPTION = "Create a CrawlSite.si account and start optimizing your website for Google and AI search.";

export const metadata = authPageMetadata({ path: "/signup", title: TITLE, description: DESCRIPTION });

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <>
      <JsonLd data={authPageJsonLd(appUrl(), "/signup", "Create your CrawlSite.si account", DESCRIPTION)} />
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">Create your account</h1>
      <Suspense fallback={<p className="mt-1 mb-6 text-sm text-ink-600">Next, you&apos;ll add your website and choose a plan.</p>}>
        <PlanNote searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<AuthFormFallback fields={3} />}>
        <SignupGate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PlanNote({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const { plan, billing } = await searchParams;
  const yearly = billing === "yearly" && isPlanId(plan) && isPlanForSale(plan) && hasYearly(PLANS[plan]);
  return (
    <p className="mt-1 mb-6 text-sm text-ink-600">
      {isPlanId(plan) && isPlanForSale(plan)
        ? `You picked the ${PLANS[plan].name} plan${yearly ? ", billed yearly" : ""}. Next, you'll add your website and check out.`
        : "Next, you'll add your website and choose a plan."}
    </p>
  );
}

async function SignupGate({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const params = await searchParams;
  const plan = isPlanId(params.plan) && isPlanForSale(params.plan) ? params.plan : null;
  const destination =
    safeNextPath(params.next) ??
    (plan ? `/dashboard/websites/new?plan=${plan}${params.billing === "yearly" && hasYearly(PLANS[plan]) ? "&billing=yearly" : ""}` : "/dashboard/websites/new");
  if (await getCurrentUser()) redirect(destination);
  return <SignupForm destination={destination} loginHref={`/login?next=${encodeURIComponent(destination)}`} />;
}
