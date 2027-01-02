import Link from "next/link";
import { FreeCheck } from "@/components/marketing/free-check";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { CheckList, ScoreExplainer, ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/seo-audit";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "What does a free SEO audit check?",
    answer:
      "CrawlSite.si's free SEO audit checks whether search engines can crawl and index your homepage (robots.txt, sitemap, noindex, canonical), whether its title, meta description and headings are set up well, and technical basics such as HTTPS, redirects, mobile viewport, image alt text and page size.",
  },
  {
    question: "How long does the SEO audit take?",
    answer: "Usually 10 to 30 seconds. A full audit of every page in a paid plan takes longer, usually 5 to 15 minutes depending on the size of the site.",
  },
  {
    question: "Does the free audit check keywords and backlinks?",
    answer:
      "No. It covers the on-page and technical SEO you control on your own site. Keyword rank tracking and backlink research need a dedicated tool that collects data from across the web.",
  },
  {
    question: "Why does my site score well but still not rank?",
    answer:
      "Technical SEO makes a page eligible to rank; it doesn't make it rank. Rankings also depend on how well the content answers the search, competition, links from other sites and how new the site is. A new site can take weeks or months to be crawled and ranked.",
  },
  {
    question: "How is this different from Google Search Console?",
    answer:
      "Search Console shows how Google actually crawls, indexes and ranks your site, using Google's own data, and only for sites you've verified. This audit can check any site instantly, explains each problem in plain English and also scores AI visibility. Use both.",
  },
];

export default function SeoAuditPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Free SEO audit tool"
      toolName="CrawlSite.si SEO Audit"
      intro={
        <p>
          This free SEO audit tool checks your homepage for the technical and on-page problems that stop Google from crawling,
          indexing and ranking it. You get an SEO score, every problem explained in plain English and how to fix it, without signing
          up.
        </p>
      }
      tool={<FreeCheck focus="seo" id="seo-url" />}
      faqs={FAQS}
    >
      <h2>What the SEO audit checks</h2>
      <p>These are the SEO checks the free tool runs on your homepage and site-wide files:</p>
      <CheckList pillar="seo" />

      <h2>What a free SEO audit tool tells you about your homepage</h2>
      <p>A free SEO audit tool checks your homepage for the technical and on-page problems that stop Google from crawling, indexing and ranking it. CrawlSite.si gives you a score, explains each problem in plain English and shows how to fix it, without signup.</p>
      <p>The website SEO audit free check reads your homepage, robots.txt, sitemap, llms.txt and AI crawler access. It does not check keyword rankings or backlinks, so it focuses on what you control on your own site.</p>
      <ul>
        <li>It checks crawling and indexing: robots.txt, XML sitemap, noindex and canonical URLs.</li>
        <li>It reviews your title, meta description and headings for presence and length.</li>
        <li>It tests technical basics such as HTTPS, redirects, mobile viewport, image alt text and page size.</li>
        <li>Each score starts at 100, and failed checks take points off by severity.</li>
        <li>Results usually take 10 to 30 seconds.</li>
      </ul>

      <h2>The SEO problems that matter most</h2>
      <p>Not every warning is equal. Fix these first, because each one can keep a page out of search results entirely:</p>
      <ol>
        <li>
          <strong>Search engines blocked or told not to index.</strong> A <code>Disallow</code> rule for Googlebot or a{" "}
          <code>noindex</code> tag keeps the page out of Google.
        </li>
        <li>
          <strong>No sitemap.</strong> A sitemap helps search engines find all your pages,{" "}
          <Cite href={SOURCES.sitemaps}>especially on new or large sites</Cite>.
        </li>
        <li>
          <strong>Missing or wrong canonical URL.</strong> When the same page loads at several addresses, a canonical tag tells Google
          which one to show. <Cite href={SOURCES.canonical}>Google&apos;s guide to canonical URLs</Cite> explains the options.
        </li>
        <li>
          <strong>Missing or weak title.</strong> Google often uses the title element for the headline of your result. Its{" "}
          <Cite href={SOURCES.titleLinks}>title link guidelines</Cite> ask for titles that are unique, descriptive and concise.
        </li>
        <li>
          <strong>Missing meta description.</strong> Google may use it for the snippet under your result. A{" "}
          <Cite href={SOURCES.snippets}>good description</Cite> summarizes the page and makes people want to click.
        </li>
      </ol>

      <h2>SEO and AI search</h2>
      <p>
        Good technical SEO also helps with AI search. Google says its AI features show pages from its normal search index, so a page
        has to be <Cite href={SOURCES.google}>indexed and eligible to appear in Search</Cite> first. That&apos;s why every CrawlSite.si
        check also scores <Link href="/aeo-checker">AEO</Link> and <Link href="/geo-optimization">GEO</Link>, so you can see the whole
        picture at once.
      </p>
      <p>
        For the basics of how Google Search works, start with Google&apos;s own{" "}
        <Cite href={SOURCES.seoStarter}>SEO Starter Guide</Cite>.
      </p>

      <ScoreExplainer />
    </ToolPage>
  );
}
