import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExportFixesBar, FixCollectorProvider } from "@/components/dashboard/fix-collector";
import { SearchQuestions, type SearchConsoleState } from "@/components/dashboard/search-questions";
import {
  ClicksChart,
  ConnectHero,
  ConnectionBar,
  OverviewTiles,
  PageFixes,
  TopTable,
} from "@/components/dashboard/seo-analytics";
import { Badge, ButtonLink, Card, cn, EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { getDb } from "@/db";
import { audits, pages, websites } from "@/db/schema";
import { aiEnabled } from "@/lib/aeo/ai-provider";
import { pickProperty } from "@/lib/aeo/search-questions";
import { CREDIT_COSTS } from "@/lib/agency-plans";
import { canUseSeoAnalytics } from "@/lib/plans";
import { requireUser } from "@/lib/server/auth";
import {
  fetchLongQueries,
  fetchPerformance,
  getConnection,
  listProperties,
  QUERY_DAYS,
  SearchConsoleError,
  type Performance,
  type QueryDays,
} from "@/lib/server/search-console";

export const metadata: Metadata = { title: "SEO analytics" };

export default function SeoAnalyticsPage({ searchParams }: PageProps<"/dashboard/seo-analytics">) {
  return (
    <>
      <PageHeader
        title="SEO analytics"
        description="Your real Google Search data, the pages losing clicks, and AI fixes to win them back."
      />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <SeoAnalytics searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function SeoAnalytics({ searchParams }: Pick<PageProps<"/dashboard/seo-analytics">, "searchParams">) {
  const user = await requireUser();
  const params = await searchParams;
  const db = getDb();
  const sites = await db.select().from(websites).where(eq(websites.userId, user.id)).orderBy(desc(websites.createdAt));
  if (sites.length === 0) {
    return (
      <EmptyState
        title="Add a website first"
        description="SEO analytics reads Google Search Console data for the websites you add."
        action={<ButtonLink href="/dashboard/websites/new">Add a website</ButtonLink>}
      />
    );
  }

  // Open on a website whose plan includes SEO analytics, unless one was picked.
  const site =
    sites.find((s) => s.id === one(params.site)) ?? sites.find((s) => canUseSeoAnalytics(s.plan, user.isAdmin)) ?? sites[0];
  const days: QueryDays = QUERY_DAYS.find((d) => String(d) === one(params.gsc_days)) ?? 28;
  const picker = <SitePicker sites={sites} current={site.id} days={days} />;
  if (!canUseSeoAnalytics(site.plan, user.isAdmin)) {
    return (
      <div className="space-y-6">
        {picker}
        <LockedCard websiteId={site.id} domain={site.domain} />
      </div>
    );
  }
  const oauthError = one(params.gsc_error)?.slice(0, 300);
  const base = `/dashboard/seo-analytics?site=${site.id}`;
  const available = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

  const [connection, [latest]] = await Promise.all([
    available ? getConnection(user.id) : null,
    db
      .select({ id: audits.id, seoScore: audits.seoScore })
      .from(audits)
      .where(and(eq(audits.websiteId, site.id), eq(audits.status, "completed")))
      .orderBy(desc(audits.queuedAt))
      .limit(1),
  ]);
  const crawled = latest
    ? await db.select({ url: pages.url, title: pages.title, description: pages.description }).from(pages).where(eq(pages.auditId, latest.id))
    : [];

  const gsc: SearchConsoleState = {
    available,
    connected: Boolean(connection),
    googleEmail: connection?.googleEmail ?? null,
    properties: [],
    property: null,
    days,
    range: null,
    rows: [],
    error: null,
  };
  let perf: Performance | null = null;
  if (connection) {
    try {
      gsc.properties = await listProperties(user.id);
      const saved = site.searchConsoleProperty && gsc.properties.includes(site.searchConsoleProperty) ? site.searchConsoleProperty : null;
      gsc.property = saved ?? pickProperty(gsc.properties, site.url, site.domain);
      if (gsc.property && gsc.property !== site.searchConsoleProperty) {
        // Remember the matched property so the AI fixes know where to read from.
        await db.update(websites).set({ searchConsoleProperty: gsc.property, updatedAt: new Date() }).where(eq(websites.id, site.id));
      }
      if (gsc.property) {
        const [performance, long] = await Promise.all([
          fetchPerformance(user.id, gsc.property, days),
          fetchLongQueries(user.id, gsc.property, days),
        ]);
        perf = performance;
        gsc.rows = long.rows;
        gsc.range = { startDate: long.startDate, endDate: long.endDate };
      }
    } catch (err) {
      if (!(err instanceof SearchConsoleError)) throw err;
      gsc.error = err.message;
      if (err.reconnect) gsc.connected = false;
    }
  }
  const canAskAi = aiEnabled();

  return (
    <FixCollectorProvider key={site.id}>
      <div className="space-y-6">
        {picker}

        {oauthError && (
          <Notice tone="red" title="Search Console wasn't connected">
            {oauthError}
          </Notice>
        )}

        {!gsc.connected ? (
          <ConnectHero returnPath={base} available={available} />
        ) : (
          <>
            <ConnectionBar
              websiteId={site.id}
              returnPath={base}
              googleEmail={gsc.googleEmail ?? "Google account"}
              properties={gsc.properties}
              property={gsc.property}
              days={days}
            />
            {gsc.error && <Notice tone="amber" title="Couldn't read Search Console">{gsc.error}</Notice>}
            {!gsc.error && !gsc.property && (
              <Notice tone="amber" title={`Choose the Search Console property for ${site.domain}`}>
                {gsc.properties.length
                  ? "We couldn't match this website automatically. Pick its property in the menu above."
                  : "This Google account can't see any Search Console property. Connect the account that owns the website's property, or ask the owner to add you under Settings > Users and permissions."}
              </Notice>
            )}
            {perf && (
              <>
                <OverviewTiles totals={perf.totals} previous={perf.previous} />
                <ClicksChart daily={perf.daily} />
                {canAskAi && <ExportFixesBar domain={site.domain} />}
                {canAskAi && site.agencyId && (
                  <p className="text-sm text-ink-600">Each AI page fix costs {CREDIT_COSTS.page_fix} credit.</p>
                )}
                <PageFixes websiteId={site.id} pages={perf.pages} crawledUrls={crawled.map((c) => c.url)} canAskAi={canAskAi} />
                <div className="grid gap-6 lg:grid-cols-2">
                  <TopTable title="Top searches" label="Search" rows={perf.queries.map((q) => ({ ...q, key: q.query }))} />
                  <TopTable title="Top pages" label="Page" rows={perf.pages.map((p) => ({ ...p, key: p.page, href: p.page }))} />
                </div>
              </>
            )}
          </>
        )}

        {canAskAi && !perf && <ExportFixesBar domain={site.domain} />}
        <SearchQuestions
          basePath={base}
          answerUrl={`/api/websites/${site.id}/search-questions/answer`}
          savePropertyUrl={`/api/websites/${site.id}/search-questions`}
          gsc={gsc}
          pages={crawled}
          canAskAi={canAskAi}
          hideConnection
        />

        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-semibold text-ink-900">Technical SEO from your audits</h2>
            <p className="mt-1 text-sm text-ink-600">
              {latest?.seoScore != null
                ? `${site.domain} scores ${latest.seoScore}/100 on technical SEO. The audit lists every issue, and AI has written the title, description and schema fixes.`
                : "Your first audit lists every technical SEO issue, with AI-written fixes."}
            </p>
          </div>
          <div className="flex gap-2">
            <ButtonLink href={`/dashboard/websites/${site.id}?tab=seo`} variant="secondary" size="sm">
              SEO issues
            </ButtonLink>
            <ButtonLink href={`/dashboard/websites/${site.id}?tab=fixes`} size="sm">
              AI fixes
            </ButtonLink>
          </div>
        </Card>
      </div>
    </FixCollectorProvider>
  );
}

function SitePicker({ sites, current, days }: { sites: Array<{ id: string; domain: string }>; current: string; days: number }) {
  if (sites.length < 2) return null;
  return (
    <nav aria-label="Website" className="flex flex-wrap gap-2">
      {sites.map((s) => (
        <Link
          key={s.id}
          href={`/dashboard/seo-analytics?site=${s.id}&gsc_days=${days}`}
          aria-current={s.id === current ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset",
            s.id === current ? "bg-aurora-50 text-aurora-700 ring-aurora-200" : "text-ink-600 ring-ink-200 hover:bg-ink-100",
          )}
        >
          {s.domain}
        </Link>
      ))}
    </nav>
  );
}

/** Shown for Free websites: what SEO analytics does, and the way to upgrade. */
function LockedCard({ websiteId, domain }: { websiteId: string; domain: string }) {
  const features = [
    ["Your real Google numbers", "Clicks, impressions, click-through rate and average position, with a daily trend and the change from last period."],
    ["AI fixes for every page", "AI reads each page and the searches Google shows it for, then rewrites its title and description and says what to add."],
    ["Pages losing clicks, first", "Pages ranking on page 1 that rarely get clicked, and pages just off page 1, are flagged so you fix the biggest wins first."],
    ["Long questions you already rank for", "The conversational searches people type into Google, with AI-written answers to add to the page."],
    ["One CSV of every fix", "Download every AI fix for your developer or client in a single file."],
  ];
  return (
    <Card className="p-8">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold text-ink-900">SEO analytics is a paid-plan feature</h2>
        <Badge tone="indigo">Starter, Growth & Pro</Badge>
      </div>
      <p className="mt-2 max-w-2xl text-sm text-ink-600">
        {domain} is on the Free plan. Upgrade it to connect Google Search Console and let AI fix your SEO from your real search data.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {features.map(([title, text]) => (
          <li key={title} className="rounded-lg border border-ink-200 p-4">
            <p className="text-sm font-semibold text-ink-900">{title}</p>
            <p className="mt-1 text-sm text-ink-600">{text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href={`/dashboard/websites/${websiteId}#upgrade`}>Upgrade {domain}</ButtonLink>
        <ButtonLink href="/pricing" variant="secondary">
          Compare plans
        </ButtonLink>
      </div>
    </Card>
  );
}
