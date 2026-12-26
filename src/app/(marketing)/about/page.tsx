import Link from "next/link";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/about");

export default function AboutPage() {
  return (
    <ProsePage title="About CrawlSite.si" path="/about" schemaType="AboutPage">
      <p>
        CrawlSite.si helps website owners get found in classic search results and in AI answers. It audits a website for
        Google and for AI engines such as ChatGPT, Perplexity, Claude and Gemini, writes suggested fixes, and checks again
        automatically.
      </p>
      <h2>Why three scores</h2>
      <p>
        Search rankings, direct AI answers and AI citations depend on different things. Every audit scores them
        separately: SEO covers crawling, indexing and on-page basics, AEO covers whether AI assistants can reach your
        site and pull an answer from it, and GEO covers whether your content is trustworthy enough to cite. Our guide{" "}
        <Link href="/guides/aeo-vs-seo-vs-geo">AEO vs SEO vs GEO</Link> explains the difference in more detail.
      </p>
      <h2>Why it matters now</h2>
      <p>
        AI answers now sit above the search results, and they take clicks. In a{" "}
        <Cite href={SOURCES.pew}>Pew Research Center study of 900 U.S. adults&apos; browsing in March 2025</Cite>, people
        clicked a regular result on 8% of visits to Google pages with an AI summary, against 15% without one. Being the
        source an AI answer cites is becoming as important as ranking. Research on{" "}
        <Cite href={SOURCES.geo}>generative engine optimization</Cite> found that citing sources, adding quotations and
        adding statistics raised a page&apos;s visibility in AI answers by up to about 40%, which is why our GEO checks
        look for exactly those things.
      </p>
      <h2>How an audit works</h2>
      <ol>
        <li>You add your website address. CrawlSite.si reads your robots.txt, sitemap and llms.txt.</li>
        <li>
          CrawlSiteBot crawls your public pages the way search and AI crawlers do, up to your plan&apos;s page limit.
        </li>
        <li>Each page is checked against the SEO, AEO and GEO signals below and every issue is ranked by impact.</li>
        <li>
          AI writes the fixes: titles, meta descriptions, an llms.txt file, a corrected robots.txt and schema markup.
        </li>
        <li>The site is audited again on your plan&apos;s schedule, so you can see what improved.</li>
      </ol>
      <h2>What every audit checks</h2>
      <table>
        <thead>
          <tr>
            <th>Score</th>
            <th>Signals checked</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>SEO</td>
            <td>
              Sitemaps, indexing, canonicals, titles and meta descriptions, headings, image alt text, internal links,
              HTTPS, speed and mobile
            </td>
          </tr>
          <tr>
            <td>AEO</td>
            <td>
              AI crawler access in robots.txt, llms.txt, structured data, answer-first content and content that needs
              JavaScript to appear
            </td>
          </tr>
          <tr>
            <td>GEO</td>
            <td>
              Statistics, cited sources, author and date signals, lists and tables, quotable paragraphs and brand entity
              markup
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Paid plans can also connect Google Search Console. CrawlSite.si then shows your real clicks, rankings and
        searches, finds pages that get impressions but few clicks, and drafts fixes for them.
      </p>
      <h2>Who it&apos;s for</h2>
      <p>
        Small businesses, founders, marketers and agencies who want their site to show up on Google and in AI answers
        without hiring a specialist for every check. It works with WordPress, Shopify, Webflow and custom sites, because
        it reads your public pages rather than your admin panel.
      </p>
      <h2>How we work</h2>
      <ul>
        <li>We never log in to or edit your website. Every fix is a suggestion for you to review and publish.</li>
        <li>We can&apos;t guarantee rankings or citations. Search and AI engines decide what they show.</li>
        <li>
          Our crawler identifies itself and spaces out its requests. <Link href="/bot">Read how CrawlSiteBot behaves</Link>.
        </li>
        <li>
          We don&apos;t sell your data. The <Link href="/privacy">privacy policy</Link> lists what we collect and why.
        </li>
      </ul>
      <h2>Get in touch</h2>
      <p>
        Questions about an audit, a plan or our crawler? <Link href="/contact">Contact us</Link>, or{" "}
        <Link href="/pricing">compare plans</Link> to get started.
      </p>
    </ProsePage>
  );
}
