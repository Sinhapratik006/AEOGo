import Link from "next/link";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { ProsePage } from "@/components/marketing/prose-page";
import { JsonLd } from "@/components/ui";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/guides/aeo-vs-seo-vs-geo";

export const metadata = pageMetadata(PATH);

/** Shown on the page and repeated word for word in the FAQPage JSON-LD. */
const FAQ = [
  {
    question: "Is AEO the same as GEO?",
    answer:
      "No, though they overlap. AEO is about whether AI assistants can reach your pages and pull a direct answer from them. GEO is about whether your content is trustworthy and specific enough that AI engines choose to cite it. A page can be readable by AI and still never be quoted.",
  },
  {
    question: "Does SEO still matter if people use ChatGPT and AI Overviews?",
    answer:
      "Yes. Google says a page has to be indexed and eligible to appear in Search before its AI features can show it, and AI search tools often start from a search index. SEO is the foundation the other two build on.",
  },
  {
    question: "Which should I work on first?",
    answer:
      "Start with SEO so your pages can be crawled and indexed, then AEO so AI crawlers are allowed in and your answers are easy to extract, then GEO so your content is worth citing.",
  },
  {
    question: "Do I need an llms.txt file?",
    answer:
      "It's optional. llms.txt is a proposed format, not a standard every AI engine has adopted, and Google says Search doesn't use it. It takes a few minutes to add, but allowing AI crawlers in robots.txt matters far more.",
  },
  {
    question: "Does keyword stuffing help with AI answers?",
    answer:
      "No. In the research that introduced GEO, keyword stuffing gave little to no improvement, while citing sources, adding quotations and adding statistics were among the best methods.",
  },
];

export default function AeoVsSeoVsGeoPage() {
  return (
    <ProsePage
      title="AEO vs SEO vs GEO: What's the Difference?"
      path={PATH}
      schemaType="Article"
      published="2026-12-26"
      breadcrumb={{ name: "Guides", path: "/guides" }}
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />

      <p>
        <strong>The short answer:</strong> SEO (search engine optimization) gets your pages crawled, indexed and ranked
        by Google and Bing. AEO (answer engine optimization) makes sure AI assistants such as ChatGPT, Perplexity and
        Claude can reach your pages and pull a direct answer from them. GEO (generative engine optimization) makes your
        content specific and trustworthy enough that AI engines choose to cite it. You need all three, in that order.
      </p>

      <h2>How do SEO, AEO and GEO compare?</h2>
      <table>
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">SEO</th>
            <th scope="col">AEO</th>
            <th scope="col">GEO</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Goal</th>
            <td>Rank in search results</td>
            <td>Be readable and answerable by AI assistants</td>
            <td>Be cited inside AI answers</td>
          </tr>
          <tr>
            <th scope="row">Where it shows</th>
            <td>Google and Bing results</td>
            <td>ChatGPT, Perplexity, Claude, Gemini</td>
            <td>AI answers, including Google AI Overviews</td>
          </tr>
          <tr>
            <th scope="row">Main signals</th>
            <td>Indexing, titles, descriptions, links, speed, mobile</td>
            <td>AI crawler access, structured data, answer-first content</td>
            <td>Statistics, cited sources, quotations, author and date</td>
          </tr>
          <tr>
            <th scope="row">Free check</th>
            <td>
              <Link href="/seo-audit">SEO audit</Link>
            </td>
            <td>
              <Link href="/aeo-checker">AEO checker</Link>
            </td>
            <td>
              <Link href="/geo-optimization">GEO checker</Link>
            </td>
          </tr>
        </tbody>
      </table>

      <h2>What is SEO?</h2>
      <p>
        SEO is the work of helping search engines find, understand and rank your pages. It covers the technical basics
        (a sitemap, canonical URLs, HTTPS, fast and mobile-friendly pages) and the on-page basics (a clear title, a
        useful meta description, logical headings and descriptive links). Google&apos;s own{" "}
        <Cite href={SOURCES.seoStarter}>SEO Starter Guide</Cite> is the best free introduction.
      </p>
      <p>
        SEO matters more now that AI answers sit above the results, not less. In a{" "}
        <Cite href={SOURCES.pew}>Pew Research Center study of 900 U.S. adults&apos; browsing in March 2025</Cite>, people
        clicked a regular search result on 8% of visits to Google pages that showed an AI summary, against 15% when no
        summary appeared. They clicked a link inside the AI summary itself on just 1% of visits.
      </p>

      <h2>What is AEO?</h2>
      <p>
        AEO is about whether AI assistants can use your site at all. Each AI company runs its own crawlers, and each
        documents how they identify themselves and how to allow or block them in robots.txt:{" "}
        <Cite href={SOURCES.openai}>OpenAI</Cite>, <Cite href={SOURCES.anthropic}>Anthropic</Cite> and{" "}
        <Cite href={SOURCES.perplexity}>Perplexity</Cite>. robots.txt itself is defined in{" "}
        <Cite href={SOURCES.robots}>RFC 9309</Cite>. If those crawlers are blocked, or your content only appears after
        JavaScript runs, an assistant may not be able to read your page.
      </p>
      <p>Good AEO usually means:</p>
      <ul>
        <li>allowing the AI crawlers you want in robots.txt;</li>
        <li>putting the main content in the HTML, not only in JavaScript;</li>
        <li>answering the question in the first sentence or two under each heading;</li>
        <li>adding structured data that describes the page and your organization;</li>
        <li>
          optionally, an llms.txt file. It&apos;s a <Cite href={SOURCES.llmstxt}>proposed format</Cite>, not an adopted
          standard, and <Cite href={SOURCES.google}>Google says Search doesn&apos;t use it</Cite>.
        </li>
      </ul>

      <h2>What is GEO?</h2>
      <p>
        GEO decides whether an AI engine quotes you once it can read you. The term comes from a{" "}
        <Cite href={SOURCES.geo}>paper by researchers at Princeton University and partners</Cite>, published at KDD 2024.
        They tested nine ways of rewriting web content against a benchmark of 10,000 queries. Citing sources, adding
        quotations and adding statistics were among the best performers, raising a source&apos;s visibility in AI answers
        by up to about 40%. Keyword stuffing gave little to no improvement.
      </p>
      <p>
        In practice, GEO means stating specific facts and naming where they come from, showing who wrote a page and when,
        writing short paragraphs that make sense on their own, and using lists and tables for steps and comparisons.
      </p>

      <h2>Which should you do first?</h2>
      <ol>
        <li>
          <strong>SEO.</strong> <Cite href={SOURCES.google}>Google says</Cite> a page must be indexed and eligible to
          appear in Search before its AI features can show it. Fix crawling and indexing before anything else.
        </li>
        <li>
          <strong>AEO.</strong> Let the AI crawlers you want reach your pages, and make sure your answers are in the HTML.
        </li>
        <li>
          <strong>GEO.</strong> Add the evidence (numbers, sources and quotations) that makes your content worth citing.
        </li>
      </ol>
      <p>
        The free <Link href="/ai-visibility-checker">AI visibility checker</Link> scores all three for any homepage in one
        go. If a site isn&apos;t showing up at all, the <Link href="/why-not-ranking">ranking checker</Link> explains why.
      </p>

      <h2>Frequently asked questions</h2>
      {FAQ.map((item) => (
        <section key={item.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </section>
      ))}

      <p>
        CrawlSite.si audits all three on every page of your site, writes the fixes with AI and re-checks automatically.{" "}
        <Link href="/pricing">See plans</Link>, or read more <Link href="/guides">guides</Link>.
      </p>
    </ProsePage>
  );
}
