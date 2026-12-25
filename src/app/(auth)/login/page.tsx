import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { JsonLd } from "@/components/ui";
import { appUrl } from "@/lib/env";
import { authPageJsonLd, authPageMetadata } from "@/lib/page-metadata";
import { getCurrentUser } from "@/lib/server/auth";
import { safeNextPath } from "@/lib/url";
import { AuthFormFallback } from "../auth-fallback";

const TITLE = "Sign in";
const DESCRIPTION = "Sign in to your CrawlSite.si account to see your AEO, SEO and GEO scores, reports and AI-written fixes.";

export const metadata = authPageMetadata({ path: "/login", title: TITLE, description: DESCRIPTION });

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <JsonLd data={authPageJsonLd(appUrl(), "/login", `${TITLE} to CrawlSite.si`, DESCRIPTION)} />
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">Welcome back</h1>
      <p className="mt-1 mb-6 text-sm text-ink-600">Sign in to see your AEO, SEO and GEO reports and fixes.</p>
      <Suspense fallback={<AuthFormFallback />}>
        <LoginGate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginGate({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = (await searchParams) ?? {};
  const next = safeNextPath(params.next);
  const error = typeof params.error === "string" ? params.error : null;
  if (await getCurrentUser()) redirect(next ?? "/dashboard");
  return <LoginForm next={next} error={error} />;
}
