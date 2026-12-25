import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { audits, pages } from "@/db/schema";
import { analyzePage } from "@/lib/aeo/analyze";
import type { PageContext } from "@/lib/aeo/search-answers";
import { safeFetch } from "@/lib/net/safe-fetch";

/** Search Console and the crawler can disagree on a trailing slash. */
export function urlVariants(url: string): string[] {
  const bare = url.replace(/\/+$/, "");
  return [...new Set([url, bare, `${bare}/`])];
}

/**
 * A page's title, description and text: from the website's latest completed audit when it crawled
 * the page, otherwise fetched live (pages past the plan's crawl limit are common).
 */
export async function pageContext(websiteId: string, url: string): Promise<PageContext> {
  const db = getDb();
  const [latest] = await db
    .select({ id: audits.id })
    .from(audits)
    .where(and(eq(audits.websiteId, websiteId), eq(audits.status, "completed")))
    .orderBy(desc(audits.queuedAt))
    .limit(1);
  if (latest) {
    const [row] = await db
      .select({ url: pages.url, title: pages.title, description: pages.description, text: pages.textExcerpt })
      .from(pages)
      .where(and(eq(pages.auditId, latest.id), inArray(pages.url, urlVariants(url))))
      .limit(1);
    if (row?.text) return row;
  }
  try {
    const res = await safeFetch(url, { timeoutMs: 15_000, maxBytes: 2 * 1024 * 1024 });
    if (res.status >= 400 || !res.contentType.includes("html")) throw new Error(`HTTP ${res.status}`);
    const { record } = analyzePage({ url: res.url, status: res.status, html: res.text(), headers: res.headers });
    return { url, title: record.title || null, description: record.description || null, text: record.textExcerpt || null };
  } catch {
    return { url, title: null, description: null, text: null };
  }
}
