"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState, type ChangeEvent } from "react";
import type { EngineAnswer, AnswerDraft } from "@/lib/aeo/search-answers";
import {
  DEFAULT_FILTER,
  guessPage,
  isOpportunity,
  LONG_QUERY_REGEX,
  missedClicks,
  parseSearchConsoleCsv,
  rankQuestions,
  toCsv,
  type PageSummary,
  type SearchQuestion,
} from "@/lib/aeo/search-questions";
import { api, errorMessage } from "@/lib/client/api";
import { useFixCollector } from "./fix-collector";
import { GoogleLogo } from "../google-logo";
import { FormError, Spinner } from "../form";
import { Badge, buttonClasses, Card, cn, Notice } from "../ui";

const INPUT =
  "rounded-lg border-0 px-3 py-1.5 text-sm text-ink-900 shadow-sm ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:ring-inset focus:outline-none";

export interface SearchConsoleState {
  /** Google OAuth is configured on this server. */
  available: boolean;
  connected: boolean;
  googleEmail: string | null;
  properties: string[];
  property: string | null;
  days: 28 | 90;
  range: { startDate: string; endDate: string } | null;
  rows: SearchQuestion[];
  /** Search Console couldn't be read (shown above the table). */
  error: string | null;
}

type RowResult =
  | { kind: "loading"; mode: "draft" | "ai" }
  | { kind: "error"; message: string }
  | { kind: "draft"; draft: AnswerDraft; crawled: boolean }
  | { kind: "ai"; answers: EngineAnswer[] };

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pct = (ctr: number) => `${(ctr * 100).toFixed(ctr < 0.1 ? 1 : 0)}%`;
/** Sets one query parameter on a relative URL. */
function withParam(href: string, key: string, value: string): string {
  const u = new URL(href, "http://x");
  u.searchParams.set(key, value);
  return u.pathname + u.search;
}

const path = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search || "/";
  } catch {
    return url;
  }
};

export function SearchQuestions({
  basePath,
  answerUrl,
  savePropertyUrl,
  gsc,
  pages,
  canAskAi,
  hideConnection = false,
}: {
  /** This page's URL (path + query): day links and the connect round trip come back here. */
  basePath: string;
  /** POST endpoint for "Draft answer" and "Ask AI search". */
  answerUrl: string;
  /** PATCH endpoint that saves the chosen property. */
  savePropertyUrl: string;
  gsc: SearchConsoleState;
  pages: PageSummary[];
  /** AI is configured on the server. */
  canAskAi: boolean;
  /** The page shows the Search Console connection itself (account, property, period). */
  hideConnection?: boolean;
}) {
  const router = useRouter();
  const [csv, setCsv] = useState<{ name: string; rows: SearchQuestion[]; skipped: number } | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [minImpressions, setMinImpressions] = useState(DEFAULT_FILTER.minImpressions);
  const [maxCtr, setMaxCtr] = useState(DEFAULT_FILTER.maxCtr);
  const [onlyOpportunities, setOnlyOpportunities] = useState(true);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Record<string, RowResult>>({});
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const collector = useFixCollector();

  const filter = { minImpressions, maxCtr };
  const source = csv ? csv.rows : gsc.rows;
  const ranked = useMemo(() => rankQuestions(source, { minImpressions, maxCtr }), [source, minImpressions, maxCtr]);
  const opportunities = ranked.filter((r) => isOpportunity(r, filter));
  const needle = search.trim().toLowerCase();
  const shown = ranked.filter(
    (r) => (!onlyOpportunities || isOpportunity(r, filter)) && (!needle || r.query.toLowerCase().includes(needle)),
  );

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCsvError(null);
    if (file.size > 5_000_000) return setCsvError("That file is over 5 MB. Export just the Queries table.");
    const parsed = parseSearchConsoleCsv(await file.text());
    if (!parsed.ok) return setCsvError(parsed.error);
    const rows = parsed.rows.map((r) => (r.page ? r : { ...r, page: guessPage(r.query, pages) }));
    setCsv({ name: file.name, rows, skipped: parsed.skipped });
    setResults({});
  }

  async function run(row: SearchQuestion, mode: "draft" | "ai") {
    setResults((r) => ({ ...r, [row.query]: { kind: "loading", mode } }));
    try {
      const res = await api<{ draft?: AnswerDraft; crawled?: boolean; answers?: EngineAnswer[] }>(
        answerUrl,
        { body: { query: row.query, page: row.page ?? "", mode } },
      );
      setResults((r) => ({
        ...r,
        [row.query]:
          mode === "ai"
            ? { kind: "ai", answers: res.answers ?? [] }
            : { kind: "draft", draft: res.draft as AnswerDraft, crawled: Boolean(res.crawled) },
      }));
      if (mode === "draft" && res.draft) {
        collector?.put(`question:${row.query}`, {
          type: "Question answer",
          page: row.page ?? "",
          problem: isOpportunity(row, filter) ? "Long question: many impressions, few clicks" : "Long question",
          impressions: row.impressions,
          clicks: row.clicks,
          ctr: row.ctr,
          position: row.position,
          question: row.query,
          answerHeading: res.draft.heading,
          answer: res.draft.answer,
          placement: res.draft.placement,
          checkFirst: res.draft.missingFacts,
        });
      }
    } catch (err) {
      setResults((r) => ({ ...r, [row.query]: { kind: "error", message: errorMessage(err) } }));
    }
  }

  async function chooseProperty(property: string) {
    setActionError(null);
    setPending(true);
    try {
      await api(savePropertyUrl, { method: "PATCH", body: { property } });
      router.refresh();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  function download() {
    const blob = new Blob([toCsv(shown, filter)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `search-questions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const connect = () => {
    // Full navigation: the server sets HttpOnly OAuth cookies and redirects to Google.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/search-console/connect?return=${encodeURIComponent(basePath)}`);
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Long questions you already show up for</h2>
          <p className="mt-1 text-sm text-ink-600">
            People now type whole questions into Google, the way they ask ChatGPT. These are the queries of 8+ words your site
            already gets impressions for. Pick the ones with many impressions and few clicks, then add a direct answer to the page
            that already ranks. They&apos;re the quickest AI-search wins, and they come from your own search data.
          </p>
        </div>

        {csv ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
            <Badge tone="indigo">CSV</Badge>
            <span>
              {csv.name}: {csv.rows.length} long queries ({csv.skipped} shorter ones skipped)
            </span>
            <button type="button" className={buttonClasses("ghost", "sm")} onClick={() => setCsv(null)}>
              {gsc.connected ? "Back to Search Console data" : "Clear"}
            </button>
          </div>
        ) : hideConnection ? null : gsc.connected ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
            <GoogleLogo className="h-4 w-4" />
            <span>Connected as {gsc.googleEmail}</span>
            {gsc.properties.length > 0 && (
              <select
                aria-label="Search Console property"
                className={INPUT}
                value={gsc.property ?? ""}
                disabled={pending}
                onChange={(e) => chooseProperty(e.target.value)}
              >
                {!gsc.property && <option value="">Choose a property…</option>}
                {gsc.properties.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
            <span className="inline-flex rounded-lg ring-1 ring-ink-300 ring-inset">
              {([28, 90] as const).map((d) => (
                <Link
                  key={d}
                  href={withParam(basePath, "gsc_days", String(d))}
                  scroll={false}
                  aria-current={gsc.days === d ? "true" : undefined}
                  className={cn("px-3 py-1.5 text-sm", gsc.days === d ? "bg-ink-100 font-semibold text-ink-900" : "text-ink-600")}
                >
                  {d} days
                </Link>
              ))}
            </span>
            {pending && <Spinner />}
            <Link href="/dashboard/settings#search-console" className="text-sm font-medium text-aurora-700 hover:underline">
              Manage in Settings
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {gsc.available && (
              <button type="button" onClick={connect} className={buttonClasses("primary", "sm")}>
                <GoogleLogo className="h-4 w-4" /> Connect Google Search Console
              </button>
            )}
            <span className="text-sm text-ink-500">
              {gsc.available ? "Read-only access. Use the Google account that can see this website's property." : ""}
            </span>
          </div>
        )}

        <details className="text-sm text-ink-600">
          <summary className="cursor-pointer font-medium text-ink-700">
            {gsc.connected ? "Or upload a Search Console export" : "No access to connect? Upload a Search Console export instead"}
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>In Search Console, open Performance &gt; Search results.</li>
            <li>
              Optional: Add filter &gt; Query &gt; Custom (regex) and paste{" "}
              <code className="rounded bg-ink-100 px-1 py-0.5 text-xs">{LONG_QUERY_REGEX}</code>
            </li>
            <li>Click Export &gt; Download CSV, unzip it, and upload Queries.csv here.</li>
          </ol>
          <p className="mt-2 text-xs text-ink-500">
            Exports don&apos;t say which page ranks, so we match each query to your most relevant crawled page. The file stays
            in your browser.
          </p>
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="mt-3 block text-sm" />
          <FormError message={csvError} />
        </details>
        <FormError message={actionError} />
      </Card>

      {!csv && !hideConnection && gsc.error && <Notice tone="amber" title="Couldn't read Search Console">{gsc.error}</Notice>}
      {!csv && !hideConnection && gsc.connected && !gsc.property && !gsc.error && (
        <Notice tone="amber" title="Choose a property">
          {gsc.properties.length
            ? `Choose one of the ${gsc.properties.length} properties this Google account can read from the menu above.`
            : "This Google account has no Search Console properties. Connect the account that owns or was added to this website's property."}
        </Notice>
      )}

      {(csv || (gsc.connected && gsc.property)) && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Long queries" value={ranked.length} sub={!csv && gsc.range ? `${gsc.range.startDate} to ${gsc.range.endDate}` : undefined} />
            <Stat label="Opportunities" value={opportunities.length} sub="Many impressions, few clicks" />
            <Stat
              label="Clicks within reach"
              value={opportunities.reduce((n, r) => n + missedClicks(r), 0)}
              sub="At a 5% click-through rate"
            />
          </div>

          <Card>
            <div className="flex flex-wrap items-center gap-3 border-b border-ink-200 p-4 text-sm text-ink-700">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={onlyOpportunities} onChange={(e) => setOnlyOpportunities(e.target.checked)} />
                Opportunities only
              </label>
              <label className="flex items-center gap-2">
                Min. impressions
                <input
                  type="number"
                  min={0}
                  value={minImpressions}
                  onChange={(e) => setMinImpressions(Math.max(0, Number(e.target.value) || 0))}
                  className={cn(INPUT, "w-20")}
                />
              </label>
              <label className="flex items-center gap-2">
                CTR below
                <select value={maxCtr} onChange={(e) => setMaxCtr(Number(e.target.value))} className={INPUT}>
                  {[0.01, 0.02, 0.03, 0.05, 0.1].map((v) => (
                    <option key={v} value={v}>
                      {v * 100}%
                    </option>
                  ))}
                </select>
              </label>
              <input
                type="search"
                placeholder="Search queries"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(INPUT, "min-w-40 flex-1")}
              />
              <button type="button" onClick={download} disabled={!shown.length} className={buttonClasses("secondary", "sm")}>
                Export CSV
              </button>
            </div>

            {shown.length === 0 ? (
              <p className="p-8 text-center text-sm text-ink-600">
                {ranked.length === 0
                  ? "No queries of 8+ words yet. Try 90 days, or check back as Google sends more conversational searches your way."
                  : "No query matches these filters. Lower the minimum impressions or raise the CTR limit."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500 uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Query</th>
                      <th scope="col" className="px-4 py-3 font-medium">Page that ranks</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Impr.</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Clicks</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">CTR</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Pos.</th>
                      <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {shown.slice(0, 300).map((row) => {
                      const result = results[row.query];
                      const loading = result?.kind === "loading";
                      return (
                        <Fragment key={row.query}>
                          <tr className={cn(isOpportunity(row, filter) && "bg-amber-50/40")}>
                            <td className="max-w-sm px-4 py-3 text-ink-900">{row.query}</td>
                            <td className="max-w-56 truncate px-4 py-3 text-ink-600">
                              {row.page ? (
                                <a href={row.page} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-ink-900" title={row.page}>
                                  {path(row.page)}
                                </a>
                              ) : (
                                <span className="text-ink-400">Unknown</span>
                              )}
                              {row.otherPages > 0 && <span className="ml-1 text-xs text-ink-400">+{row.otherPages}</span>}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-900">{row.impressions.toLocaleString("en-US")}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-700">{row.clicks.toLocaleString("en-US")}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-700">{pct(row.ctr)}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-700">{row.position || "-"}</td>
                            <td className="px-4 py-3">
                              {canAskAi && (
                                <div className="flex justify-end gap-2">
                                  <button type="button" disabled={loading} onClick={() => run(row, "draft")} className={buttonClasses("secondary", "sm")}>
                                    {loading && result.mode === "draft" && <Spinner />} Draft answer
                                  </button>
                                  <button type="button" disabled={loading} onClick={() => run(row, "ai")} className={buttonClasses("ghost", "sm")}>
                                    {loading && result.mode === "ai" && <Spinner />} Ask AI search
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                          {result && result.kind !== "loading" && (
                            <tr>
                              <td colSpan={7} className="bg-ink-50 px-4 py-4">
                                <ResultPanel result={result} onClose={() =>
                                    setResults((r) => Object.fromEntries(Object.entries(r).filter(([q]) => q !== row.query)))
                                  } />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                {shown.length > 300 && (
                  <p className="border-t border-ink-200 p-3 text-center text-xs text-ink-500">
                    Showing the top 300 of {shown.length}. Export CSV for all of them.
                  </p>
                )}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-ink-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-ink-900">{value.toLocaleString("en-US")}</p>
      {sub && <p className="mt-1 text-xs text-ink-500">{sub}</p>}
    </Card>
  );
}

function ResultPanel({ result, onClose }: { result: Exclude<RowResult, { kind: "loading" }>; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const close = (
    <button type="button" onClick={onClose} className={buttonClasses("ghost", "sm")}>
      Close
    </button>
  );
  if (result.kind === "error") {
    return (
      <div className="flex items-center justify-between gap-3">
        <FormError message={result.message} />
        {close}
      </div>
    );
  }
  if (result.kind === "draft") {
    const { draft } = result;
    const html = `<h2>${escapeHtml(draft.heading)}</h2>\n<p>${escapeHtml(draft.answer)}</p>`;
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-ink-200 bg-surface p-4">
          <p className="font-semibold text-ink-900">{draft.heading}</p>
          <p className="mt-1 text-sm text-ink-700">{draft.answer}</p>
        </div>
        {draft.placement && <p className="text-sm text-ink-600">Where: {draft.placement}</p>}
        {!result.crawled && (
          <p className="text-xs text-amber-700">This page wasn&apos;t in the last crawl, so the answer isn&apos;t based on its text. Check it carefully.</p>
        )}
        {draft.missingFacts.length > 0 && (
          <div className="text-sm text-ink-700">
            <p className="font-medium">Check or add before publishing:</p>
            <ul className="mt-1 list-disc pl-5">
              {draft.missingFacts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={buttonClasses("secondary", "sm")}
            onClick={() => {
              void navigator.clipboard.writeText(html).then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy HTML"}
          </button>
          {close}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {result.answers.map((a) => (
        <div key={a.engine} className="rounded-lg border border-ink-200 bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink-900">{a.label}</p>
            {a.citesSite ? (
              <Badge tone="green">Cites you</Badge>
            ) : a.mentionsSite ? (
              <Badge tone="amber">Mentions you, no link</Badge>
            ) : (
              <Badge tone="red">Doesn&apos;t cite you</Badge>
            )}
          </div>
          <p className="mt-2 text-sm whitespace-pre-line text-ink-700">{a.text}</p>
          {a.cited.length > 0 && (
            <div className="mt-3 text-xs text-ink-500">
              <p className="font-medium text-ink-600">Sources it used</p>
              <ul className="mt-1 space-y-0.5">
                {a.cited.map((c) => (
                  <li key={c.url} className="truncate">
                    <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-ink-800">
                      {c.domain}
                      {c.title ? ` · ${c.title}` : ""}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ))}
      {close}
    </div>
  );
}
