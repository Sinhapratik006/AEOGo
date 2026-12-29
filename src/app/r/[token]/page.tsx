import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { GooglePositions, ScoreTrends } from "@/components/dashboard/ranking";
import { Card } from "@/components/ui";
import type { Audit } from "@/db/schema";
import { countChanges, type IssueChange, type ProgressReport } from "@/lib/aeo/progress";
import { REPORT_PATH } from "@/lib/constants";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { findReportHere, getBranding, loadReportData, recordReportView, type Branding } from "@/lib/server/reports";
import { getSessionUser } from "@/lib/server/session";

type Props = PageProps<"/r/[token]">;

/** Only the agency's name and logo, never ours: these replace everything the root layout sets. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const report = await findReportHere(token);
  const branding = report && (await getBranding(report.agency));
  const title = report ? `${report.site.clientName ?? report.site.domain}: search and AI visibility report` : "Report not available";
  const description = branding ? `Prepared by ${branding.name}.` : "This report link doesn't work.";
  const logo = branding?.logoVersion ? `${REPORT_PATH}${token}/logo?v=${branding.logoVersion}` : null;
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    applicationName: null,
    authors: null,
    manifest: null,
    // An empty image: browsers would otherwise look for /favicon.ico.
    icons: { icon: logo ?? "data:," },
    openGraph: { type: "website", title, description, siteName: branding?.name },
    twitter: { card: "summary", title, description },
  };
}

export default function ReportPage({ params }: Props) {
  return (
    <div className="report flex min-h-screen flex-1 flex-col">
      <Suspense>
        <Report params={params} />
      </Suspense>
    </div>
  );
}

async function Report({ params }: Pick<Props, "params">) {
  await connection();
  const { token } = await params;
  const report = await findReportHere(token);
  if (!report) {
    return (
      <main className="m-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">This report isn&apos;t available</h1>
        <p className="mt-3 text-ink-600">The link may have been turned off. Ask whoever sent it to you for a new one.</p>
      </main>
    );
  }
  const { site, agency, linkId } = report;
  const [branding, data, viewer] = await Promise.all([getBranding(agency), loadReportData(site.id), getSessionUser()]);
  if (viewer?.id !== agency.ownerUserId) {
    await recordReportView(linkId).catch((err) => console.error("[report] couldn't record a view", err));
  }
  const { latest, history, moves, progress } = data;
  const accent = branding.accentColor ? ({ "--color-aurora-600": branding.accentColor } as CSSProperties) : undefined;

  return (
    <div style={accent} className="flex flex-1 flex-col">
      <header className="border-b border-ink-200 bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          {branding.logoVersion ? (
            // eslint-disable-next-line @next/next/no-img-element -- a private image of unknown size
            <img src={`${REPORT_PATH}${token}/logo?v=${branding.logoVersion}`} alt={branding.name} className="h-10 max-w-60 object-contain object-left" />
          ) : (
            <span className="truncate text-lg font-semibold">{branding.name}</span>
          )}
          {latest && <span className="shrink-0 text-sm text-ink-500">Updated {formatDate(latest.finishedAt)}</span>}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-10 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{site.clientName ?? site.domain}</h1>
          <p className="mt-2 text-ink-600">
            Search and AI visibility report for{" "}
            <a href={site.url} target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
              {site.domain}
            </a>
          </p>
        </div>
        {latest ? (
          <>
            <Section title="Progress">
              <ScoreTrends history={history} />
            </Section>
            <AiAnswers audit={latest} progress={progress} />
            {moves.length > 0 && (
              <Section title="Google positions">
                <GooglePositions moves={moves} />
              </Section>
            )}
            <Health audit={latest} progress={progress} />
          </>
        ) : (
          <Card className="p-8 text-center text-ink-600">The first audit hasn&apos;t finished yet. Results will appear here.</Card>
        )}
      </main>

      <ReportFooter branding={branding} />
    </div>
  );
}

function ReportFooter({ branding }: { branding: Branding }) {
  return (
    <footer className="border-t border-ink-200 px-4 py-6 text-center text-sm text-ink-500">
      Prepared by {branding.name}
      {!branding.whiteLabel && (
        <>
          {" "}with{" "}
          <a href={appUrl()} className="font-medium text-aurora-600 hover:underline">
            CrawlSite.si
          </a>
        </>
      )}
    </footer>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Customer questions put to AI assistants, and how often their answers cited the website. */
function AiAnswers({ audit, progress }: { audit: Audit; progress: ProgressReport | null }) {
  const questions = audit.visibility?.status === "completed" ? audit.visibility.questions.filter((q) => !q.error) : [];
  if (questions.length === 0) return null;
  const won = new Set(progress?.questionsWon.map((q) => q.question));
  const lost = new Set(progress?.questionsLost.map((q) => q.question));
  return (
    <Section title="AI answers">
      <p className="text-sm text-ink-600">We asked AI assistants questions that customers ask, and counted the answers that cite the website.</p>
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Question</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Answers citing the website</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {questions.map((q) => (
              <tr key={q.question}>
                <th scope="row" className="px-4 py-3 font-normal text-ink-800">{q.question}</th>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                  {won.has(q.question) && <span className="mr-2 text-xs font-medium text-emerald-600">New</span>}
                  {lost.has(q.question) && <span className="mr-2 text-xs font-medium text-rose-600">Lost</span>}
                  <span className="font-semibold">{q.citedRuns ?? (q.cited ? 1 : 0)}</span> of {q.runs ?? 1}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}

function Changes({ title, changes, empty }: { title: string; changes: IssueChange[]; empty: string }) {
  return (
    <Card className="p-5">
      <h3 className="font-semibold">
        {title} ({countChanges(changes)})
      </h3>
      {changes.length === 0 ? (
        <p className="mt-2 text-sm text-ink-600">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {changes.map((c) => (
            <li key={c.code} className="flex items-baseline justify-between gap-4">
              <span>{c.title}</span>
              <span className="shrink-0 text-ink-500">
                {c.urls.length ? `${c.urls.length} page${c.urls.length === 1 ? "" : "s"}` : "Whole website"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Health({ audit, progress }: { audit: Audit; progress: ProgressReport | null }) {
  return (
    <Section title="Website health">
      <p className="text-sm text-ink-600">
        {audit.pagesCrawled} page{audit.pagesCrawled === 1 ? "" : "s"} checked. Still open: {audit.issuesHigh} high, {audit.issuesMedium} medium
        and {audit.issuesLow} low priority issues.
      </p>
      {progress?.fixed && progress.regressed && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Changes title={`Fixed since ${formatDate(progress.since)}`} changes={progress.fixed} empty="No issues were fixed between the last two audits." />
          <Changes title="New issues" changes={progress.regressed} empty="No new issues on the pages already known." />
        </div>
      )}
    </Section>
  );
}
