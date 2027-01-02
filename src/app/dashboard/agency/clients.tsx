import { AddClientForm } from "@/components/dashboard/agency-clients";
import { AgencyOverview, type OverviewClient } from "@/components/dashboard/agency-overview";
import { AutoRefresh } from "@/components/dashboard/auto-refresh";
import { Card } from "@/components/ui";
import type { Agency } from "@/db/schema";
import type { TrendAudit } from "@/lib/aeo/trend";
import { attentionReasons, scheduledAudits, toPoints } from "@/lib/agency-overview";
import { CREDIT_COSTS, maxClientSites } from "@/lib/agency-plans";
import { isAutomationStatus } from "@/lib/constants";
import { formatDate, relativeTime } from "@/lib/format";
import { listClients, type ClientRow } from "@/lib/server/agency-clients";
import { loadTrends } from "@/lib/server/trends";

/** Enough weekly audits to look back 90 days. */
const TREND_AUDITS = 15;

/** The agency's client websites: how each one is doing, and what to do next. */
export async function Clients({ agency }: { agency: Agency }) {
  const clients = await listClients(agency.id);
  const running = isAutomationStatus(agency.status);
  if (clients.length === 0) return running ? <FirstClient /> : null;

  const trends = await loadTrends(clients.map((c) => c.id), TREND_AUDITS);
  const now = new Date();
  const balance = agency.monthlyCredits + agency.topupCredits;
  const needed = running && agency.periodEnd ? scheduledAudits(clients.map((c) => ({ schedule: c.auditSchedule, nextAuditAt: c.nextAuditAt })), now, agency.periodEnd) : 0;
  return (
    <>
      {clients.some((c) => c.openAudit) && <AutoRefresh intervalMs={8000} />}
      <AgencyOverview
        clients={clients.map((c) => toOverview(c, trends.get(c.id) ?? [], running, balance >= CREDIT_COSTS.audit, now))}
        now={now.getTime()}
        running={running}
        limit={maxClientSites(agency)}
        credits={{ balance, needed: needed * CREDIT_COSTS.audit, until: agency.periodEnd ? formatDate(agency.periodEnd) : null }}
      />
    </>
  );
}

function FirstClient() {
  const steps = [
    ["Add a client", "Enter their website address. The first audit starts right away and usually takes 5 to 15 minutes."],
    ["Follow their progress", "See how often AI assistants cite them, and how their AEO, SEO and GEO scores move."],
    ["Share the results", "Send each client a private report link. They don't need an account."],
  ];
  return (
    <Card className="space-y-6 p-5">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">Add your first client</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {steps.map(([title, text], i) => (
            <li key={title} className="text-sm">
              <p className="font-medium text-ink-800">
                {i + 1}. {title}
              </p>
              <p className="mt-1 text-ink-600">{text}</p>
            </li>
          ))}
        </ol>
      </div>
      <AddClientForm />
    </Card>
  );
}

function toOverview(client: ClientRow, audits: TrendAudit[], running: boolean, hasCredit: boolean, now: Date): OverviewClient {
  const answers = audits.findLast((a) => a.visibility !== null);
  const due = running && client.auditSchedule !== "off" && !client.openAudit && (!client.nextAuditAt || client.nextAuditAt <= now);
  const last = client.lastAuditAt ? `Last ${relativeTime(client.lastAuditAt)}` : "No audit yet";
  let auditTimes = last;
  if (due) auditTimes += ` · next ${hasCredit ? "starts soon" : "waits for a credit"}`;
  else if (running && client.auditSchedule !== "off" && !client.openAudit) auditTimes += ` · next ${relativeTime(client.nextAuditAt)}`;
  return {
    id: client.id,
    name: client.clientName ?? client.domain,
    domain: client.domain,
    scores: {
      visibility: toPoints(audits, "visibility"),
      aeo: toPoints(audits, "aeo"),
      seo: toPoints(audits, "seo"),
      geo: toPoints(audits, "geo"),
    },
    cited: answers?.cited ?? 0,
    answers: answers?.answers ?? 0,
    schedule: client.auditSchedule,
    auditTimes,
    lastAuditAt: client.lastAuditAt?.getTime() ?? null,
    issuesHigh: client.issuesHigh,
    auditing: client.openAudit && (client.openAudit.status === "running" ? (client.openAudit.progress ?? "Audit running") : "Audit queued"),
    attention: attentionReasons({ audits, lastFailed: client.lastFailed && !client.openAudit, waitingForCredit: due && !hasCredit }),
  };
}
