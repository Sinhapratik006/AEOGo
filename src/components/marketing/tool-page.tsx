import Link from "next/link";
import type { ReactNode } from "react";
import { freeCheckGroups } from "@/lib/aeo/free-check-scope";
import type { Pillar } from "@/lib/aeo/scoring";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { sitePage } from "@/lib/site-pages";
import { TOOL_LINKS } from "@/lib/tool-links";
import { AuroraBackdrop, ButtonLink, CheckIcon, JsonLd } from "../ui";


export type ToolFaq = { question: string; answer: string };

/** Styles for the long-form content below the tool. */
export const TOOL_PROSE =
  "space-y-5 text-[15px] leading-7 text-ink-700 [&_a]:font-medium [&_a]:text-aurora-600 hover:[&_a]:underline [&_code]:rounded [&_code]:bg-ink-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink-900 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink-900 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_td]:border-t [&_td]:border-ink-200 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:py-2 [&_th]:pr-4 [&_th]:font-semibold [&_th]:text-ink-900";

/** Every check the free tool runs for a pillar, generated from the auditor's own check list. */
export function CheckList({ pillar }: { pillar: Pillar }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {freeCheckGroups(pillar).map((group) => (
        <div key={group.label} className="rounded-xl border border-ink-200 bg-surface p-5">
          <h3 className="!mt-0 !text-base">{group.label}</h3>
          <ul className="!mt-3 !list-none !space-y-1.5 !pl-0 text-sm">
            {group.checks.map((check) => (
              <li key={check} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-aurora-600" /> {check}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function ToolPage({
  path,
  heading,
  intro,
  tool,
  toolName,
  faqs,
  children,
}: {
  path: string;
  heading: string;
  /** Opening paragraph: answers what the tool does in the first sentence. */
  intro: ReactNode;
  tool: ReactNode;
  /** Name of the tool for structured data. */
  toolName: string;
  faqs: ToolFaq[];
  children: ReactNode;
}) {
  const page = sitePage(path);
  const base = appUrl();
  const url = `${base}${path}`;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": `${url}#webpage`,
              url,
              name: page.title,
              description: page.description,
              dateModified: page.updated,
              inLanguage: "en",
              isPartOf: { "@id": `${base}/#website` },
              publisher: { "@id": `${base}/#organization` },
              breadcrumb: { "@id": `${url}#breadcrumb` },
            },
            {
              "@type": "WebApplication",
              name: toolName,
              url,
              applicationCategory: "BusinessApplication",
              operatingSystem: "Any",
              isAccessibleForFree: true,
              inLanguage: "en",
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD", eligibleRegion: { "@type": "Place", name: "Worldwide" } },
              provider: { "@id": `${base}/#organization` },
            },
            {
              "@type": "BreadcrumbList",
              "@id": `${url}#breadcrumb`,
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${base}/` },
                { "@type": "ListItem", position: 2, name: heading, item: url },
              ],
            },
            {
              "@type": "FAQPage",
              mainEntity: faqs.map((f) => ({
                "@type": "Question",
                name: f.question,
                acceptedAnswer: { "@type": "Answer", text: f.answer },
              })),
            },
          ],
        }}
      />

      <section className="relative overflow-hidden">
        <AuroraBackdrop grid />
        <div className="mx-auto max-w-3xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20">
          <nav aria-label="Breadcrumb" className="text-sm text-ink-500">
            <Link href="/" className="hover:text-ink-900">
              Home
            </Link>{" "}
            <span aria-hidden="true">/</span> <span className="text-ink-700">{heading}</span>
          </nav>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-ink-950 sm:text-5xl">{heading}</h1>
          <div className="mt-5 text-lg leading-relaxed text-ink-600">{intro}</div>
          <p className="mt-3 text-sm text-ink-500">
            Free, no signup · By the CrawlSite.si team · Updated <time dateTime={page.updated}>{formatDate(page.updated)}</time>
          </p>
          <div className="mt-8 rounded-2xl border border-ink-200 bg-surface/80 p-5 shadow-sm backdrop-blur sm:p-6">{tool}</div>
        </div>
      </section>

      <article className="mx-auto max-w-3xl px-4 pb-8 sm:px-6">
        <div className={TOOL_PROSE}>{children}</div>

        <section aria-labelledby="faq-heading" className="mt-14">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight text-ink-900">
            Frequently asked questions
          </h2>
          <div className="mt-5 divide-y divide-ink-200 rounded-2xl border border-ink-200 bg-surface">
            {faqs.map((f) => (
              <div key={f.question} className="px-6 py-5">
                <h3 className="font-semibold text-ink-900">{f.question}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="more-tools" className="mt-14">
          <h2 id="more-tools" className="text-2xl font-semibold tracking-tight text-ink-900">
            More free tools
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {TOOL_LINKS.filter((t) => t.href !== path).map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="block rounded-xl border border-ink-200 bg-surface p-4 transition-colors hover:border-aurora-300">
                  <span className="font-semibold text-ink-900">{t.label}</span>
                  <span className="mt-1 block text-sm text-ink-600">{t.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14 mb-8 rounded-2xl border border-ink-200 bg-surface p-8 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-ink-900">Fix every page, not just the homepage</h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-600">
            CrawlSite.si audits your whole site for SEO, AEO and GEO, writes the fixes with AI and re-checks automatically.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/signup" size="lg">
              Start free
            </ButtonLink>
            <ButtonLink href="/pricing" variant="secondary" size="lg">
              See pricing
            </ButtonLink>
          </div>
        </section>
      </article>
    </>
  );
}

/** How the free check's scores are calculated (mirrors src/lib/aeo/score.ts). */
export function ScoreExplainer() {
  return (
    <>
      <h2 id="how-scored">How the score is calculated</h2>
      <p>
        Each score starts at 100. Every failed check takes points off once, at its worst severity. Problems on the page itself cost 20
        points when high, 8 when medium and 3 when low. Site-wide problems, such as a robots.txt that blocks an AI crawler, cost 25,
        10 and 4. The final score weights the page at 75% and the site-wide checks at 25%.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Score</th>
            <th scope="col">What it means</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>80–100</td>
            <td>Good. Fix what&apos;s left, starting with high-severity items.</td>
          </tr>
          <tr>
            <td>50–79</td>
            <td>Needs work. At least one important problem is holding the page back.</td>
          </tr>
          <tr>
            <td>0–49</td>
            <td>Poor. Something basic, such as crawler access or indexing, is likely broken.</td>
          </tr>
        </tbody>
      </table>
      <p>
        The free check reads only your homepage and site-wide files. A full audit also crawls your other pages, measures Core Web
        Vitals and adds an AI review of your content, so its scores can differ.
      </p>
    </>
  );
}
