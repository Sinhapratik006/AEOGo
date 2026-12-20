import { appUrl } from "@/lib/env";
import { SITE_PAGES } from "@/lib/site-pages";

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function GET() {
  const base = appUrl();
  const items = SITE_PAGES.map((page) => {
    const url = escapeXml(`${base}${page.path}`);
    return `    <item>
      <title>${escapeXml(page.title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <description>${escapeXml(page.description)}</description>
    </item>`;
  }).join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>CrawlSite.si</title>
    <link>${escapeXml(base)}/</link>
    <atom:link href="${escapeXml(base)}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${escapeXml(SITE_PAGES[0].description)}</description>
    <language>en</language>
${items}
  </channel>
</rss>
`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
