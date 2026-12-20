import Link from "next/link";
import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/about");

export default function AboutPage() {
  return (
    <ProsePage title="About CrawlSite.si" path="/about">
      <p>
        CrawlSite.si helps website owners get found in classic search results and in AI answers. It audits a website for
        Google and for AI engines such as ChatGPT, Perplexity, Claude and Gemini, writes suggested fixes, and checks again
        automatically.
      </p>
      <h2>Why three scores</h2>
      <p>
        Search rankings, direct AI answers and AI citations depend on different things. Every audit scores them
        separately: SEO covers crawling, indexing and on-page basics, AEO covers whether AI assistants can reach your
        site and pull an answer from it, and GEO covers whether your content is trustworthy enough to cite.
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
