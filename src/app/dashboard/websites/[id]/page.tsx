import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { ClientName, ClientScheduleSelect } from "@/components/dashboard/agency-clients";
import { ActionMenu } from "@/components/dashboard/action-menu";
import { ClientSwitcher } from "@/components/dashboard/agency-overview";
import { AutoRefresh, PendingPaymentSync } from "@/components/dashboard/auto-refresh";
import {
  CancelPlanButton,
  ExportLink,
  RemoveWebsiteButton,
  RunAuditButton,
} from "@/components/dashboard/website-actions";
import { ButtonLink, Card, cn, Notice, Skeleton, StatusBadge } from "@/components/ui";
import { getDb } from "@/db";
import { audits, websites, type Audit, type Website } from "@/db/schema";
import { CREDIT_COSTS } from "@/lib/agency-plans";
import { CHECKOUT_ALLOWED_STATUSES, isAutomationStatus, isUuid } from "@/lib/constants";
import { formatDateTime, relativeTime } from "@/lib/format";
import { auditIntervalLabel, PLANS } from "@/lib/plans";
import { sharedSeatOwner } from "@/lib/billing";
import { peekRateLimit } from "@/lib/rate-limit";
import { clientNames } from "@/lib/server/agency-clients";
import { requireUser } from "@/lib/server/auth";
import { ChecksTab, FixesTab, HistoryTab, PagesTab, ScoreCards, StatusBanner, VisibilityTab } from "./sections";
import { GithubLink } from "./github-link";
import { GrowthTab } from "./growth-tab";
import { KeywordsTab } from "./keywords-tab";
import { ProgressTab } from "./progress-tab";
import { TimelineTab } from "./timeline-tab";
import { TrackingTab } from "./tracking-tab";
import { VisionTab } from "./vision-tab";
import { AuditProgress } from "@/components/dashboard/audit-progress";

export const metadata: Metadata = { title: "Website" };

/** The report's sections. Every one keeps its own address (?tab=id). */
const TAB_GROUPS = [
  {
    label: "Plan",
    tabs: [
      { id: "growth", label: "Growth plan" },
      { id: "keywords", label: "Keywords" },
      { id: "fixes", label: "All fixes" },
    ],
  },
  {
    label: "AI visibility",
    tabs: [
      { id: "visibility", label: "Real visibility" },
      { id: "vision", label: "How AI sees you" },
      { id: "tracking", label: "Questions & competitors" },
    ],
  },
  {
    label: "Site checks",
    tabs: [
      { id: "aeo", label: "AEO" },
      { id: "seo", label: "SEO" },
      { id: "geo", label: "GEO" },
      { id: "pages", label: "Pages" },
    ],
  },
  {
    label: "Activity",
    tabs: [
      { id: "progress", label: "Progress" },
      { id: "timeline", label: "Commits & fixes" },
      { id: "history", label: "History" },
    ],
  },
] as const;
type TabId = (typeof TAB_GROUPS)[number]["tabs"][number]["id"];
const TAB_IDS: readonly string[] = TAB_GROUPS.flatMap((g) => g.tabs.map((t) => t.id));

export default function WebsitePage({ params, searchParams }: PageProps<"/dashboard/websites/[id]">) {
  return (
    <Suspense fallback={<WebsiteSkeleton />}>
      <WebsiteView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function WebsiteSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </div>
  );
}

function HeaderActions({
  site,
  openAudit,
  latestCompleted,
  sharedFrom,
  nextManualAudit,
}: {
  site: Website;
  openAudit?: Audit;
  latestCompleted?: Audit;
  /** When the plan's on-demand audits are used up: when the next one is allowed ("in 6 days"). */
  nextManualAudit?: string;
  /** Domain of the website whose subscription this one shares, if any. */
  sharedFrom?: string;
}) {
  const exportLink = latestCompleted && <ExportLink auditId={latestCompleted.id} />;
  // Phones don't have room for every button in one row, so the export moves into the menu there.
  const exportButton = exportLink && <span className="max-sm:hidden">{exportLink}</span>;
  const exportMenuItem = exportLink && <span className="sm:hidden">{exportLink}</span>;
  if (site.agencyId) {
    return (
      <>
        {exportButton}
        {isAutomationStatus(site.status) && <RunAuditButton websiteId={site.id} disabled={Boolean(openAudit)} cost={CREDIT_COSTS.audit} />}
        <ActionMenu label="More actions">
          {exportMenuItem}
          <RemoveWebsiteButton websiteId={site.id} isClient />
        </ActionMenu>
      </>
    );
  }
  if (isAutomationStatus(site.status)) {
    return (
      <>
        {exportButton}
        <RunAuditButton websiteId={site.id} disabled={Boolean(openAudit)} nextAvailable={openAudit ? undefined : nextManualAudit} />
        <ActionMenu label="More actions">
          {exportMenuItem}
          {!site.cancelAtPeriodEnd && site.plan !== "free" && <CancelPlanButton websiteId={site.id} sharedFrom={sharedFrom} />}
          <RemoveWebsiteButton websiteId={site.id} />
        </ActionMenu>
      </>
    );
  }
  // StatusBanner has the checkout and billing buttons for every other status.
  if (CHECKOUT_ALLOWED_STATUSES.includes(site.status)) {
    return (
      <ActionMenu label="More actions">
        <RemoveWebsiteButton websiteId={site.id} />
      </ActionMenu>
    );
  }
  return null;
}

function Fact({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-medium text-ink-900">{children}</span>
        {sub && <span className="text-ink-500">{sub}</span>}
      </dd>
    </div>
  );
}

/** Two rows: the groups, then the sections of the open one. */
function ReportNav({ websiteId, tab }: { websiteId: string; tab: TabId }) {
  const group = TAB_GROUPS.find((g) => g.tabs.some((t) => t.id === tab)) ?? TAB_GROUPS[0];
  const href = (id: TabId) => `/dashboard/websites/${websiteId}?tab=${id}`;
  return (
    <nav aria-label="Report sections">
      <div className="flex gap-5 overflow-x-auto border-b border-ink-200 sm:gap-6">
        {TAB_GROUPS.map((g) => (
          <Link
            key={g.label}
            href={href(g.tabs[0].id)}
            scroll={false}
            aria-current={g === group ? "true" : undefined}
            className={cn(
              "border-b-2 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aurora-600",
              g === group ? "border-aurora-600 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-800",
            )}
          >
            {g.label}
          </Link>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {group.tabs.map((t) => (
          <Link
            key={t.id}
            href={href(t.id)}
            scroll={false}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-aurora-600",
              tab === t.id ? "bg-ink-200 text-ink-900" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

async function WebsiteView({ params, searchParams }: Pick<PageProps<"/dashboard/websites/[id]">, "params" | "searchParams">) {
  const user = await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // Relative times ("in 6 days") read the clock, so this must render at request time.
  await connection();
  if (!isUuid(id)) notFound();

  const db = getDb();
  const [site] = await db
    .select()
    .from(websites)
    .where(and(eq(websites.id, id), eq(websites.userId, user.id)))
    .limit(1);
  if (!site) notFound();

  const plan = PLANS[site.plan];
  const [auditList, sharedOwner, manualAllowance, clients] = await Promise.all([
    db.select().from(audits).where(eq(audits.websiteId, site.id)).orderBy(desc(audits.queuedAt)).limit(30),
    sharedSeatOwner(site),
    // Same key and window as the "Run audit now" route, read without counting a click.
    peekRateLimit(`manual-audit:${site.id}`, plan.manualAuditsPerDay, plan.manualAuditWindowHours * 3600),
    site.agencyId ? clientNames(site.agencyId) : [],
  ]);
  const openAudit = auditList.find((a) => a.status === "queued" || a.status === "running");
  const completed = auditList.filter((a) => a.status === "completed");
  const latestCompleted = completed[0];
  const previousCompleted = completed[1];
  const latestFinished = auditList.find((a) => a.status === "completed" || a.status === "failed");
  const lastFailed = latestFinished?.status === "failed" ? latestFinished : undefined;

  // Search Console data moved to its own section.
  if (query.tab === "search-questions") redirect(`/dashboard/seo-analytics?site=${site.id}`);
  // "issues" was the AEO tab's old name; keep old links (e.g. in emails) working.
  const requestedTab = query.tab === "issues" ? "aeo" : query.tab;
  const tab: TabId = TAB_IDS.includes(String(requestedTab)) ? (requestedTab as TabId) : "growth";

  return (
    <div className="space-y-6">
      {openAudit && <AutoRefresh intervalMs={4000} />}
      {(site.status === "pending_payment" || site.status === "payment_failed") && site.checkoutSessionId && (
        <PendingPaymentSync websiteId={site.id} status={site.status} />
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <Link href={site.agencyId ? "/dashboard/agency" : "/dashboard"} className="text-sm text-ink-500 hover:text-ink-700">
              {site.agencyId ? "← All clients" : "← All websites"}
            </Link>
            {clients.length > 0 && <ClientSwitcher current={site.id} clients={clients} />}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] text-ink-900">{site.domain}</h1>
            <StatusBadge status={site.status} />
          </div>
          {site.agencyId && <ClientName websiteId={site.id} name={site.clientName} />}
          <p className="mt-1 text-sm text-ink-500">
            <a href={site.url} target="_blank" rel="noopener noreferrer nofollow" className="[overflow-wrap:anywhere] hover:text-ink-700">
              {site.url}
            </a>{" "}
            · {site.agencyId ? "Agency client" : `${plan.name} plan`}
            {sharedOwner && (
              <>
                {" "}(included with{" "}
                <Link href={`/dashboard/websites/${sharedOwner.id}`} className="hover:text-ink-700">
                  {sharedOwner.domain}
                </Link>
                )
              </>
            )}{" "}
            · {!site.agencyId && `Audited ${auditIntervalLabel(plan.auditIntervalHours).toLowerCase()}, `}up to {plan.maxPages.toLocaleString("en-US")} pages{site.agencyId && " per audit"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-start gap-2">
          <ButtonLink href={`/dashboard/seo-analytics?site=${site.id}`} variant="secondary" size="sm">
            SEO analytics
          </ButtonLink>
          <HeaderActions
            site={site}
            openAudit={openAudit}
            latestCompleted={latestCompleted}
            sharedFrom={sharedOwner?.domain}
            nextManualAudit={manualAllowance.resetsAt ? relativeTime(manualAllowance.resetsAt) : undefined}
          />
        </div>
      </div>

      <StatusBanner
        site={site}
        checkoutCancelled={typeof query.checkout === "string" && query.checkout.startsWith("cancelled")}
      />
      {openAudit && (
        <AuditProgress
          auditId={openAudit.id}
          initialStatus={openAudit.status}
          initialProgress={openAudit.progress}
          initialPagesCrawled={openAudit.pagesCrawled}
        />
      )}
      {lastFailed && !openAudit && (
        <Notice tone="red" title={`The audit on ${formatDateTime(lastFailed.finishedAt ?? lastFailed.queuedAt)} failed`}>
          {lastFailed.error ?? "Unknown error."} {" "}
          {site.agencyId && "Its credit is returned within a few minutes. "}
          {site.agencyId && site.auditSchedule === "off"
            ? "You can run another audit now."
            : "We'll retry automatically, or you can run an audit now."}
        </Notice>
      )}

      {latestCompleted ? (
        <>
          <Suspense fallback={<div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>}>
            <ScoreCards audit={latestCompleted} previous={previousCompleted} websiteId={site.id} />
          </Suspense>
          <Card>
            <dl className="grid divide-y divide-ink-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <Fact label="Last audit" sub={`${latestCompleted.pagesCrawled.toLocaleString("en-US")} ${latestCompleted.pagesCrawled === 1 ? "page" : "pages"} crawled`}>
                {relativeTime(latestCompleted.finishedAt)}
              </Fact>
              <Fact
                label="Next automatic audit"
                sub={
                  site.agencyId ? (
                    <ClientScheduleSelect websiteId={site.id} domain={site.domain} schedule={site.auditSchedule} />
                  ) : site.nextAuditAt ? (
                    formatDateTime(site.nextAuditAt)
                  ) : undefined
                }
              >
                {!isAutomationStatus(site.status)
                  ? "Paused"
                  : openAudit
                    ? "Running now"
                    : site.agencyId && site.auditSchedule === "off"
                      ? "None"
                      : site.nextAuditAt
                        ? relativeTime(site.nextAuditAt)
                        : "Scheduled"}
              </Fact>
            </dl>
          </Card>

          <ReportNav websiteId={site.id} tab={tab} />

          <Suspense key={tab} fallback={<Skeleton className="h-96" />}>
            {(tab === "aeo" || tab === "seo" || tab === "geo") && (
              <ChecksTab kind={tab} audit={latestCompleted} websiteId={site.id} />
            )}
            {tab === "growth" && <GrowthTab site={site} audit={latestCompleted} />}
            {tab === "keywords" && <KeywordsTab site={site} audit={latestCompleted} />}
            {tab === "vision" && <VisionTab site={site} audit={latestCompleted} />}
            {tab === "visibility" && <VisibilityTab audit={latestCompleted} previous={previousCompleted} canCompare={plan.maxCompetitors > 0} />}
            {tab === "progress" && <ProgressTab site={site} audit={latestCompleted} previous={previousCompleted} />}
            {tab === "timeline" && <TimelineTab site={site} isAdmin={user.isAdmin} />}
            {tab === "tracking" && <TrackingTab site={site} audit={latestCompleted} />}
            {tab === "fixes" && (
              <div className="space-y-6">
                <GithubLink site={site} isAdmin={user.isAdmin} about="fixes" />
                <FixesTab websiteId={site.id} hasCompletedAudit />
              </div>
            )}
            {tab === "pages" && <PagesTab auditId={latestCompleted.id} />}
            {tab === "history" && <HistoryTab audits={auditList} />}
          </Suspense>
        </>
      ) : (
        !openAudit &&
        isAutomationStatus(site.status) &&
        !lastFailed && (
          <Card className="p-8 text-center text-sm text-ink-600">
            {!site.agencyId
              ? "Your first audit will start in a moment."
              : site.auditSchedule === "off"
                ? "No audit has run yet. Click Run audit now to start one."
                : "The first audit starts as soon as your agency has a credit for it."}{" "}
            This page updates automatically.
            <AutoRefresh intervalMs={5000} />
          </Card>
        )
      )}

      {!latestCompleted && auditList.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink-900">Audit history</h2>
          <HistoryTab audits={auditList} />
        </section>
      )}
    </div>
  );
}
