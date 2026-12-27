import { PLANS } from "@/lib/plans";
import { GeoGuide } from "./geo-guide";
import { Cite, GUIDE_HEADING, GUIDE_TEXT, SOURCES } from "./guide-shared";

const CONTENTS = [
  { href: "#aeo-seo-geo", label: "What we check and fix" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#ai-search-guide", label: "AI search guide" },
  { href: "#ai-crawlers", label: "AI crawlers compared" },
  { href: "#what-is-geo", label: "What is GEO?" },
  { href: "#aeo-vs-seo-vs-geo", label: "AEO vs. SEO vs. GEO" },
  { href: "#case-study", label: "Example" },
  { href: "#conclusion", label: "Conclusion" },
  { href: "#guidelines", label: "Further reading" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

const FACTS: Array<{ term: string; value: string }> = [
  { term: "Audits", value: "AEO, SEO and GEO, scored separately" },
  { term: "Price", value: `Free plan, then $${PLANS.starter.priceMonthly} to $${PLANS.agency.priceMonthly} per month, with 2 months free when Starter, Growth or Pro is paid yearly` },
  { term: "First report", value: "Usually ready in 5 to 15 minutes" },
  { term: "Works with", value: "Any public website, on any platform" },
  { term: "Site access", value: "None. You review and publish every fix" },
];

const CRAWLERS: Array<{ bot: string; company: string; purpose: string; source: string }> = [
  { bot: "OAI-SearchBot", company: "OpenAI", purpose: "Showing sites in ChatGPT search", source: SOURCES.openai },
  { bot: "GPTBot", company: "OpenAI", purpose: "Collecting content for model training", source: SOURCES.openai },
  { bot: "Claude-SearchBot", company: "Anthropic", purpose: "Improving Claude's search results", source: SOURCES.anthropic },
  { bot: "ClaudeBot", company: "Anthropic", purpose: "Collecting content for model training", source: SOURCES.anthropic },
  { bot: "PerplexityBot", company: "Perplexity", purpose: "Showing and linking sites in Perplexity", source: SOURCES.perplexity },
];

const ROBOTS_EXAMPLE = `# Let AI search engines read the public site
User-agent: OAI-SearchBot
User-agent: Claude-SearchBot
User-agent: PerplexityBot
Allow: /
Disallow: /account/

# Keep content out of model training (optional)
User-agent: GPTBot
User-agent: ClaudeBot
Disallow: /

# Everyone else
User-agent: *
Disallow: /account/`;

/** Summary, key facts and jump links near the top of the homepage. */
export function KeyTakeaways({ updated, updatedLabel }: { updated: string; updatedLabel: string }) {
  return (
    <section id="key-takeaways" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-ink-950">Key takeaways</h2>
          <p className="mt-2 text-sm text-ink-500">
            By{" "}
            <a href="/about" rel="author" className="hover:underline">
              CrawlSite.si
            </a>{" "}
            · Last updated <time dateTime={updated}>{updatedLabel}</time>
          </p>
          <ul className="mt-6 list-disc space-y-3 pl-5 leading-relaxed text-ink-700">
            <li>
              <strong className="text-ink-900">SEO:</strong> helps search engines crawl, index and rank your pages.
            </li>
            <li>
              <strong className="text-ink-900">AEO:</strong> helps AI assistants reach your site and pull a direct answer
              from it.
            </li>
            <li>
              <strong className="text-ink-900">GEO:</strong> makes your content specific and well sourced enough for AI
              engines to cite.
            </li>
            <li>
              <strong className="text-ink-900">CrawlSite.si:</strong> checks all three in one audit, suggests fixes and
              re-audits your site automatically.
            </li>
          </ul>
          <nav aria-label="On this page" className="mt-8">
            <p className="text-sm font-semibold text-ink-900">On this page</p>
            <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {CONTENTS.map((c) => (
                <li key={c.href}>
                  <a href={c.href} className="text-aurora-600 hover:underline">
                    {c.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>
        <div className="rounded-2xl border border-ink-200 bg-surface p-6">
          <h3 className="font-semibold text-ink-900">CrawlSite.si at a glance</h3>
          <dl className="mt-4 divide-y divide-ink-100 text-sm">
            {FACTS.map((f) => (
              <div key={f.term} className="grid grid-cols-[6.5rem_1fr] gap-3 py-3">
                <dt className="font-medium text-ink-500">{f.term}</dt>
                <dd className="text-ink-900">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

/** Sourced answers to common questions about AI search. Check the sources when editing a claim. */
export function AiSearchGuide() {
  return (
    <section id="ai-search-guide" className="scroll-mt-20 border-y border-ink-100 bg-ink-50/60">
      <div className="mx-auto max-w-3xl space-y-12 px-4 py-20 sm:px-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-ink-950">How AI search works in 2026</h2>
          <p className={GUIDE_TEXT}>
            AI answers are built from web pages, so the basics still matter: crawlers need access, pages need to answer
            real questions, and claims need support. Here is what published research and the AI companies&apos; own
            documentation say.
          </p>
        </div>

        <div>
          <h3 className={GUIDE_HEADING}>Do AI summaries reduce clicks to websites?</h3>
          <p className={GUIDE_TEXT}>
            Yes, on Google. People clicked a traditional result in 8% of visits to search pages with an AI summary,
            compared with 15% of visits without one. They clicked a link inside the summary in just 1% of visits. The
            figures come from a <Cite href={SOURCES.pew}>Pew Research Center analysis</Cite> of 900 U.S. adults&apos;
            browsing in March 2025.
          </p>
        </div>

        <div>
          <h3 className={GUIDE_HEADING}>Can you improve how often AI engines show your content?</h3>
          <p className={GUIDE_TEXT}>
            Research suggests you can. The study that introduced Generative Engine Optimization, accepted at KDD 2024, found
            that its methods raised visibility in AI answers by up to 40% in its benchmark. Results varied by topic, so
            treat that as a ceiling and not a promise. Source: <Cite href={SOURCES.geo}>Aggarwal et al., arXiv:2311.09735</Cite>.
          </p>
        </div>

        <div>
          <h3 className={GUIDE_HEADING}>Does Google use llms.txt?</h3>
          <p className={GUIDE_TEXT}>
            No. Google says its Search, including its AI features, ignores llms.txt, and that having one neither helps nor
            harms rankings. It also says structured data isn&apos;t required for its AI features. The file is only useful
            for other tools that choose to read it. Source:{" "}
            <Cite href={SOURCES.google}>Google&apos;s guide to generative AI in Search</Cite>.
          </p>
        </div>

        <div id="ai-crawlers" className="scroll-mt-20">
          <h3 className={GUIDE_HEADING}>Which AI crawlers should you allow?</h3>
          <p className={GUIDE_TEXT}>
            To appear in AI search, allow the search crawlers. Training crawlers are a separate choice: blocking GPTBot, for
            example, doesn&apos;t block OAI-SearchBot.
          </p>
          <figure className="mt-6">
          <div className="overflow-x-auto rounded-2xl border border-ink-200 bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-ink-50 text-ink-600">
                <tr>
                  {["Crawler", "Company", "Used for", "Source"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100 text-ink-700">
                {CRAWLERS.map((c) => (
                  <tr key={c.bot}>
                    <th scope="row" className="px-4 py-3 font-medium whitespace-nowrap text-ink-900">
                      {c.bot}
                    </th>
                    <td className="px-4 py-3">{c.company}</td>
                    <td className="px-4 py-3">{c.purpose}</td>
                    <td className="px-4 py-3">
                      <Cite href={c.source}>{c.company} docs</Cite>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figcaption className="mt-3 text-sm text-ink-500">
            AI crawlers and what each company says it uses them for, checked in December 2026.
          </figcaption>
          </figure>
        </div>

        <div>
          <h3 className={GUIDE_HEADING}>How do you allow AI search but block AI training?</h3>
          <p className={GUIDE_TEXT}>
            Give each group its own rules in <code>robots.txt</code>. A crawler follows only the group that names it and
            ignores the <code>*</code> group, so repeat your private paths in every group, as{" "}
            <Cite href={SOURCES.robots}>RFC 9309</Cite> describes. Replace <code>/account/</code> with your own private
            paths.
          </p>
          <pre tabIndex={0} className="mt-6 overflow-x-auto rounded-2xl border border-ink-200 bg-surface p-5 text-sm leading-6 text-ink-800">
            <code>{ROBOTS_EXAMPLE}</code>
          </pre>
        </div>

        <GeoGuide />
      </div>
    </section>
  );
}
