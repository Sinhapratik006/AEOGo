"use client";

import { useState, type FormEvent } from "react";
import type { QuickCheckIssue, QuickCheckResult } from "@/lib/aeo/free-tools";
import type { Pillar } from "@/lib/aeo/scoring";
import { api, errorMessage } from "@/lib/client/api";
import { FormError, Spinner } from "../form";
import { buttonClasses, ButtonLink, CheckIcon, ScoreRing, SeverityBadge } from "../ui";

const PILLAR_NAMES: Record<Pillar, { short: string; name: string }> = {
  aeo: { short: "AEO", name: "Answer engines" },
  seo: { short: "SEO", name: "Search engines" },
  geo: { short: "GEO", name: "Generative engines" },
};

/** The site address form, shared by the checker and the llms.txt generator. */
export function UrlForm({
  id,
  button,
  pending,
  pendingLabel,
  onSubmit,
}: {
  id: string;
  button: string;
  pending: boolean;
  pendingLabel: string;
  onSubmit: (url: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(String(new FormData(event.currentTarget).get("url") ?? ""));
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
      <label htmlFor={id} className="sr-only">
        Website address
      </label>
      <input
        id={id}
        name="url"
        type="text"
        inputMode="url"
        autoComplete="url"
        placeholder="yourwebsite.com"
        required
        maxLength={2048}
        disabled={pending}
        className="block w-full rounded-lg border-0 bg-surface px-4 py-3 text-base text-ink-900 shadow-sm ring-1 ring-ink-300 ring-inset placeholder:text-ink-400 focus:ring-2 focus:ring-aurora-600 focus:outline-none focus:ring-inset disabled:bg-ink-50"
      />
      <button type="submit" disabled={pending} className={buttonClasses("primary", "lg")}>
        {pending ? (
          <>
            <Spinner /> {pendingLabel}
          </>
        ) : (
          button
        )}
      </button>
    </form>
  );
}

function IssueItem({ issue }: { issue: QuickCheckIssue }) {
  return (
    <li className="rounded-xl border border-ink-200 bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={issue.severity} />
        <h4 className="font-semibold text-ink-900">{issue.title}</h4>
      </div>
      {issue.detail && <p className="mt-2 text-sm break-words text-ink-500">{issue.detail}</p>}
      {issue.why && <p className="mt-2 text-sm leading-relaxed text-ink-600">{issue.why}</p>}
      {issue.fix && (
        <p className="mt-2 text-sm leading-relaxed text-ink-800">
          <span className="font-semibold">How to fix: </span>
          {issue.fix}
        </p>
      )}
    </li>
  );
}

function Results({ result, focus }: { result: QuickCheckResult; focus: Pillar | null }) {
  const order: Pillar[] = focus ? [focus, ...(["aeo", "seo", "geo"] as Pillar[]).filter((p) => p !== focus)] : ["aeo", "seo", "geo"];
  const answerBots = result.botAccess;
  return (
    <div className="mt-8 space-y-8" aria-live="polite">
      <div>
        <p className="text-sm text-ink-500">
          Results for <span className="font-medium break-all text-ink-800">{result.url}</span>
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {order.map((pillar) => (
            <div key={pillar} className="flex items-center gap-4 rounded-xl border border-ink-200 bg-surface p-4">
              <ScoreRing score={result.scores[pillar]} size={64} label={`${PILLAR_NAMES[pillar].short} score`} />
              <div>
                <p className="font-semibold text-ink-900">{PILLAR_NAMES[pillar].short}</p>
                <p className="text-sm text-ink-500">{PILLAR_NAMES[pillar].name}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-ink-200 bg-surface p-5">
        <h3 className="font-semibold text-ink-900">Can AI crawlers read your site?</h3>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {answerBots.map((bot) => {
            const blocked = !bot.ok || result.blockedAnswerBots.includes(bot.bot);
            return (
              <li key={bot.bot} className="flex items-center gap-2">
                <span className={blocked ? "font-bold text-rose-600" : "text-emerald-600"} aria-hidden="true">
                  {blocked ? "✕" : <CheckIcon className="h-4 w-4" />}
                </span>
                <span className="text-ink-800">
                  {bot.bot}: {blocked ? (result.blockedAnswerBots.includes(bot.bot) ? "blocked by robots.txt" : bot.detail) : "allowed"}
                </span>
              </li>
            );
          })}
          <li className="flex items-center gap-2">
            <span className={result.sitemap ? "text-emerald-600" : "font-bold text-rose-600"} aria-hidden="true">
              {result.sitemap ? <CheckIcon className="h-4 w-4" /> : "✕"}
            </span>
            <span className="text-ink-800">XML sitemap: {result.sitemap ? "found" : "not found"}</span>
          </li>
          <li className="flex items-center gap-2">
            <span className={result.llmsTxt ? "text-emerald-600" : "font-bold text-rose-600"} aria-hidden="true">
              {result.llmsTxt ? <CheckIcon className="h-4 w-4" /> : "✕"}
            </span>
            <span className="text-ink-800">llms.txt: {result.llmsTxt ? "found" : "not found"}</span>
          </li>
        </ul>
      </div>

      {order.map((pillar) => {
        const issues = result.issues.filter((i) => i.pillar === pillar);
        const passed = result.passed[pillar];
        return (
          <section key={pillar}>
            <h3 className="text-lg font-semibold text-ink-900">
              {PILLAR_NAMES[pillar].short}: {issues.length === 0 ? "no problems found" : `${issues.length} to fix`}
            </h3>
            {issues.length > 0 && (
              <ul className="mt-3 space-y-3">
                {issues.map((issue) => (
                  <IssueItem key={issue.code} issue={issue} />
                ))}
              </ul>
            )}
            {passed.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-ink-600 hover:text-ink-900">{passed.length} checks passed</summary>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {passed.map((label) => (
                    <li key={label} className="flex items-center gap-2 text-ink-700">
                      <CheckIcon className="h-4 w-4 text-emerald-600" /> {label}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}

      <div className="rounded-2xl border border-aurora-200 bg-aurora-50/60 p-6">
        <h3 className="text-lg font-semibold text-ink-900">This free check covers your homepage only</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-700">
          A full CrawlSite.si audit checks every page, measures Core Web Vitals, adds an AI review of your content, writes the fixes
          (titles, descriptions, llms.txt, robots.txt and schema markup) and re-checks your site automatically. Scores in a full audit
          can differ from this quick check.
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

/** Free homepage AEO, SEO and GEO check. `focus` puts one pillar first in the results. */
export function FreeCheck({ focus = null, id = "free-check-url" }: { focus?: Pillar | null; id?: string }) {
  const [result, setResult] = useState<QuickCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(url: string) {
    setError(null);
    setResult(null);
    setPending(true);
    try {
      const data = await api<{ result: QuickCheckResult }>("/api/tools/check", { body: { url } });
      setResult(data.result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <UrlForm id={id} button="Check my site free" pending={pending} pendingLabel="Checking…" onSubmit={run} />
      <p className="mt-2 text-xs text-ink-500">
        {pending ? "Usually takes 10 to 30 seconds." : "No signup needed. We check your homepage, robots.txt, sitemap, llms.txt and AI crawler access."}
      </p>
      <div className="mt-4">
        <FormError message={error} />
      </div>
      {result && <Results result={result} focus={focus} />}
    </div>
  );
}
