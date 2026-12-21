"use client";

import { useState } from "react";
import type { LlmsTxtResult } from "@/lib/aeo/free-tools";
import { api, errorMessage } from "@/lib/client/api";
import { FormError } from "../form";
import { buttonClasses, ButtonLink } from "../ui";
import { UrlForm } from "./free-check";

/** Free llms.txt generator: drafts the file from a site's own titles and descriptions. */
export function LlmsTxtGenerator() {
  const [result, setResult] = useState<LlmsTxtResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  async function run(url: string) {
    setError(null);
    setResult(null);
    setCopied(false);
    setPending(true);
    try {
      const data = await api<{ result: LlmsTxtResult }>("/api/tools/llms-txt", { body: { url } });
      setResult(data.result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.content);
      setCopied(true);
    } catch {
      setError("Couldn't copy automatically. Select the text and copy it instead.");
    }
  }

  function download() {
    if (!result) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([result.content], { type: "text/plain;charset=utf-8" }));
    link.download = "llms.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div>
      <UrlForm id="llms-url" button="Generate llms.txt" pending={pending} pendingLabel="Reading your site…" onSubmit={run} />
      <p className="mt-2 text-xs text-ink-500">
        {pending ? "Reading up to 20 pages. Usually takes 15 to 40 seconds." : "Free, no signup. We read up to 20 public pages from your sitemap and links."}
      </p>
      <div className="mt-4">
        <FormError message={error} />
      </div>
      {result && (
        <div className="mt-6 space-y-4" aria-live="polite">
          <p className="text-sm text-ink-600">
            Built from {result.pageCount} {result.pageCount === 1 ? "page" : "pages"} on{" "}
            <span className="font-medium break-all text-ink-800">{result.origin}</span>.{" "}
            {result.exists
              ? "Your site already has an llms.txt: compare this draft with it before replacing anything."
              : "Your site doesn't have an llms.txt yet."}
          </p>
          <label htmlFor="llms-output" className="sr-only">
            Generated llms.txt
          </label>
          <textarea
            id="llms-output"
            readOnly
            value={result.content}
            rows={Math.min(24, result.content.split("\n").length + 1)}
            className="block w-full rounded-xl border-0 bg-surface p-4 font-mono text-[13px] leading-relaxed text-ink-800 ring-1 ring-ink-200"
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={copy} className={buttonClasses("primary")}>
              {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" onClick={download} className={buttonClasses("secondary")}>
              Download llms.txt
            </button>
          </div>
          <p className="text-sm text-ink-600">
            Review the text, edit anything that isn&apos;t accurate, then upload it to the root of your site so it loads at{" "}
            <code className="rounded bg-ink-100 px-1.5 py-0.5 text-[13px]">{result.origin}/llms.txt</code>.
          </p>
          <div className="rounded-2xl border border-aurora-200 bg-aurora-50/60 p-5 text-sm text-ink-700">
            CrawlSite.si keeps your llms.txt up to date from every page of your site, and audits your AEO, SEO and GEO automatically.{" "}
            <ButtonLink href="/signup" size="sm" className="mt-3">
              Start free
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
