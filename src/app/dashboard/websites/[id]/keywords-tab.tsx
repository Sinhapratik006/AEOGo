import Link from "next/link";
import { Badge, Card, Notice } from "@/components/ui";
import type { Audit, Website } from "@/db/schema";
import { INTENT_LABEL, type KeywordIdea } from "@/lib/aeo/keyword-plan";
import { formatDate } from "@/lib/format";
import { PAID_PLAN_NAMES, PLANS } from "@/lib/plans";

/** "/pricing" for https://example.com/pricing, "/" for the homepage. */
function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}` || "/";
  } catch {
    return url;
  }
}

const LEVEL_TONE = { low: "green", medium: "amber", high: "red" } as const;

function KeywordRow({ k, showMeasured }: { k: KeywordIdea; showMeasured: boolean }) {
  return (
    <tr>
      <td className="px-4 py-3">
        <p className="font-medium text-ink-900">{k.keyword}</p>
        {k.why && <p className="mt-0.5 text-xs text-ink-500">{k.why}</p>}
      </td>
      <td className="px-4 py-3 text-ink-700">{INTENT_LABEL[k.intent]}</td>
      <td className="px-4 py-3">
        <Badge tone={k.potential === "high" ? "green" : "gray"}>{k.potential === "high" ? "High" : "Medium"}</Badge>
      </td>
      <td className="px-4 py-3">
        <Badge tone={LEVEL_TONE[k.difficulty]}>{k.difficulty[0].toUpperCase() + k.difficulty.slice(1)}</Badge>
      </td>
      {showMeasured && (
        <td className="px-4 py-3 text-ink-700">
          {k.measured ? (
            <>
              #{k.measured.position} · {k.measured.impressions.toLocaleString("en-US")} views
            </>
          ) : (
            <span className="text-ink-400">Not yet</span>
          )}
        </td>
      )}
      <td className="px-4 py-3">
        {k.targetUrl ? (
          <a href={k.targetUrl} target="_blank" rel="noopener noreferrer" className="text-aurora-600 hover:underline">
            {pathOf(k.targetUrl)}
          </a>
        ) : (
          <span className="text-ink-500">New page</span>
        )}
      </td>
    </tr>
  );
}

/** The AI keyword generator: keywords to rank for, the page for each, and the fixes written for them. */
export function KeywordsTab({ site, audit }: { site: Website; audit: Audit }) {
  const plan = PLANS[site.plan];
  if (plan.keywordsPerRun <= 0) {
    return (
      <Notice
        title="The AI keyword generator is in paid plans"
        action={
          <Link href="#upgrade" className="text-sm font-semibold hover:underline">
            See paid plans
          </Link>
        }
      >
        It finds the keywords your website can rank for, picks the page for each, and writes the title, meta description and
        content for them. crawlsite-si[bot] can put every fix in your code with a GitHub pull request. Included in the{" "}
        {PAID_PLAN_NAMES} plans.
      </Notice>
    );
  }
  const keywords = audit.keywords;
  if (!keywords) {
    return (
      <Notice tone="gray" title="Your keywords aren't ready yet">
        They&apos;re found during your next audit. Run a new audit to get them now.
      </Notice>
    );
  }
  const newPages = keywords.keywords.filter((k) => !k.targetUrl && k.newPage);
  const mapped = keywords.keywords.filter((k) => k.targetUrl).length;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">Your keywords</h2>
        <p className="mt-1 text-sm text-ink-600">{keywords.niche}</p>
        <p className="mt-2 text-sm text-ink-600">
          {keywords.keywords.length} keywords, {mapped} matched to a page you already have
          {newPages.length > 0 && `, ${newPages.length} that need a new page`}.
          {keywords.fromSearchConsole && " Includes the searches Google already shows your website for."}
        </p>
      </div>

      {keywords.fixedPages.length > 0 && (
        <Notice
          tone="green"
          title={`Fixes written for ${keywords.fixedPages.length} page${keywords.fixedPages.length === 1 ? "" : "s"}`}
          action={
            <div className="flex flex-wrap gap-4 text-sm font-semibold">
              <Link href={`/dashboard/websites/${site.id}?tab=fixes`} className="hover:underline">
                See the fixes
              </Link>
              <Link href={`/dashboard/github?site=${site.id}`} className="hover:underline">
                Open a pull request
              </Link>
            </div>
          }
        >
          Each page has a new title and meta description built around its keywords, plus a keyword section for its content. They&apos;re
          in your fixes, and crawlsite-si[bot] puts them in your code with your next GitHub pull request.
        </Notice>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Keyword</th>
              <th scope="col" className="px-4 py-3 font-medium">Searcher is</th>
              <th scope="col" className="px-4 py-3 font-medium">Potential</th>
              <th scope="col" className="px-4 py-3 font-medium">Difficulty</th>
              {keywords.fromSearchConsole && (
                <th scope="col" className="px-4 py-3 font-medium">On Google now</th>
              )}
              <th scope="col" className="px-4 py-3 font-medium">Page to rank</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {keywords.keywords.map((k) => (
              <KeywordRow key={k.keyword} k={k} showMeasured={keywords.fromSearchConsole} />
            ))}
          </tbody>
        </table>
      </Card>

      {newPages.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-ink-900">Pages to create</h2>
            <p className="mt-1 text-sm text-ink-600">No page on your website covers these keywords yet. A new page for each can rank for it.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {newPages.map((k) => (
              <Card key={k.keyword} className="space-y-2 p-5 text-sm">
                <p className="text-ink-500">For &ldquo;{k.keyword}&rdquo;</p>
                <h3 className="font-semibold text-ink-900">{k.newPage!.title}</h3>
                {k.newPage!.slug && <p className="font-mono text-xs text-ink-500">{k.newPage!.slug}</p>}
                {k.newPage!.outline.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-ink-800">
                    {k.newPage!.outline.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      <p className="text-xs text-ink-500">
        Found by AI on {formatDate(keywords.generatedAt)} and refreshed about once a week. Potential and difficulty are AI estimates, not
        measured search volumes{keywords.fromSearchConsole ? "; Google positions and views come from your Search Console" : ""}. Up to{" "}
        {plan.keywordsPerRun} keywords and fixes for {plan.keywordPagesPerRun} pages per run on the {plan.name} plan.
      </p>
    </div>
  );
}
