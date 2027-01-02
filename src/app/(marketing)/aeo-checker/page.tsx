import Link from "next/link";
import { FreeCheck } from "@/components/marketing/free-check";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { CheckList, ScoreExplainer, ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/aeo-checker";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "What is an AEO checker?",
    answer:
      "An AEO (Answer Engine Optimization) checker tests whether AI answer engines such as ChatGPT, Claude and Perplexity can reach your website and pull a direct answer from it. It checks crawler access, llms.txt, structured data and whether your content leads with clear answers.",
  },
  {
    question: "What's the difference between AEO and SEO?",
    answer:
      "SEO gets your pages crawled, indexed and ranked by search engines like Google and Bing. AEO makes sure AI assistants can read your pages and lift an answer from them. They overlap: AI search tools rely on crawlable, well-structured pages, so good SEO is the foundation for AEO.",
  },
  {
    question: "Should I block GPTBot?",
    answer:
      "That's a business decision. OpenAI says GPTBot collects content that may be used to train its models, while OAI-SearchBot is used to show sites in ChatGPT's search results. You can block GPTBot and still allow OAI-SearchBot, which keeps you eligible for ChatGPT search answers.",
  },
  {
    question: "Do I need an llms.txt file for AEO?",
    answer:
      "It helps some AI tools but it isn't required. llms.txt is a proposed standard, not one every AI engine reads, and Google says its Search features don't use it. It's quick to create, so most sites lose nothing by publishing one.",
  },
  {
    question: "Why does the checker test my homepage as several different bots?",
    answer:
      "robots.txt can allow a crawler while a firewall or CDN still blocks it. Requesting the page as each AI crawler shows whether they actually get your content or an error or challenge page.",
  },
];

export default function AeoCheckerPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Free AEO checker"
      toolName="CrawlSite.si AEO Checker"
      intro={
        <p>
          This free AEO checker tests whether ChatGPT, Claude and Perplexity can reach your website and pull a direct answer from it.
          It checks AI crawler access, llms.txt, structured data and answer-first content, and explains how to fix each problem.
        </p>
      }
      tool={<FreeCheck focus="aeo" id="aeo-url" />}
      faqs={FAQS}
    >
      <h2>What is answer engine optimization?</h2>
      <p>
        Answer engine optimization (AEO) is the work of making your site easy for AI assistants to read and answer from. A search
        engine returns a list of links. An answer engine reads pages on your behalf and replies with a summary, often naming its
        sources. If the engine can&apos;t fetch your page, or can&apos;t find a clear answer on it, you won&apos;t be one of those
        sources.
      </p>

      <h2>What does an AEO checker actually check?</h2>
      <p>
        An AEO checker tests whether AI answer engines can reach your website and pull a direct answer from it. A free AEO checker
        like this one reads your homepage, robots.txt, sitemap, llms.txt and AI crawler access, then explains how to fix each
        problem it finds.
      </p>
      <p>
        An answer engine optimization checker matters because AI assistants reply with a summary and often name their sources. If a
        crawler is blocked or your page has no clear answer, your site is unlikely to be one of those sources.
      </p>
      <ul>
        <li>
          AI crawler access: checks that bots such as OAI-SearchBot, GPTBot, ClaudeBot and PerplexityBot are not blocked by
          robots.txt or your firewall/CDN.
        </li>
        <li>Content visibility: checks that your main text shows without JavaScript.</li>
        <li>llms.txt: checks whether you have published one.</li>
        <li>Answer-ready content: looks for answers up front, question-style headings and enough content per page.</li>
        <li>Structured data: checks that structured data is present and valid.</li>
      </ul>

      <h2>What the AEO checker tests</h2>
      <p>These are the AEO checks the free tool runs on your homepage and site-wide files:</p>
      <CheckList pillar="aeo" />

      <h2>The AI crawlers that matter</h2>
      <p>Each AI company uses its own crawler names, and robots.txt rules apply to each name separately:</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Crawler</th>
            <th scope="col">Company</th>
            <th scope="col">Used for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>OAI-SearchBot</code>
            </td>
            <td>OpenAI</td>
            <td>
              Showing sites in ChatGPT search (<Cite href={SOURCES.openai}>OpenAI docs</Cite>)
            </td>
          </tr>
          <tr>
            <td>
              <code>GPTBot</code>
            </td>
            <td>OpenAI</td>
            <td>Collecting content that may be used to train OpenAI&apos;s models</td>
          </tr>
          <tr>
            <td>
              <code>ClaudeBot</code>
            </td>
            <td>Anthropic</td>
            <td>
              Crawling the web for Anthropic (<Cite href={SOURCES.anthropic}>Anthropic docs</Cite>)
            </td>
          </tr>
          <tr>
            <td>
              <code>PerplexityBot</code>
            </td>
            <td>Perplexity</td>
            <td>
              Finding and linking sites in Perplexity answers (<Cite href={SOURCES.perplexity}>Perplexity docs</Cite>)
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        To allow them all, a robots.txt rule like this is enough. The rules themselves follow{" "}
        <Cite href={SOURCES.robots}>RFC 9309</Cite>, the robots exclusion standard:
      </p>
      <pre className="overflow-x-auto rounded-xl bg-surface p-4 font-mono text-[13px] leading-relaxed text-ink-800 ring-1 ring-ink-200">
        {`User-agent: OAI-SearchBot
User-agent: ClaudeBot
User-agent: PerplexityBot
Allow: /

User-agent: *
Disallow: /admin/`}
      </pre>

      <h2>How to fix common AEO problems</h2>
      <ul>
        <li>
          <strong>AI crawler blocked:</strong> remove the <code>Disallow</code> rule for that bot, then check your CDN&apos;s bot
          settings too.
        </li>
        <li>
          <strong>Content needs JavaScript:</strong> render the main text on the server, so crawlers that don&apos;t run JavaScript
          still see it.
        </li>
        <li>
          <strong>No answer up front:</strong> open the page with a one- or two-sentence answer to the question the page is about.
        </li>
        <li>
          <strong>No structured data:</strong> add JSON-LD such as Organization, Product or FAQPage that matches what&apos;s visible
          on the page.
        </li>
        <li>
          <strong>No llms.txt:</strong> create one in a minute with the <Link href="/llms-txt-generator">free llms.txt generator</Link>.
        </li>
      </ul>

      <ScoreExplainer />
    </ToolPage>
  );
}
