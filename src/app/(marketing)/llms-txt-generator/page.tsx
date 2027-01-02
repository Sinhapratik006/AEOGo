import Link from "next/link";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { LlmsTxtGenerator } from "@/components/marketing/llms-txt-generator";
import { ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/llms-txt-generator";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "What is an llms.txt file?",
    answer:
      "llms.txt is a Markdown file at the root of a website (yoursite.com/llms.txt) that gives AI tools a short summary of the site and links to its most useful pages. It was proposed by Jeremy Howard of Answer.AI in September 2024.",
  },
  {
    question: "Does Google use llms.txt?",
    answer:
      "No. Google says Google Search, including its AI features, doesn't use llms.txt, and that you don't need it to appear there. Google also says it's fine to publish one for other services that do use it.",
  },
  {
    question: "Is llms.txt the same as robots.txt?",
    answer:
      "No. robots.txt tells crawlers which pages they may visit. llms.txt doesn't allow or block anything; it describes your site and points to the pages worth reading. To control AI crawlers, use robots.txt.",
  },
  {
    question: "Where do I upload llms.txt?",
    answer:
      "At the root of your domain, so it loads at https://yoursite.com/llms.txt as plain text. On most hosts you place the file in the same folder as robots.txt. On WordPress, Shopify and similar platforms, use a plugin or app that serves custom root files.",
  },
  {
    question: "How often should I update my llms.txt?",
    answer:
      "Whenever you add, remove or rename important pages. Paid CrawlSite.si plans rebuild it from every page of your site on each audit, so it doesn't go out of date.",
  },
];

export default function LlmsTxtGeneratorPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Free llms.txt generator"
      toolName="CrawlSite.si llms.txt Generator"
      intro={
        <p>
          This free llms.txt generator reads your website&apos;s pages and drafts an llms.txt file from their own titles and
          descriptions. Enter your address, review the draft, then copy or download it and upload it to your site.
        </p>
      }
      tool={<LlmsTxtGenerator />}
      faqs={FAQS}
    >
      <h2>What is llms.txt?</h2>
      <p>
        llms.txt is a plain Markdown file that tells AI tools what your site is about and which pages matter most. Web pages are full
        of navigation, scripts and ads, and AI tools can only read so much at once. A short, clean summary with links helps them find
        the right content quickly. The format is described at <Cite href={SOURCES.llmstxt}>llmstxt.org</Cite>.
      </p>

      <h2>What an llms.txt file looks like</h2>
      <p>The file starts with your site&apos;s name as a heading, then a one-line summary, then lists of links:</p>
      <pre className="overflow-x-auto rounded-xl bg-surface p-4 font-mono text-[13px] leading-relaxed text-ink-800 ring-1 ring-ink-200">
        {`# Example Bakery

> Example Bakery is a family bakery in Austin, Texas, selling
> sourdough bread and pastries, with same-day delivery.

## Pages

- [Menu](https://example.com/menu): Breads, pastries and prices
- [Delivery](https://example.com/delivery): Areas, times and fees
- [About us](https://example.com/about): Our story and our bakers`}
      </pre>

      <h2>How the generator works</h2>
      <ol>
        <li>It loads your homepage and finds your pages through your sitemap and links, reading up to 20 of them.</li>
        <li>It skips pages marked noindex and pages that return errors.</li>
        <li>
          It uses your site name (from <code>og:site_name</code> or your homepage title), your homepage description as the summary,
          and each page&apos;s title and meta description as its link text.
        </li>
      </ol>
      <p>
        Because the draft is built from your own titles and descriptions, its quality depends on them. If they&apos;re missing or
        vague, the <Link href="/seo-audit">free SEO audit</Link> shows what to fix.
      </p>

      <h2>How to create an llms.txt file with the generator</h2>
      <p>
        To create an llms.txt file, enter your website address in the llms.txt generator, review the draft it builds, then copy or
        download it and upload it to the root of your domain. It is free and needs no signup.
      </p>
      <p>
        The draft comes from your own pages. The generator reads up to 20 public pages from your sitemap and links, and uses each
        page&apos;s title and meta description as its link text.
      </p>
      <ul>
        <li>Enter your website address and the generator finds your pages through your sitemap and links.</li>
        <li>It skips pages marked noindex and pages that return errors.</li>
        <li>
          The summary comes from your homepage description, and the site name from <code>og:site_name</code> or your homepage title.
        </li>
        <li>Upload the file so it loads at yoursite.com/llms.txt as plain text, usually next to robots.txt.</li>
        <li>Vague or missing titles and descriptions give a weaker draft, so fix those first.</li>
      </ul>

      <h2>Is llms.txt worth it?</h2>
      <p>
        Being readable by AI tools matters more each year. When Google showed an AI summary,{" "}
        <Cite href={SOURCES.pew}>Pew Research Center found</Cite> that people clicked a regular result on 8% of visits, against 15%
        without one. An llms.txt is one small way to help AI tools find your best pages.
      </p>
      <p>
        It&apos;s worth the few minutes it takes, but it isn&apos;t a ranking factor. llms.txt is a proposal, not a standard every AI
        engine has adopted, and <Cite href={SOURCES.google}>Google says Search doesn&apos;t use it</Cite>. What matters more is that
        AI crawlers can reach your pages at all. Check that with the free <Link href="/aeo-checker">AEO checker</Link>.
      </p>
    </ToolPage>
  );
}
