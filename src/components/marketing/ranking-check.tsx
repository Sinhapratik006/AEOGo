"use client";

import { useState } from "react";
import type { Engine, EngineState, Impact, RankingDiagnosis, RankingReason } from "@/lib/aeo/ranking";
import { api, errorMessage } from "@/lib/client/api";
import { FormError } from "../form";
import { Badge, ButtonLink, CheckIcon, cn } from "../ui";
import { UrlForm } from "./free-check";

const ENGINE_LABELS: Record<Engine, { name: string; examples: string }> = {
  google: { name: "Google", examples: "Search and AI Overviews" },
  bing: { name: "Bing", examples: "Bing, Copilot, DuckDuckGo, ChatGPT search" },
  ai: { name: "AI answer engines", examples: "ChatGPT, Claude, Perplexity" },
};

const STATE_STYLE: Record<EngineState, { label: string; tone: "red" | "amber" | "green"; box: string }> = {
  blocked: { label: "Blocked", tone: "red", box: "border-rose-200 bg-rose-50/60" },
  "held-back": { label: "Held back", tone: "amber", box: "border-amber-200 bg-amber-50/60" },
  clear: { label: "No blockers found", tone: "green", box: "border-emerald-200 bg-emerald-50/60" },
};

const VERDICT: Record<EngineState, { headline: string; summary: string }> = {
  blocked: {
    headline: "Something is stopping your site from appearing",
    summary: "At least one problem keeps search or AI engines from crawling or indexing your site. Fix the blockers first: nothing else matters until they're gone.",
  },
  "held-back": {
    headline: "Your site can be indexed, but problems are holding it back",
    summary: "Search engines can reach your site, but the problems below make it harder to rank. Fix them from the top down.",
  },
  clear: {
    headline: "No technical reason found, so look at content, links and competition",
    summary: "Search and AI engines can crawl and index your site. If it still doesn't rank, the cause is most likely outside your pages' code: see what no crawler can check, below.",
  },
};

const IMPACT_GROUPS: Array<{ impact: Impact; heading: string; tone: "red" | "amber" | "blue"; badge: string }> = [
  { impact: "blocker", heading: "Blocking you from ranking", tone: "red", badge: "Blocker" },
  { impact: "major", heading: "Holding you back", tone: "amber", badge: "Major" },
  { impact: "minor", heading: "Smaller improvements", tone: "blue", badge: "Minor" },
];

function ReasonItem({ reason, badge, tone }: { reason: RankingReason; badge: string; tone: "red" | "amber" | "blue" }) {
  return (
    <li className="rounded-xl border border-ink-200 bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone}>{badge}</Badge>
        <h4 className="font-semibold text-ink-900">{reason.title}</h4>
      </div>
      <p className="mt-1.5 text-xs text-ink-500">Affects: {reason.engines.map((e) => ENGINE_LABELS[e].name).join(", ")}</p>
      {reason.detail && <p className="mt-2 text-sm break-words text-ink-500">{reason.detail}</p>}
      <p className="mt-2 text-sm leading-relaxed text-ink-600">{reason.why}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-800">
        <span className="font-semibold">How to fix: </span>
        {reason.fix}
      </p>
    </li>
  );
}

function domainAge(days: number | null): string {
  if (days === null) return "Not published by the registry";
  if (days < 60) return `${days} days`;
  if (days < 730) return `${Math.floor(days / 30)} months`;
  return `${Math.floor(days / 365)} years`;
}

function Results({ result }: { result: RankingDiagnosis }) {
  const verdict = VERDICT[result.verdict];
  const site = encodeURIComponent(`site:${result.domain}`);
  return (
    <div className="mt-8 space-y-8" aria-live="polite">
      <div className={cn("rounded-2xl border p-6", STATE_STYLE[result.verdict].box)}>
        <p className="text-sm text-ink-500">
          Results for <span className="font-medium break-all text-ink-800">{result.url}</span>
        </p>
        <h3 className="mt-2 text-xl font-semibold text-ink-900">{verdict.headline}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">{verdict.summary}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {result.engines.map((status) => {
          const style = STATE_STYLE[status.state];
          return (
            <div key={status.engine} className="rounded-xl border border-ink-200 bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-ink-900">{ENGINE_LABELS[status.engine].name}</p>
                <Badge tone={style.tone}>{style.label}</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-500">{ENGINE_LABELS[status.engine].examples}</p>
              {status.topReasons.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-ink-700">
                  {status.topReasons.map((title) => (
                    <li key={title}>• {title}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 rounded-xl border border-ink-200 bg-surface p-5 text-sm sm:grid-cols-3">
        <div>
          <p className="text-ink-500">Domain age</p>
          <p className="mt-1 font-semibold text-ink-900">{domainAge(result.domainAgeDays)}</p>
          {result.registeredAt && <p className="text-xs text-ink-500">Registered {result.registeredAt}</p>}
        </div>
        <div>
          <p className="text-ink-500">Pages checked</p>
          <p className="mt-1 font-semibold text-ink-900">{result.pagesChecked}</p>
          <p className="text-xs text-ink-500">Sitemap {result.sitemapFound ? "found" : "not found"}</p>
        </div>
        <div>
          <p className="text-ink-500">Are you indexed?</p>
          <p className="mt-1 space-x-3 font-semibold">
            <a href={`https://www.google.com/search?q=${site}`} target="_blank" rel="noopener noreferrer" className="text-aurora-600 hover:underline">
              Search Google
            </a>
            <a href={`https://www.bing.com/search?q=${site}`} target="_blank" rel="noopener noreferrer" className="text-aurora-600 hover:underline">
              Search Bing
            </a>
          </p>
          <p className="text-xs text-ink-500">No results means the site isn&apos;t indexed yet.</p>
        </div>
      </div>

      {IMPACT_GROUPS.map((group) => {
        const reasons = result.reasons.filter((r) => r.impact === group.impact);
        if (reasons.length === 0) return null;
        return (
          <section key={group.impact}>
            <h3 className="text-lg font-semibold text-ink-900">
              {group.heading} ({reasons.length})
            </h3>
            <ul className="mt-3 space-y-3">
              {reasons.map((reason) => (
                <ReasonItem key={reason.code} reason={reason} badge={group.badge} tone={group.tone} />
              ))}
            </ul>
          </section>
        );
      })}
      {result.reasons.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-ink-700">
          <CheckIcon className="h-4 w-4 text-emerald-600" /> We found no technical problems that affect ranking.
        </p>
      )}

      <div className="rounded-xl border border-ink-200 bg-surface p-5">
        <h3 className="font-semibold text-ink-900">What no crawler can check</h3>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-700">
          <li>
            <strong>Links from other sites.</strong> Search engines treat links and mentions from relevant sites as votes of trust. A site
            nobody links to rarely ranks for competitive searches.
          </li>
          <li>
            <strong>Competition and search intent.</strong> If big, established sites already answer a search well, or your page answers a
            different question than people are asking, it won&apos;t rank for it.
          </li>
          <li>
            <strong>Google&apos;s own view.</strong>{" "}
            <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
              Google Search Console
            </a>{" "}
            shows which pages are indexed, the searches you appear for, and any manual penalties.{" "}
            <a href="https://www.bing.com/webmasters" target="_blank" rel="noopener noreferrer" className="font-medium text-aurora-600 hover:underline">
              Bing Webmaster Tools
            </a>{" "}
            does the same for Bing, which also feeds ChatGPT search and Copilot.
          </li>
        </ul>
      </div>

      <div className="rounded-2xl border border-aurora-200 bg-aurora-50/60 p-6">
        <h3 className="text-lg font-semibold text-ink-900">This free check covers {result.pagesChecked} pages</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          A full CrawlSite.si audit checks every page, measures Core Web Vitals, tests whether AI engines actually mention you, writes the
          fixes and re-checks your site automatically.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/signup">Get the full audit free</ButtonLink>
          <ButtonLink href="/pricing" variant="secondary">
            See plans
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

/** Free "why isn't my site ranking?" diagnosis. */
export function RankingCheck({ id = "ranking-url" }: { id?: string }) {
  const [result, setResult] = useState<RankingDiagnosis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(url: string) {
    setError(null);
    setResult(null);
    setPending(true);
    try {
      const data = await api<{ result: RankingDiagnosis }>("/api/tools/ranking", { body: { url } });
      setResult(data.result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <UrlForm id={id} button="Find out why" pending={pending} pendingLabel="Diagnosing…" onSubmit={run} />
      <p className="mt-2 text-xs text-ink-500">
        {pending
          ? "Usually takes 15 to 40 seconds."
          : "No signup needed. We check indexing, crawler access, content and your domain's age for Google, Bing and AI engines."}
      </p>
      <div className="mt-4">
        <FormError message={error} />
      </div>
      {result && <Results result={result} />}
    </div>
  );
}
