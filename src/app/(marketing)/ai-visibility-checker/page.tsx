import Link from "next/link";
import { FreeCheck } from "@/components/marketing/free-check";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { ScoreExplainer, ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/ai-visibility-checker";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "What is an AI visibility checker?",
    answer:
      "An AI visibility checker tests whether AI assistants such as ChatGPT, Claude, Perplexity and Google AI Overviews can reach your website, understand it and cite it. CrawlSite.si's checker also scores classic SEO, because AI search tools still lean on pages that search engines can crawl and index.",
  },
  {
    question: "Is the AI visibility check really free?",
    answer:
      "Yes. You don't need an account or a card. The free check covers your homepage and site-wide files such as robots.txt, your sitemap and llms.txt. A paid plan audits every page, writes the fixes and re-checks automatically.",
  },
  {
    question: "Does a high score guarantee that ChatGPT will mention my brand?",
    answer:
      "No. The score measures whether AI engines can read your site and whether your content has the signals that make citation more likely. Which sources an AI engine quotes is its own decision, and it also depends on your reputation and on other websites.",
  },
  {
    question: "Why does my site pass in a browser but fail for AI crawlers?",
    answer:
      "Bot protection from a CDN or firewall, such as Cloudflare's AI-crawler blocking, can turn AI crawlers away while human visitors see the page normally. The checker requests your homepage as GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot to catch this.",
  },
  {
    question: "How often should I check my AI visibility?",
    answer:
      "After every significant change to your site, robots.txt or CDN settings, and at least monthly. Paid CrawlSite.si plans re-audit on a schedule so a new blocking rule is caught quickly.",
  },
];

export default function AiVisibilityCheckerPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Free AI visibility checker"
      toolName="CrawlSite.si AI Visibility Checker"
      intro={
        <p>
          This free AI visibility checker tells you whether Google, ChatGPT, Claude and Perplexity can find, read and cite your
          website. Enter your address to get separate SEO, AEO and GEO scores and a list of what to fix, in under a minute.
        </p>
      }
      tool={<FreeCheck id="visibility-url" />}
      faqs={FAQS}
    >
      <h2>What the checker tests</h2>
      <p>Being visible in AI answers depends on three separate things, so the checker scores each one on its own:</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Score</th>
            <th scope="col">Question it answers</th>
            <th scope="col">Examples of checks</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <Link href="/seo-audit">SEO</Link>
            </td>
            <td>Can search engines crawl, index and rank the page?</td>
            <td>robots.txt, sitemap, canonical, title, meta description, HTTPS</td>
          </tr>
          <tr>
            <td>
              <Link href="/aeo-checker">AEO</Link>
            </td>
            <td>Can AI assistants reach the page and pull a direct answer from it?</td>
            <td>GPTBot, ClaudeBot and PerplexityBot access, llms.txt, structured data</td>
          </tr>
          <tr>
            <td>
              <Link href="/geo-optimization">GEO</Link>
            </td>
            <td>Is the content trustworthy and quotable enough to cite?</td>
            <td>statistics, sources, author and date, lists, brand entity markup</td>
          </tr>
        </tbody>
      </table>

      <h2>Why AI visibility matters now</h2>
      <p>
        Fewer searchers click through when an AI answer appears. In a{" "}
        <Cite href={SOURCES.pew}>Pew Research Center study of 900 U.S. adults&apos; browsing in March 2025</Cite>, people clicked a
        regular search result on 8% of visits to Google pages that showed an AI summary, against 15% when no summary appeared. They
        clicked a link inside the summary itself on just 1% of visits.
      </p>
      <p>
        So being one of the sources the AI answer cites matters more than before. The first requirement is simple: AI crawlers must
        be allowed in. <Cite href={SOURCES.openai}>OpenAI</Cite>, <Cite href={SOURCES.anthropic}>Anthropic</Cite> and{" "}
        <Cite href={SOURCES.perplexity}>Perplexity</Cite> all document the crawler names they use and say they follow robots.txt.
      </p>

      <h2>How to improve your AI visibility</h2>
      <ol>
        <li>
          <strong>Unblock AI search crawlers.</strong> Allow OAI-SearchBot, ClaudeBot and PerplexityBot in robots.txt, and check that
          your CDN or firewall doesn&apos;t block them.
        </li>
        <li>
          <strong>Get the SEO basics right.</strong> A crawlable, indexable page with a clear title and description helps both search
          engines and AI tools that search the web.
        </li>
        <li>
          <strong>Answer the question first.</strong> Put a direct, one- or two-sentence answer at the top of each page, then the
          detail.
        </li>
        <li>
          <strong>Make claims easy to verify.</strong> Add specific numbers, name your sources and show who wrote the page and when.
        </li>
        <li>
          <strong>Define your brand.</strong> Add Organization structured data that links to your official profiles, and publish an{" "}
          <Link href="/llms-txt-generator">llms.txt file</Link>.
        </li>
      </ol>

      <ScoreExplainer />
    </ToolPage>
  );
}
