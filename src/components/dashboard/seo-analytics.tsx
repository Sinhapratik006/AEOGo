"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { PageSeoFix } from "@/lib/aeo/search-answers";
import { change, fixCandidates, type FixCandidateReason, type PerfRow } from "@/lib/aeo/seo-analytics";
import { api, errorMessage } from "@/lib/client/api";
import { useFixCollector } from "./fix-collector";
import { FormError, Spinner } from "../form";
import { GoogleLogo } from "../google-logo";
import { Badge, buttonClasses, Card, cn } from "../ui";
import { DataTable } from "./kit";

const INPUT =
  "rounded-lg border-0 px-3 py-1.5 text-sm text-ink-900 shadow-sm ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:ring-inset focus:outline-none";

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (ctr: number) => `${(ctr * 100).toFixed(ctr < 0.1 ? 1 : 0)}%`;
const pathOf = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search || "/";
  } catch {
    return url;
  }
};
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Full navigation: the server sets HttpOnly OAuth cookies and redirects to Google. */
function startConnect(returnPath: string) {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/api/search-console/connect?return=${encodeURIComponent(returnPath)}`);
}

// ─── Connection ───────────────────────────────────────────────────────────

export function ConnectHero({ returnPath, available }: { returnPath: string; available: boolean }) {
  return (
    <Card className="p-8 text-center">
      <GoogleLogo className="mx-auto h-8 w-8" />
      <h2 className="mt-4 text-xl font-semibold text-ink-900">Connect Google Search Console</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-ink-600">
        See the clicks, impressions and rankings Google reports for your website, which pages lose clicks they could win, and
        the questions people already find you for. Then let AI rewrite your titles, descriptions and answers to win them.
      </p>
      <ul className="mx-auto mt-5 grid max-w-2xl gap-2 text-left text-sm text-ink-700 sm:grid-cols-3">
        <li className="rounded-lg border border-ink-200 p-3">Clicks, impressions, CTR and position over time</li>
        <li className="rounded-lg border border-ink-200 p-3">AI fixes for pages that rank but don&apos;t get clicked</li>
        <li className="rounded-lg border border-ink-200 p-3">Long questions you show up for, with ready answers</li>
      </ul>
      {available ? (
        <button type="button" onClick={() => startConnect(returnPath)} className={cn(buttonClasses("primary", "lg"), "mt-6")}>
          <GoogleLogo className="h-5 w-5" /> Connect Google Search Console
        </button>
      ) : (
        <p className="mt-6 text-sm text-ink-500">Google isn&apos;t configured on this server.</p>
      )}
      <p className="mt-3 text-xs text-ink-500">
        Read-only. Use the Google account that owns, or was added to, the website&apos;s Search Console property.
      </p>
    </Card>
  );
}

export function ConnectionBar({
  websiteId,
  returnPath,
  googleEmail,
  properties,
  property,
  days,
}: {
  websiteId: string;
  returnPath: string;
  googleEmail: string;
  properties: string[];
  property: string | null;
  days: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    setPending(true);
    try {
      await fn();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="space-y-2 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
        <GoogleLogo className="h-4 w-4" />
        <span>
          Search Console: <span className="font-medium text-ink-900">{googleEmail}</span>
        </span>
        {properties.length > 0 && (
          <select
            aria-label="Search Console property"
            className={cn(INPUT, "max-w-full min-w-0")}
            value={property ?? ""}
            disabled={pending}
            onChange={(e) =>
              act(() => api(`/api/websites/${websiteId}/search-questions`, { method: "PATCH", body: { property: e.target.value } }))
            }
          >
            {!property && <option value="">Choose a property…</option>}
            {properties.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}
        <span className="inline-flex overflow-hidden rounded-lg ring-1 ring-ink-300 ring-inset">
          {[28, 90].map((d) => (
            <Link
              key={d}
              href={`${returnPath}${returnPath.includes("?") ? "&" : "?"}gsc_days=${d}`}
              scroll={false}
              aria-current={days === d ? "true" : undefined}
              className={cn("px-3 py-1.5 text-sm", days === d ? "bg-ink-100 font-semibold text-ink-900" : "text-ink-600")}
            >
              {d} days
            </Link>
          ))}
        </span>
        {pending && <Spinner />}
        <span className="flex gap-2 sm:ml-auto">
          <button type="button" className={buttonClasses("ghost", "sm")} onClick={() => startConnect(returnPath)}>
            Switch account
          </button>
          <button
            type="button"
            className={buttonClasses("ghost", "sm")}
            disabled={pending}
            onClick={() => act(() => api("/api/search-console/disconnect"))}
          >
            Disconnect
          </button>
        </span>
      </div>
      <FormError message={error} />
    </Card>
  );
}

// ─── Overview ─────────────────────────────────────────────────────────────

function Delta({ now, before, lowerIsBetter = false }: { now: number; before: number; lowerIsBetter?: boolean }) {
  const c = change(now, before);
  if (c === null || !Number.isFinite(c)) return <span className="text-ink-500">No earlier data</span>;
  if (Math.abs(c) < 0.005) return <span className="text-ink-500">No change vs previous period</span>;
  const good = lowerIsBetter ? c < 0 : c > 0;
  // Falling is good for positions, so the arrow alone would mislead.
  const word = lowerIsBetter ? (good ? " better" : " worse") : "";
  return (
    <span className={good ? "text-emerald-600" : "text-rose-600"}>
      {c > 0 ? "▲" : "▼"} {Math.abs(c * 100).toFixed(0)}%{word} <span className="text-ink-500">vs previous period</span>
    </span>
  );
}

export function OverviewTiles({ totals, previous }: { totals: PerfRow; previous: PerfRow }) {
  const tiles = [
    { label: "Clicks", value: fmt(totals.clicks), delta: <Delta now={totals.clicks} before={previous.clicks} /> },
    { label: "Impressions", value: fmt(totals.impressions), delta: <Delta now={totals.impressions} before={previous.impressions} /> },
    { label: "Click-through rate", value: pct(totals.ctr), delta: <Delta now={totals.ctr} before={previous.ctr} /> },
    {
      label: "Average position",
      value: totals.position ? totals.position.toFixed(1) : "-",
      delta: <Delta now={totals.position} before={previous.position} lowerIsBetter />,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {tiles.map((t) => (
        <Card key={t.label} className="p-4 sm:p-5">
          <p className="text-sm font-medium text-ink-600">{t.label}</p>
          <p className="mt-2 text-2xl font-semibold sm:text-3xl tracking-tight text-ink-900 tabular-nums">{t.value}</p>
          <p className="mt-1 text-xs">{t.delta}</p>
        </Card>
      ))}
    </div>
  );
}

/** Daily clicks: one series, so no legend; a crosshair tooltip and a table view carry the values. */
export function ClicksChart({ daily }: { daily: Array<PerfRow & { date: string }> }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at its real size, so the labels stay readable on phones and don't grow on wide screens.
  const box = useRef<HTMLDivElement>(null);
  const [W, setWidth] = useState(720);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const H = 240;
  const pad = { top: 12, right: 12, bottom: 28, left: 44 };
  const max = Math.max(1, ...daily.map((d) => d.clicks));
  const niceMax = (() => {
    const step = 10 ** Math.floor(Math.log10(max));
    const top = Math.ceil(max / step) * step;
    return top % 2 ? top + 1 : top; // Even, so the middle line is a whole number of clicks.
  })();
  const x = (i: number) => pad.left + (daily.length > 1 ? (i / (daily.length - 1)) * (W - pad.left - pad.right) : 0);
  const y = (v: number) => pad.top + (1 - v / niceMax) * (H - pad.top - pad.bottom);
  const line = daily.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.clicks).toFixed(1)}`).join(" ");
  const ticks = [0, niceMax / 2, niceMax];
  // As many evenly spaced dates as fit.
  const steps = Math.min(daily.length - 1, Math.max(1, Math.floor(W / 160)));
  const dates = Array.from({ length: steps + 1 }, (_, n) => Math.round((n / steps) * (daily.length - 1)));

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - pad.left) / (W - pad.left - pad.right)) * (daily.length - 1));
    setHover(Math.min(daily.length - 1, Math.max(0, i)));
  }

  if (daily.length < 2) return null;
  const h = hover === null ? null : daily[hover];
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-ink-900">Clicks from Google per day</h2>
        <p className="text-xs text-ink-500">
          {shortDate(daily[0].date)} to {shortDate(daily[daily.length - 1].date)}
        </p>
      </div>
      <div ref={box} className="relative mt-4">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block max-w-full touch-pan-y"
          role="img"
          aria-label={`Daily clicks, from ${fmt(daily[0].clicks)} to ${fmt(daily[daily.length - 1].clicks)}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="var(--color-ink-200)" strokeWidth={1} />
              <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--color-ink-500)">
                {fmt(t)}
              </text>
            </g>
          ))}
          {dates.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 8}
              textAnchor={i === 0 ? "start" : i === daily.length - 1 ? "end" : "middle"}
              fontSize={12}
              fill="var(--color-ink-500)"
            >
              {shortDate(daily[i].date)}
            </text>
          ))}
          <path d={line} fill="none" stroke="var(--color-aurora-600)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {h && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={H - pad.bottom} stroke="var(--color-ink-400)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(h.clicks)} r={4.5} fill="var(--color-aurora-600)" stroke="var(--color-surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-ink-200 bg-surface px-3 py-2 text-xs whitespace-nowrap"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > daily.length / 2 ? "-105%" : "5%"})` }}
          >
            <p className="font-semibold text-ink-900">{shortDate(h.date)}</p>
            <p className="text-ink-700">{fmt(h.clicks)} clicks</p>
            <p className="text-ink-500">
              {fmt(h.impressions)} impressions · {pct(h.ctr)} CTR
            </p>
          </div>
        )}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink-600">View as table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-ink-500">
              <tr>
                <th scope="col" className="py-1 font-medium">Date</th>
                <th scope="col" className="py-1 text-right font-medium">Clicks</th>
                <th scope="col" className="py-1 text-right font-medium">Impressions</th>
                <th scope="col" className="py-1 text-right font-medium">CTR</th>
                <th scope="col" className="py-1 text-right font-medium">Position</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 text-ink-700 tabular-nums">
              {daily.map((d) => (
                <tr key={d.date}>
                  <td className="py-1">{d.date}</td>
                  <td className="py-1 text-right">{fmt(d.clicks)}</td>
                  <td className="py-1 text-right">{fmt(d.impressions)}</td>
                  <td className="py-1 text-right">{pct(d.ctr)}</td>
                  <td className="py-1 text-right">{d.position}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}

// ─── AI page fixes ────────────────────────────────────────────────────────

type PageRow = PerfRow & { page: string };
type FixState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | {
      kind: "done";
      fix: PageSeoFix;
      current: { title: string | null; description: string | null };
      queries: Array<PerfRow & { query: string }>;
    };

const REASON: Record<FixCandidateReason, { label: string; tone: "amber" | "indigo" | "gray"; help: string }> = {
  low_ctr: { label: "Ranks, few clicks", tone: "amber", help: "On page 1 of Google but clicked far less than usual: the title and description don't win the click." },
  striking_distance: { label: "Almost page 1", tone: "indigo", help: "Positions 11 to 20: better content on the page can push it onto page 1." },
  improve: { label: "In Google", tone: "gray", help: "Google shows this page. AI tunes its title, description and content to the searches it appears for." },
  no_data: { label: "No Google data yet", tone: "gray", help: "Crawled, but Google hasn't shown it in search yet. AI writes its title and description from the page itself." },
};

export function PageFixes({
  websiteId,
  pages,
  crawledUrls = [],
  canAskAi,
}: {
  websiteId: string;
  pages: PageRow[];
  /** Pages from the latest audit, so pages Google hasn't shown yet can be fixed too. */
  crawledUrls?: string[];
  canAskAi: boolean;
}) {
  const ops = useMemo(() => fixCandidates(pages, crawledUrls), [pages, crawledUrls]);
  const [showAll, setShowAll] = useState(false);
  const losing = ops.filter((o) => o.reason === "low_ctr" || o.reason === "striking_distance").length;
  const [fixes, setFixes] = useState<Record<string, FixState>>({});
  const [batch, setBatch] = useState(false);
  const collector = useFixCollector();

  async function fixPage(page: string) {
    const op = ops.find((o) => o.page === page);
    setFixes((f) => ({ ...f, [page]: { kind: "loading" } }));
    try {
      const res = await api<{ fix: PageSeoFix; current: { title: string | null; description: string | null }; queries: Array<PerfRow & { query: string }> }>(
        `/api/websites/${websiteId}/seo-analytics/fix`,
        { body: { page } },
      );
      setFixes((f) => ({ ...f, [page]: { kind: "done", ...res } }));
      if (op) {
        collector?.put(`page:${page}`, {
          type: "Page fix",
          page,
          problem: REASON[op.reason].label,
          impressions: op.row.impressions,
          clicks: op.row.clicks,
          ctr: op.row.ctr,
          position: op.row.position,
          currentTitle: res.current.title,
          newTitle: res.fix.title,
          currentDescription: res.current.description,
          newDescription: res.fix.description,
          addToPage: res.fix.additions.map((a) => `${a.heading}: ${a.why}`),
          checkFirst: res.fix.missingFacts,
        });
      }
      return true;
    } catch (err) {
      setFixes((f) => ({ ...f, [page]: { kind: "error", message: errorMessage(err) } }));
      return false;
    }
  }

  async function fixTop() {
    setBatch(true);
    for (const op of ops.slice(0, 5)) {
      if (fixes[op.page]?.kind === "done") continue;
      // Stop at the first failure (usually the daily limit) instead of repeating it five times.
      if (!(await fixPage(op.page))) break;
    }
    setBatch(false);
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-col items-start gap-3 md:flex-row md:items-end md:justify-between">
        <div className="max-w-3xl">
          <h2 className="text-lg font-semibold text-ink-900">Fix your pages with AI</h2>
          <p className="text-sm text-ink-600">
            AI reads each page and the searches Google shows it for, then rewrites its title and description and says what to add.
            Pages losing clicks come first. Every fix goes into the CSV export.
          </p>
        </div>
        {canAskAi && ops.length > 0 && (
          <button type="button" onClick={fixTop} disabled={batch} className={cn(buttonClasses("primary", "sm"), "shrink-0")}>
            {batch && <Spinner />} Fix top {Math.min(5, ops.length)} with AI
          </button>
        )}
      </div>
      {ops.length > 0 && losing === 0 && (
        <p className="text-sm text-ink-600">
          No page is losing clicks yet, so the list is ordered by how often Google shows each page. AI can still sharpen every
          title and description for the searches each page gets.
        </p>
      )}
      {ops.length === 0 ? (
        <Card className="p-5 text-center text-sm text-ink-600">
          No pages yet. Once Google shows your site in search, or your first audit finishes, every page appears here.
        </Card>
      ) : (
        <Card className="divide-y divide-ink-100">
          {(showAll ? ops : ops.slice(0, 20)).map((op) => {
            const state = fixes[op.page];
            const r = REASON[op.reason];
            return (
              <div key={op.page} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <a href={op.page} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 truncate font-medium text-ink-900 hover:underline">
                        {pathOf(op.page)}
                      </a>
                      <span title={r.help}>
                        <Badge tone={r.tone}>{r.label}</Badge>
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-500 tabular-nums">
                      {op.reason === "no_data" ? (
                        "Not shown in Google search yet"
                      ) : (
                        <>
                          {fmt(op.row.impressions)} impressions · {fmt(op.row.clicks)} clicks · {pct(op.row.ctr)} CTR · position {op.row.position}
                          {op.lostClicks > 0 && <> · about {fmt(op.lostClicks)} clicks within reach</>}
                        </>
                      )}
                    </p>
                  </div>
                  {canAskAi && (
                    <button
                      type="button"
                      onClick={() => fixPage(op.page)}
                      disabled={state?.kind === "loading" || batch}
                      className={buttonClasses(state?.kind === "done" ? "ghost" : "secondary", "sm")}
                    >
                      {state?.kind === "loading" && <Spinner />} {state?.kind === "done" ? "Rewrite again" : "Fix with AI"}
                    </button>
                  )}
                </div>
                {state?.kind === "error" && <FormError message={state.message} />}
                {state?.kind === "done" && <FixResult state={state} />}
              </div>
            );
          })}
          {ops.length > 20 && (
            <div className="p-2">
              <button type="button" onClick={() => setShowAll(!showAll)} className={buttonClasses("ghost", "sm")}>
                {showAll ? "Show top 20" : `Show all ${ops.length} pages`}
              </button>
            </div>
          )}
        </Card>
      )}
    </section>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClasses("ghost", "sm")}
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function FixResult({ state }: { state: Extract<FixState, { kind: "done" }> }) {
  const { fix, current, queries } = state;
  return (
    <div className="mt-4 space-y-4 rounded-lg border border-ink-200 bg-ink-50 p-4 text-sm">
      {fix.rationale && <p className="text-ink-700">{fix.rationale}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-ink-500">Title</p>
          {current.title && <p className="mt-1 text-ink-500 line-through">{current.title}</p>}
          <p className="mt-1 font-medium text-ink-900">{fix.title}</p>
          <p className="text-xs text-ink-500">{fix.title.length} characters</p>
          <CopyButton text={fix.title} label="Copy title" />
        </div>
        <div>
          <p className="text-xs font-medium text-ink-500">Meta description</p>
          {current.description && <p className="mt-1 text-ink-500 line-through">{current.description}</p>}
          <p className="mt-1 text-ink-900">{fix.description}</p>
          <p className="text-xs text-ink-500">{fix.description.length} characters</p>
          <CopyButton text={fix.description} label="Copy description" />
        </div>
      </div>
      {fix.additions.length > 0 && (
        <div>
          <p className="text-xs font-medium text-ink-500">Add to the page</p>
          <ul className="mt-1 space-y-1">
            {fix.additions.map((a) => (
              <li key={a.heading}>
                <span className="font-medium text-ink-900">{a.heading}</span> <span className="text-ink-600">{a.why}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {fix.missingFacts.length > 0 && (
        <div className="text-amber-700">
          <p className="text-xs font-medium">Check before publishing</p>
          <ul className="mt-1 list-disc pl-5">
            {fix.missingFacts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {queries.length > 0 && (
        <p className="text-xs text-ink-500">Based on: {queries.slice(0, 5).map((q) => `“${q.query}”`).join(", ")}</p>
      )}
    </div>
  );
}

// ─── Top queries & pages ──────────────────────────────────────────────────

export function TopTable({
  title,
  rows,
  label,
}: {
  title: string;
  rows: Array<PerfRow & { key: string; href?: string }>;
  label: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <Card className="overflow-hidden">
      <h2 className="border-b border-ink-200 px-5 py-3.5 font-semibold text-ink-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="p-6 text-center text-sm text-ink-500">No data for this period.</p>
      ) : (
        <>
          <DataTable
            bare
            minWidth={480}
            columns={[
              { label },
              { label: "Clicks", right: true },
              { label: "Impr.", right: true },
              { label: "CTR", right: true },
              { label: "Pos.", right: true },
            ]}
          >
            {shown.map((r) => (
              <tr key={r.key}>
                <td className="max-w-0 min-w-40 w-full truncate px-5 py-2.5 text-ink-900" title={r.key}>
                  {r.href ? (
                    <a href={r.href} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">
                      {pathOf(r.href)}
                    </a>
                  ) : (
                    r.key
                  )}
                </td>
                <td className="px-5 py-2.5 text-right tabular-nums font-medium text-ink-900">{fmt(r.clicks)}</td>
                <td className="px-5 py-2.5 text-right tabular-nums text-ink-700">{fmt(r.impressions)}</td>
                <td className="px-5 py-2.5 text-right tabular-nums text-ink-700">{pct(r.ctr)}</td>
                <td className="px-5 py-2.5 text-right tabular-nums text-ink-700">{r.position}</td>
              </tr>
            ))}
          </DataTable>
          {rows.length > 10 && (
            <button type="button" onClick={() => setAll(!all)} className={cn(buttonClasses("ghost", "sm"), "m-2")}>
              {all ? "Show top 10" : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
