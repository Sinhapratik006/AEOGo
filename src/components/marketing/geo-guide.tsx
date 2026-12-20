import { Cite, GUIDE_HEADING, GUIDE_TEXT, SOURCES } from "./guide-shared";

const COMPARISON = [
  {
    aspect: "Goal",
    seo: "Rank in search results",
    aeo: "Be the direct answer",
    geo: "Be cited as a source",
  },
  {
    aspect: "Where you appear",
    seo: "Google and Bing result pages",
    aeo: "ChatGPT, Claude and other assistants",
    geo: "AI Overviews, Gemini and Perplexity citations",
  },
  {
    aspect: "Main work",
    seo: "Indexing, titles, internal links, speed",
    aeo: "Crawler access, question headings, answer-first text",
    geo: "Statistics, cited sources, clear brand details",
  },
  {
    aspect: "How to measure it",
    seo: "Rankings and organic clicks",
    aeo: "Whether assistants find and answer from your site",
    geo: "How often AI answers cite you",
  },
];

// Measured on our homepage's HTML, December 2026: the version live before the
// changes against the new production build. Don't edit without measuring again.
const CASE_STUDY = [
  { metric: "Inline JavaScript", before: "104 KB", after: "25 KB" },
  { metric: "Text as a share of HTML", before: "5.6%", after: "14.8%" },
  { metric: "Meta description", before: "180 characters", after: "146 characters" },
  { metric: "Canonical URL and share image", before: "Missing", after: "Added" },
];

const cell = "px-4 py-3 align-top";

/** Longer GEO answers. Each one starts with the answer, so it makes sense when quoted alone. */
export function GeoGuide() {
  return (
    <>
      <div id="what-is-geo" className="scroll-mt-20">
        <h3 className={GUIDE_HEADING}>What is Generative Engine Optimization (GEO)?</h3>
        <p className={GUIDE_TEXT}>
          <strong className="text-ink-900">Generative Engine Optimization (GEO)</strong> is the practice of making web
          content easier for AI engines to trust, quote and cite. SEO competes for a position in a list of links. GEO
          competes for a mention inside the answer itself, where an engine combines several sources into one response.
        </p>
        <p className={GUIDE_TEXT}>
          The term comes from a <Cite href={SOURCES.geo}>2023 research paper</Cite> that tested nine ways to rewrite
          content. Citing sources, adding quotations and adding statistics worked best, with a relative improvement of 30
          to 40% on the paper&apos;s main visibility measure. Keyword stuffing offered little to no improvement.
        </p>
        <p className={GUIDE_TEXT}>
          For example, &quot;our delivery is fast&quot; gives an engine nothing to quote. &quot;We delivered 94% of 2025
          orders within two days&quot; is specific, dated and checkable. Only publish numbers like that if they&apos;re true
          and you can show where they come from.
        </p>
      </div>

      <div id="aeo-vs-seo-vs-geo" className="scroll-mt-20">
        <h3 className={GUIDE_HEADING}>AEO vs. SEO vs. GEO: what&apos;s the difference?</h3>
        <p className={GUIDE_TEXT}>
          The three overlap, but they aim at different results. SEO earns a ranking, AEO earns the direct answer and GEO
          earns the citation. SEO usually comes first, because a page that can&apos;t be crawled can&apos;t be answered from
          or cited either.
        </p>
        <figure className="mt-6">
          <div className="overflow-x-auto rounded-2xl border border-ink-200 bg-surface">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-ink-50 text-ink-600">
                <tr>
                  {["", "SEO", "AEO", "GEO"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-medium">
                      {h || <span className="sr-only">Aspect</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100 text-ink-700">
                {COMPARISON.map((row) => (
                  <tr key={row.aspect}>
                    <th scope="row" className={`${cell} font-medium text-ink-900`}>
                      {row.aspect}
                    </th>
                    <td className={cell}>{row.seo}</td>
                    <td className={cell}>{row.aeo}</td>
                    <td className={cell}>{row.geo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption className="mt-3 text-sm text-ink-500">
            How CrawlSite.si separates SEO, AEO and GEO. Other tools may draw the lines differently.
          </figcaption>
        </figure>
      </div>

      <div id="case-study" className="scroll-mt-20">
        <h3 className={GUIDE_HEADING}>Example: what we fixed on our own homepage</h3>
        <p className={GUIDE_TEXT}>
          In December 2026 we checked this homepage and found problems we flag for customers, including a missing canonical
          URL, an overlong description and no cited sources. We fixed them and measured the page again.
        </p>
        <figure className="mt-6">
          <div className="overflow-x-auto rounded-2xl border border-ink-200 bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-ink-50 text-ink-600">
                <tr>
                  {["Our data", "Before", "After"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100 text-ink-700">
                {CASE_STUDY.map((row) => (
                  <tr key={row.metric}>
                    <th scope="row" className={`${cell} font-medium text-ink-900`}>
                      {row.metric}
                    </th>
                    <td className={cell}>{row.before}</td>
                    <td className={cell}>{row.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption className="mt-3 text-sm text-ink-500">
            Measured on the HTML of this page, <time dateTime="2026-12">December 2026</time>. These are technical changes, not
            traffic or citation results.
          </figcaption>
        </figure>
      </div>

      <div id="limits" className="scroll-mt-20">
        <h3 className={GUIDE_HEADING}>Is optimizing for AI search always worth it?</h3>
        <p className={GUIDE_TEXT}>
          Not always. It makes sense when customers ask AI tools the questions your pages answer. On the other hand, if most
          of your customers come from referrals or local visits, other work may pay off sooner.
        </p>
        <p className={GUIDE_TEXT}>
          There are limits, too. AI answers change from one run to the next, no tool can guarantee a citation, and an
          answer that cites you may still not bring a visit. Google also advises against reshaping pages only for AI:
        </p>
        <blockquote cite={SOURCES.google} className="mt-6 border-l-2 border-aurora-600 pl-5 text-ink-800">
          <p className="leading-relaxed">
            &ldquo;There&apos;s no requirement to break your content into tiny pieces for AI to better understand it.&rdquo;
          </p>
          <footer className="mt-2 text-sm text-ink-500">
            <Cite href={SOURCES.google}>Google Search Central</Cite>
          </footer>
        </blockquote>
      </div>

      <div id="conclusion" className="scroll-mt-20">
        <h2 className="text-2xl font-bold tracking-tight text-ink-950">Conclusion: what to do first</h2>
        <p className={GUIDE_TEXT}>
          Start with access, then clarity, then evidence. Each step depends on the one before it, and all three also make
          your pages better for the people reading them.
        </p>
        <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed text-ink-600">
          <li>
            <strong className="text-ink-900">Fix access:</strong> make sure search and AI search crawlers can reach your
            pages, and that each page has a canonical URL.
          </li>
          <li>
            <strong className="text-ink-900">Answer first:</strong> open each important page with a short, direct answer to
            the question it covers.
          </li>
          <li>
            <strong className="text-ink-900">Add evidence:</strong> support claims with real numbers, dates and links to
            sources.
          </li>
          <li>
            <strong className="text-ink-900">Measure again:</strong> check regularly, because both your site and the AI
            engines change.
          </li>
        </ol>
      </div>
    </>
  );
}
