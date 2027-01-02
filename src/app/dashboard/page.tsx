import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Icon } from "@/components/dashboard/icons";
import { ButtonLink, Card, cn, EmptyState, Notice, PageHeader, ScoreRing, Skeleton, StatusBadge } from "@/components/ui";
import { getDb } from "@/db";
import { audits, websites, type Website } from "@/db/schema";
import { isAutomationStatus } from "@/lib/constants";
import { relativeTime } from "@/lib/format";
import { canUseSeoAnalytics, PLANS } from "@/lib/plans";
import { requireUser } from "@/lib/server/auth";
import { getConnection } from "@/lib/server/search-console";

export const metadata: Metadata = { title: "Websites" };

/** A table row from lg on. Every row is its own grid, so only the name may flex. */
const ROW = "lg:grid lg:grid-cols-[4rem_minmax(0,1fr)_9.5rem_9.5rem_8rem_1.25rem] lg:items-center lg:gap-4";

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
    <div className="space-y-2">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20" />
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
      <Card>
        <div aria-hidden="true" className={cn(ROW, "hidden border-b border-ink-200 px-5 py-2.5 text-xs font-medium text-ink-500")}>
          <span>AEO score</span>
          <span>Website</span>
          <span>Status</span>
          <span>Last audit</span>
          <span>Next audit</span>
          <span />
        </div>
        <ul className="divide-y divide-ink-100">
          {sites.map((site) => (
            <WebsiteRow key={site.id} site={site} running={openBySite.get(site.id)} />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function WebsiteRow({ site, running }: { site: Website; running?: { status: string; progress: string | null } }) {
  const unpaid = site.status === "pending_payment" || site.status === "payment_failed";
  return (
    <li>
      <Link
        href={`/dashboard/websites/${site.id}`}
        className={cn(
          ROW,
          "group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-ink-50",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aurora-600",
        )}
      >
        <ScoreRing score={site.latestScore} size={48} />
        {/* On small screens everything but the score is one column; from lg on, each part is a table cell. */}
        <div className="min-w-0 flex-1 space-y-1 lg:contents lg:space-y-0">
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-ink-900">{site.domain}</h2>
            <p className="text-sm text-ink-500">{PLANS[site.plan]?.name ?? site.plan} plan</p>
          </div>
          <StatusBadge status={site.status} />
          {running ? (
            <p className="text-sm text-aurora-700 lg:col-span-2">
              {running.status === "running" ? running.progress ?? "Audit running" : "Audit queued"}
            </p>
          ) : unpaid ? (
            <p className="text-sm font-medium text-aurora-600 lg:col-span-2">Complete checkout to start</p>
          ) : isAutomationStatus(site.status) ? (
            <>
              <p className="text-sm text-ink-600">
                {site.lastAuditAt ? (
                  <>
                    <span className="lg:sr-only">Last audit </span>
                    {relativeTime(site.lastAuditAt)}
                  </>
                ) : (
                  "First audit pending"
                )}
              </p>
              <p className="text-sm text-ink-600">
                <span className="lg:sr-only">Next audit </span>
                {site.nextAuditAt ? relativeTime(site.nextAuditAt) : "-"}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-500 lg:col-span-2">Automation stopped</p>
          )}
        </div>
        <Icon name="chevron" className="mt-3.5 text-ink-500 transition-colors group-hover:text-ink-900 lg:mt-0" />
      </Link>
    </li>
  );
}
