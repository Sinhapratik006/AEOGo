import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, ButtonLink, Card, EmptyState, Notice, PageHeader, ScoreRing, Skeleton, StatusBadge } from "@/components/ui";
import { getDb } from "@/db";
import { audits, websites } from "@/db/schema";
import { isAutomationStatus } from "@/lib/constants";
import { relativeTime } from "@/lib/format";
import { canUseSeoAnalytics, PLANS } from "@/lib/plans";
import { requireUser } from "@/lib/server/auth";
import { getConnection } from "@/lib/server/search-console";

export const metadata: Metadata = { title: "Websites" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Your websites"
        description="Every website runs on its own plan. Audits and fixes update automatically."
        actions={<ButtonLink href="/dashboard/websites/new">Add website</ButtonLink>}
      />
      <Suspense fallback={<WebsiteListSkeleton />}>
        <WebsiteList />
      </Suspense>
    </>
  );
}

function WebsiteListSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-36" />
      ))}
    </div>
  );
}

async function WebsiteList() {
  const user = await requireUser();
  // Relative times ("2 hours ago") read the clock, so this must render at request time.
  await connection();
  const db = getDb();
  const all = await db.select().from(websites).where(eq(websites.userId, user.id)).orderBy(desc(websites.createdAt));
  const sites = all.filter((s) => !s.agencyId);
  const clients = all.length - sites.length;
  const agencyNotice = clients > 0 && (
    <Notice
      tone="gray"
      title={`You manage ${clients} client website${clients === 1 ? "" : "s"}`}
      action={<ButtonLink href="/dashboard/agency" size="sm">Open Agency</ButtonLink>}
    >
      Client websites and their audits are on the Agency page. This page lists websites with their own plan.
    </Notice>
  );

  if (sites.length === 0) {
    if (agencyNotice) return agencyNotice;
    return (
      <EmptyState
        title="Add your first website"
        description="Choose a plan, enter your website address, and our automation will audit it for AI answer engines and write the fixes for you."
        action={<ButtonLink href="/dashboard/websites/new">Add a website</ButtonLink>}
      />
    );
  }

  const open = await db
    .select({ websiteId: audits.websiteId, status: audits.status, progress: audits.progress })
    .from(audits)
    .where(and(inArray(audits.websiteId, sites.map((s) => s.id)), inArray(audits.status, ["queued", "running"])));
  const openBySite = new Map(open.map((a) => [a.websiteId, a]));
  const googleAvailable = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const seoAnalytics = sites.some((s) => canUseSeoAnalytics(s.plan, user.isAdmin));
  const searchConsole = googleAvailable && seoAnalytics ? await getConnection(user.id) : null;

  return (
    <div className="space-y-6">
      {agencyNotice}
      {googleAvailable && seoAnalytics && !searchConsole && (
        <Notice
          title="See your real Google traffic, and let AI fix what's losing clicks"
          action={<ButtonLink href="/dashboard/seo-analytics" size="sm">Connect Search Console</ButtonLink>}
        >
          Connect Google Search Console in SEO analytics to see clicks, rankings and the searches you appear for, with AI-written fixes for each page.
        </Notice>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {sites.map((site) => {
          const running = openBySite.get(site.id);
          return (
            <Link key={site.id} href={`/dashboard/websites/${site.id}`} className="group">
              <Card className="flex h-full items-start gap-5 p-5 transition group-hover:border-aurora-300 group-hover:shadow-md">
                <ScoreRing score={site.latestScore} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-semibold text-ink-900">{site.domain}</h2>
                    <StatusBadge status={site.status} />
                  </div>
                  <p className="mt-1 text-sm text-ink-500">{PLANS[site.plan]?.name ?? site.plan} plan</p>
                  <div className="mt-3 text-sm text-ink-600">
                    {running ? (
                      <Badge tone="indigo">{running.status === "running" ? running.progress ?? "Audit running" : "Audit queued"}</Badge>
                    ) : site.status === "pending_payment" || site.status === "payment_failed" ? (
                      <span className="font-medium text-aurora-600">Complete checkout to start →</span>
                    ) : isAutomationStatus(site.status) ? (
                      <span>
                        {site.lastAuditAt ? `Last audit ${relativeTime(site.lastAuditAt)}` : "First audit pending"}
                        {site.nextAuditAt && ` · next ${relativeTime(site.nextAuditAt)}`}
                      </span>
                    ) : (
                      <span>Automation stopped</span>
                    )}
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
