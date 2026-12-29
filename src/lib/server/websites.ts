import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { audits, websites, type Website } from "@/db/schema";
import { isUuid } from "@/lib/constants";
import { checkPublicHostname, safeFetch } from "@/lib/net/safe-fetch";
import { HttpError } from "./api";

/** Loads a website only if it belongs to the given user; otherwise a 404 (never reveal other users' ids). */
export async function getOwnedWebsite(userId: string, websiteId: string): Promise<Website> {
  if (!isUuid(websiteId)) throw new HttpError(404, "NOT_FOUND", "Website not found.");
  const [site] = await getDb()
    .select()
    .from(websites)
    .where(and(eq(websites.id, websiteId), eq(websites.userId, userId)))
    .limit(1);
  if (!site) throw new HttpError(404, "NOT_FOUND", "Website not found.");
  return site;
}

async function reachabilityProblem(url: string): Promise<string | null> {
  try {
    const res = await safeFetch(`${url}/`, { timeoutMs: 10_000, maxBytes: 256 * 1024 });
    return res.status >= 500 ? `the server responded with HTTP ${res.status}` : null;
  } catch (err) {
    return (err as Error).message;
  }
}

/** Throws unless the address points to a public website that loads. `skipLoad` accepts one that doesn't load. */
export async function assertPublicWebsite(site: { url: string; domain: string }, skipLoad: boolean): Promise<void> {
  const host = await checkPublicHostname(site.domain);
  if (!host.ok) {
    throw host.reason === "not_found"
      ? new HttpError(422, "DOMAIN_NOT_FOUND", `We couldn't find ${site.domain}. Check the spelling and try again.`, { field: "url" })
      : new HttpError(422, "DOMAIN_NOT_ALLOWED", `${site.domain} doesn't point to a public website.`, { field: "url" });
  }
  const problem = skipLoad ? null : await reachabilityProblem(site.url);
  if (problem) {
    throw new HttpError(
      422,
      "UNREACHABLE",
      `We couldn't load ${site.url} (${problem}). If your site is online, you can continue anyway.`,
      { field: "url" },
    );
  }
}

/** Throws for an agency's client website: it can't be put on a plan of its own. */
export function assertNotClientWebsite(site: Pick<Website, "agencyId" | "domain">): void {
  if (site.agencyId) {
    throw new HttpError(409, "AGENCY_CLIENT", `${site.domain} is one of your agency's client websites. Manage it on the Agency page.`, { field: "url" });
  }
}

export async function websiteStatusPayload(site: Website) {
  const [latestAudit] = await getDb()
    .select({
      id: audits.id,
      status: audits.status,
      trigger: audits.trigger,
      progress: audits.progress,
      pagesCrawled: audits.pagesCrawled,
      score: audits.score,
      error: audits.error,
      queuedAt: audits.queuedAt,
      startedAt: audits.startedAt,
      finishedAt: audits.finishedAt,
    })
    .from(audits)
    .where(eq(audits.websiteId, site.id))
    .orderBy(desc(audits.queuedAt))
    .limit(1);

  return {
    website: {
      id: site.id,
      url: site.url,
      domain: site.domain,
      plan: site.plan,
      status: site.status,
      latestScore: site.latestScore,
      lastAuditAt: site.lastAuditAt,
      nextAuditAt: site.nextAuditAt,
      nextBillingDate: site.nextBillingDate,
      cancelAtPeriodEnd: site.cancelAtPeriodEnd,
    },
    latestAudit: latestAudit ?? null,
  };
}
