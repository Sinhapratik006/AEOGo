import Link from "next/link";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { RankingCheck } from "@/components/marketing/ranking-check";
import { ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/why-not-ranking";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "Why is my website not showing up on Google?",
    answer:
      "The most common reasons are that Google hasn't found the site yet (it's new, has no sitemap and no links from other sites), that something tells Google to stay away (a robots.txt Disallow rule or a noindex tag), or that the pages are too thin or too similar to rank. This checker tests for all of these and tells you which apply to your site.",
  },
  {
    question: "Why does my site show up on Google but not in ChatGPT or Perplexity?",
    answer:
      "AI answer engines use their own crawlers, such as GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot. A robots.txt rule or a firewall setting like Cloudflare's AI bot blocking can turn them away while Google still gets through. AI crawlers also don't run JavaScript, so a site that renders its content with JavaScript can look empty to them.",
  },
  {
    question: "How long does it take a new website to rank?",
    answer:
      "Google can crawl and index a new site within days once it's submitted in Search Console, but ranking for competitive searches usually takes months, because it depends on links and mentions from other sites. The checker looks up when your domain was registered and tells you if age is likely part of the problem.",
  },
  {
    question: "Can this tool tell me if my site is penalized?",
    answer:
      "No outside tool can see Google's penalties. Manual actions are shown only in Google Search Console, for sites you've verified. If the checker finds no technical problems and your traffic dropped suddenly, check the Manual actions and Security issues reports there.",
  },
  {
    question: "Is the ranking checker free?",
    answer:
      "Yes. It checks your homepage and up to four linked pages, your robots.txt, sitemap, AI crawler access and domain age, with no signup. A paid CrawlSite.si plan audits every page and re-checks your site automatically.",
  },
];

export default function WhyNotRankingPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Why isn't my website ranking?"
      toolName="CrawlSite.si Ranking Checker"
      intro={
        <p>
          This free checker finds out why your website isn&apos;t ranking on Google, Bing or in AI answers from ChatGPT, Claude and
          Perplexity. Enter your domain and it tells you what&apos;s blocking each engine, what&apos;s holding your site back and how to fix
          it, in plain English.
        </p>
      }
      tool={<RankingCheck />}
      faqs={FAQS}
    >
      <h2>What the ranking checker looks at</h2>
      <p>It crawls your homepage and up to four linked pages, then checks the reasons sites most often fail to rank:</p>
      <ul>
        <li>
          <strong>Crawling:</strong> whether robots.txt lets Googlebot, Bingbot and AI crawlers in, and whether a firewall turns AI crawlers
          away.
        </li>
        <li>
          <strong>Indexing:</strong> noindex tags, canonical tags pointing to another site, redirects, broken pages and a missing sitemap.
        </li>
        <li>
          <strong>Content:</strong> thin pages, pages that only appear with JavaScript, missing or duplicate titles.
        </li>
        <li>
          <strong>Technical basics:</strong> HTTPS, mobile viewport, server speed and internal links.
        </li>
        <li>
          <strong>Domain age:</strong> when your domain was registered, from its registry&apos;s public RDAP record.
        </li>
      </ul>

      <h2>Blockers, problems and improvements</h2>
      <p>Every reason gets one of three labels, so you know where to start:</p>
      <ol>
        <li>
          <strong>Blocker:</strong> the engine can&apos;t crawl or index your site at all. A <code>Disallow</code> rule for Googlebot or a{" "}
          <code>noindex</code> tag on your homepage keeps you out of Google however good your content is.
        </li>
        <li>
          <strong>Major:</strong> you can be indexed, but this makes ranking much harder, for example thin content, no title or content that
          only loads with JavaScript.
        </li>
        <li>
          <strong>Minor:</strong> worth fixing, but unlikely to be the reason you&apos;re not ranking.
        </li>
      </ol>

      <h2>When the problem isn&apos;t technical</h2>
      <p>
        Fixing technical problems makes a site eligible to rank; it doesn&apos;t make it rank. Google says it ranks pages by how relevant,
        useful and trustworthy they are for each search, which also depends on links from other sites and on who you&apos;re competing
        with. Google&apos;s <Cite href={SOURCES.seoStarter}>SEO Starter Guide</Cite> covers the basics. For AI search, Google says a page
        has to be <Cite href={SOURCES.google}>indexed and eligible to appear in Search</Cite> before its AI features can use it.
      </p>
      <p>
        Ranking high matters more now that AI answers sit above the results. In a{" "}
        <Cite href={SOURCES.pew}>Pew Research Center study of 900 U.S. adults&apos; browsing in March 2025</Cite>, people clicked a
        regular search result on 8% of visits to Google pages that showed an AI summary, against 15% when no summary appeared.
      </p>
      <p>
        For a full score breakdown, run the <Link href="/seo-audit">SEO audit</Link>, the <Link href="/aeo-checker">AEO checker</Link> or
        the <Link href="/geo-optimization">GEO checker</Link>.
      </p>
    </ToolPage>
  );
}
