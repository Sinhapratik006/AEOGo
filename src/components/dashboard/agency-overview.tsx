"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CREDIT_COSTS } from "@/lib/agency-plans";
import { changeIn, PERIODS, type Period, type Point } from "@/lib/agency-overview";
import type { TrendMetric } from "@/lib/aeo/trend";
import { api } from "@/lib/client/api";
import type { AuditSchedule } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Badge, buttonClasses, Card, cn, ScoreChange } from "../ui";
import { ActionMenu } from "./action-menu";
import { AddClientForm, ClientScheduleSelect } from "./agency-clients";
import { copyToClipboard } from "./draft-actions";
import { Sparkline } from "./trend-chart";
import { ActionButton, RemoveWebsiteButton, RunAuditButton } from "./website-actions";

export interface OverviewClient {
  id: string;
  name: string;
  domain: string;
  scores: Record<TrendMetric, Point[]>;
  cited: number;
  answers: number;
  schedule: AuditSchedule;
  /** When it was and will be audited, in words. */
  auditTimes: string;
  lastAuditAt: number | null;
  issuesHigh: number | null;
  /** What the running or waiting audit is doing. */
  auditing: string | null;
  attention: string[];
}

const FILTERS = { all: "All", attention: "Needs attention", up: "Improving", down: "Declining" } as const;
type Filter = keyof typeof FILTERS;
const SORTS = {
  name: "Name",
  lowest: "Lowest AI visibility",
  highest: "Highest AI visibility",
  drop: "Biggest drop",
  gain: "Biggest gain",
  oldest: "Longest without an audit",
} as const;
type Sort = keyof typeof SORTS;

const PAGE = 50;
const CONTROL = "rounded-lg bg-surface px-3 py-2 text-sm text-ink-900 ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:outline-none";
/** One line per client where there's room; stacked on smaller screens. Each line is its own grid, so only the name may flex. */
const ROW = "xl:grid xl:grid-cols-[minmax(0,1fr)_10.5rem_repeat(3,3.75rem)_9.5rem_17rem] xl:items-center xl:gap-3";

const latest = (points: Point[]) => points.at(-1)?.value ?? null;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** All of an agency's clients: totals, who needs attention, and each one's scores and progress. */
export function AgencyOverview({
  clients,
  now,
  running,
  limit,
  credits,
}: {
  clients: OverviewClient[];
  /** The server's time, so the page and the browser agree on what changed. */
  now: number;
  /** The agency's plan is active. */
  running: boolean;
  /** Most clients the plan allows. Null: no limit. */
  limit: number | null;
  credits: { balance: number; needed: number; until: string | null };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [notice, setNotice] = useState<string | null>(null);

  // Kept in the address, so going back from a client returns to the same view.
  const pick = <T extends string>(key: string, options: Record<T, string>, fallback: T): T => {
    const value = params.get(key);
    return value !== null && Object.hasOwn(options, value) ? (value as T) : fallback;
  };
  const period = pick<Period>("period", PERIODS, "30");
  const filter = pick<Filter>("show", FILTERS, "all");
  const sort = pick<Sort>("sort", SORTS, "name");
  const search = params.get("q") ?? "";
  function set(key: string, value: string, fallback: string) {
    // Read the address itself: two quick changes would otherwise both start from the same old params.
    const next = new URLSearchParams(window.location.search);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    window.history.replaceState(null, "", `?${next}`);
    setShown(PAGE);
  }

  const rows = clients.map((c) => ({ ...c, change: changeIn(c.scores.visibility, period, now)?.change ?? null }));
  const matches: Record<Filter, (r: (typeof rows)[number]) => boolean> = {
    all: () => true,
    attention: (r) => r.attention.length > 0,
    up: (r) => (r.change ?? 0) > 0,
    down: (r) => (r.change ?? 0) < 0,
  };
  const count = (f: Filter) => rows.filter(matches[f]).length;
  /** Clients without the value come last. */
  const by = (value: (r: (typeof rows)[number]) => number | null, direction: 1 | -1) => (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (x - y) * direction;
  };
  const orders: Record<Sort, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    name: () => 0, // They arrive sorted by name.
    lowest: by((r) => latest(r.scores.visibility), 1),
    highest: by((r) => latest(r.scores.visibility), -1),
    drop: by((r) => r.change, 1),
    gain: by((r) => r.change, -1),
    oldest: (a, b) => (a.lastAuditAt ?? 0) - (b.lastAuditAt ?? 0),
  };
  const words = search.trim().toLowerCase();
  const visible = rows.filter((r) => matches[filter](r) && `${r.name} ${r.domain}`.toLowerCase().includes(words)).sort(orders[sort]);

  const measured = rows.flatMap((r) => latest(r.scores.visibility) ?? []);
  const auditing = rows.filter((r) => r.auditing).length;
  const idle = rows.length - auditing;
  const attention = rows.filter(matches.attention);
  const full = limit !== null && clients.length >= limit;
  const auditable = Math.min(idle, Math.floor(credits.balance / CREDIT_COSTS.audit));
  const short = credits.needed > credits.balance;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Tile label="Clients" value={limit === null ? String(clients.length) : `${clients.length} of ${limit}`}>
          {auditing > 0 ? `${plural(auditing, "audit")} in progress` : "No audits running"}
        </Tile>
        <Tile label="Average AI visibility" value={measured.length ? String(Math.round(measured.reduce((a, b) => a + b, 0) / measured.length)) : "-"}>
          {measured.length ? `Out of 100, across ${plural(measured.length, "client")}` : "After the first audit"}
        </Tile>
        <Tile
          label="Progress"
          value={
            <>
              {count("up")} <span className="text-base font-medium text-ink-500">up</span> {count("down")}{" "}
              <span className="text-base font-medium text-ink-500">down</span>
            </>
          }
        >
          AI visibility, {PERIODS[period].toLowerCase()}
        </Tile>
        <Tile label="Credits left" value={String(credits.balance)}>
          {credits.until && credits.needed > 0 && (
            <span className={short ? "text-amber-700" : undefined}>
              Scheduled audits need {credits.needed} by {credits.until}.{" "}
            </span>
          )}
          <Link href="/dashboard/agency/settings" className="font-medium text-aurora-600 hover:underline">
            {short ? "Add credits" : "Details"}
          </Link>
        </Tile>
      </div>

      {attention.length > 0 && filter !== "attention" && (
        <Card className="p-5">
          <h2 className="font-semibold text-ink-900">Needs attention</h2>
          <ul className="mt-3 divide-y divide-ink-100">
            {attention.slice(0, 4).map((c) => (
              <li key={c.id} className="flex flex-col gap-0.5 py-2.5 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4">
                <Link href={`/dashboard/websites/${c.id}?tab=progress`} className="font-medium text-aurora-600 hover:underline sm:w-56 sm:shrink-0 sm:truncate">
                  {c.name}
                </Link>
                <span className="text-ink-600">
                  {c.attention.slice(0, 2).join(" · ")}
                  {c.attention.length > 2 && ` · ${c.attention.length - 2} more`}
                </span>
              </li>
            ))}
          </ul>
          {attention.length > 4 && (
            <button type="button" onClick={() => set("show", "attention", "all")} className="mt-3 text-sm font-medium text-aurora-600 hover:underline">
              Show all {attention.length}
            </button>
          )}
        </Card>
      )}

      <section aria-label="Client websites" className="space-y-4">
        {running && (
          <div className="flex flex-wrap items-start gap-2">
            {full ? (
              <p className="text-sm text-ink-600">
                Your plan covers {limit} client websites.{" "}
                <Link href="/dashboard/agency/settings" className="font-medium text-aurora-600 hover:underline">
                  Upgrade
                </Link>{" "}
                or remove a client to add another.
              </p>
            ) : (
              <button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)} className={buttonClasses("primary", "sm")}>
                {adding ? "Close" : "Add client"}
              </button>
            )}
            {idle > 1 && (
              <ActionButton
                disabled={auditable === 0}
                confirmText={`Audit ${auditable < idle ? `${auditable} of ` : ""}${idle} clients now for ${plural(auditable * CREDIT_COSTS.audit, "credit")}?${auditable < idle ? " You don't have enough credits for all of them." : ""}`}
                onAction={async () => {
                  setNotice(null);
                  const { started, skipped } = await api<{ started: number; skipped: number }>("/api/agency/audits");
                  setNotice(`${plural(started, "audit")} started.${skipped ? ` ${plural(skipped, "client")} left out.` : ""}`);
                  router.refresh();
                }}
              >
                Audit all clients
              </ActionButton>
            )}
          </div>
        )}
        <p role="status" className="text-sm text-emerald-600 empty:hidden">
          {notice}
        </p>
        {adding && !full && (
          <Card className="p-5">
            <AddClientForm />
          </Card>
        )}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => set("show", f, "all")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  filter === f ? "bg-ink-200 text-ink-900" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                )}
              >
                {FILTERS[f]} <span className={cn("tabular-nums", filter === f ? "text-ink-700" : "text-ink-500")}>{count(f)}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <input
              type="search"
              aria-label="Search clients"
              placeholder="Search clients"
              value={search}
              onChange={(e) => set("q", e.target.value, "")}
              className={cn(CONTROL, "col-span-2 min-w-0 placeholder:text-ink-500 sm:w-40")}
            />
            <select aria-label="Show progress over" value={period} onChange={(e) => set("period", e.target.value, "30")} className={cn(CONTROL, "min-w-0")}>
              <Options of={PERIODS} />
            </select>
            <select aria-label="Sort by" value={sort} onChange={(e) => set("sort", e.target.value, "name")} className={cn(CONTROL, "min-w-0 sm:w-40")}>
              <Options of={SORTS} />
            </select>
          </div>
        </div>

        {visible.length === 0 ? (
          <Card className="p-8 text-center text-sm text-ink-600">
            No clients match.{" "}
            <button
              type="button"
              onClick={() => window.history.replaceState(null, "", window.location.pathname)}
              className="font-medium text-aurora-600 hover:underline"
            >
              Show all clients
            </button>
          </Card>
        ) : (
          <Card>
            <div aria-hidden="true" className={cn(ROW, "hidden border-b border-ink-200 bg-ink-50 px-5 py-2.5 text-xs font-medium text-ink-500 first:rounded-t-xl")}>
              <span>Client</span>
              <span>AI visibility</span>
              <span>AEO</span>
              <span>SEO</span>
              <span>GEO</span>
              <span>Audits</span>
              <span />
            </div>
            <ul className="divide-y divide-ink-100">
              {visible.slice(0, shown).map((c) => (
                <ClientItem key={c.id} client={c} period={period} now={now} running={running} showReasons={filter === "attention"} />
              ))}
            </ul>
          </Card>
        )}
        {visible.length > shown && (
          <button type="button" onClick={() => setShown(shown + PAGE)} className={buttonClasses("secondary", "sm")}>
            Show more ({visible.length - shown} left)
          </button>
        )}
        <p className="text-xs text-ink-500">
          Scores run from 0 to 100. Changes only compare audits that measured the same thing. An audit costs {plural(CREDIT_COSTS.audit, "credit")}.
        </p>
      </section>
    </div>
  );
}

function Options({ of }: { of: Record<string, string> }) {
  return Object.entries(of).map(([id, label]) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));
}

function Tile({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-medium text-ink-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-ink-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-ink-500">{children}</p>
    </Card>
  );
}

function Score({ label, points, period, now }: { label: string; points: Point[]; period: Period; now: number }) {
  const change = changeIn(points, period, now);
  return (
    <div className="tabular-nums" title={change ? `Change since ${formatDate(new Date(change.since))}` : undefined}>
      <p className="text-xs text-ink-500 xl:sr-only">{label}</p>
      <p className="text-sm whitespace-nowrap">
        <span className="font-semibold text-ink-900">{latest(points) ?? "-"}</span> {change && <ScoreChange change={change.change} />}
      </p>
    </div>
  );
}

function ClientItem({
  client: c,
  period,
  now,
  running,
  showReasons,
}: {
  client: OverviewClient;
  period: Period;
  now: number;
  running: boolean;
  showReasons: boolean;
}) {
  return (
    <li className={cn(ROW, "space-y-4 px-5 py-4 xl:space-y-0 xl:py-3")}>
      <div className="min-w-0">
        <Link href={`/dashboard/websites/${c.id}?tab=progress`} className="block truncate font-medium text-aurora-600 hover:underline">
          {c.name}
        </Link>
        {c.name !== c.domain && <p className="truncate text-xs text-ink-500">{c.domain}</p>}
        {c.issuesHigh !== null && c.issuesHigh > 0 && (
          <Link href={`/dashboard/websites/${c.id}?tab=fixes`} className="text-xs text-rose-600 hover:underline">
            {plural(c.issuesHigh, "urgent issue")}
          </Link>
        )}
        {showReasons && c.attention.map((reason) => <p key={reason} className="mt-1 text-xs text-ink-700">{reason}</p>)}
      </div>
      <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 xl:contents">
        <div>
          <div className="flex items-center gap-3">
            <Score label="AI visibility" points={c.scores.visibility} period={period} now={now} />
            <Sparkline points={c.scores.visibility} />
          </div>
          {c.answers > 0 && (
            <p className="mt-0.5 text-xs text-ink-500">
              Cited in {c.cited} of {c.answers} AI answers
            </p>
          )}
        </div>
        <Score label="AEO" points={c.scores.aeo} period={period} now={now} />
        <Score label="SEO" points={c.scores.seo} period={period} now={now} />
        <Score label="GEO" points={c.scores.geo} period={period} now={now} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 xl:block">
        <ClientScheduleSelect websiteId={c.id} domain={c.domain} schedule={c.schedule} />
        <p className="text-xs text-ink-500 xl:mt-1 xl:text-balance">{c.auditTimes}</p>
      </div>
      <div className="relative flex flex-wrap items-center gap-2 xl:justify-end">
        {running && (
          <>
            {c.auditing ? <Badge tone="indigo" className="my-1">{c.auditing}</Badge> : <RunAuditButton websiteId={c.id} compact />}
            {c.lastAuditAt !== null && <ReportLinkButton websiteId={c.id} />}
          </>
        )}
        <ActionMenu label={`More actions for ${c.name}`}>
          <RemoveWebsiteButton websiteId={c.id} isClient listedAs={c.name} />
        </ActionMenu>
      </div>
    </li>
  );
}

/** Copies the client's report link, creating it the first time. */
function ReportLinkButton({ websiteId }: { websiteId: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionButton
      variant="ghost"
      onAction={async () => {
        const { url } = await api<{ url: string }>(`/api/agency/clients/${websiteId}/report`);
        try {
          await copyToClipboard(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          window.prompt("Copy this link:", url);
        }
      }}
    >
      {copied ? "Link copied" : "Copy report"}
    </ActionButton>
  );
}

/** Jumps to another client, on the same tab. */
export function ClientSwitcher({ current, clients }: { current: string; clients: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const params = useSearchParams();
  if (clients.length < 2) return null;
  return (
    <select
      aria-label="Go to another client"
      value={current}
      onChange={(e) => {
        const tab = params.get("tab");
        router.push(`/dashboard/websites/${e.target.value}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`);
      }}
      className={cn(CONTROL, "max-w-56 py-1.5")}
    >
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
