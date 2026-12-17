import type { Metadata } from "next";
import { ProsePage } from "@/components/marketing/prose-page";

export const metadata: Metadata = {
  title: "About CrawlSiteBot",
  description: "Information about CrawlSiteBot, the crawler that audits websites for CrawlSite.si customers.",
};

export default function BotPage() {
  return (
    <ProsePage title="About CrawlSiteBot">
      <p>
        CrawlSiteBot is the crawler behind CrawlSite.si. It visits a website only after the site&apos;s owner (or someone they
        authorized) subscribes to CrawlSite.si and adds that website to their account.
      </p>
      <h2>How it identifies itself</h2>
      <p>
        Requests use a user agent containing <code>CrawlSiteBot/1.0</code> and a link to this page.
      </p>
      <h2>How it behaves</h2>
      <ul>
        <li>It only fetches public pages, robots.txt, sitemaps and llms.txt. It never submits forms or logs in.</li>
        <li>Requests are spaced out (and slowed further if robots.txt sets a crawl-delay for CrawlSiteBot).</li>
        <li>Each audit is limited to the page allowance of the customer&apos;s plan.</li>
        <li>It stops after repeated errors, so it never hammers a struggling server.</li>
        <li>
          Once per audit it requests the homepage four more times using the user agents of GPTBot, OAI-SearchBot,
          ClaudeBot and PerplexityBot. This is how it tells the site owner whether their firewall or CDN blocks AI
          crawlers. These requests come from our servers, not from OpenAI, Anthropic or Perplexity.
        </li>
      </ul>
      <h2>Questions or concerns</h2>
      <p>
        If you believe CrawlSiteBot is crawling your site without your authorization, contact us with your domain and we
        will investigate and stop it.
      </p>
    </ProsePage>
  );
}
