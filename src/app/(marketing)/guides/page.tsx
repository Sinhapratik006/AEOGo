import Link from "next/link";
import { ProsePage } from "@/components/marketing/prose-page";
import { GUIDE_PATHS } from "@/lib/guides";
import { pageMetadata } from "@/lib/page-metadata";
import { sitePage } from "@/lib/site-pages";
import { TOOL_LINKS } from "@/lib/tool-links";

export const metadata = pageMetadata("/guides");

export default function GuidesPage() {
  return (
    <ProsePage title="AEO, SEO & GEO Guides" path="/guides">
      <p>
        Plain-English guides to getting found on Google and cited by AI assistants such as ChatGPT, Perplexity, Claude,
        Gemini and Google AI Overviews. Every claim links to its source, whether that&apos;s published research or the
        search engines&apos; own documentation, so you can check it yourself.
      </p>
      <h2>Guides</h2>
      <ul>
        {GUIDE_PATHS.map((path) => {
          const page = sitePage(path);
          return (
            <li key={path}>
              <Link href={path}>{page.title}</Link>: {page.description}
            </li>
          );
        })}
      </ul>
      <h2>Free tools that go with them</h2>
      <p>Each guide links to a free check that runs on any website, with no account needed:</p>
      <ul>
        {TOOL_LINKS.map((tool) => (
          <li key={tool.href}>
            <Link href={tool.href}>{tool.label}</Link>: {tool.blurb}
          </li>
        ))}
      </ul>
    </ProsePage>
  );
}
