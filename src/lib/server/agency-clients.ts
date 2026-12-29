import "server-only";
import { and, asc, desc, eq, inArray, notExists, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies, audits, githubPullRequests, websites, type Agency, type Website } from "@/db/schema";
import { AGENCY_SITE_PLAN, AGENCY_TIERS, maxClientSites, nextAgencyAuditAt } from "@/lib/agency-plans";
import { enqueueAudit } from "@/lib/audits";
import { cancelFreeSubscription } from "@/lib/billing";
import { isAutomationStatus, LIVE_SUBSCRIPTION_STATUSES, type AuditSchedule } from "@/lib/constants";
import { CreditError, refundFailedJobs } from "@/lib/credits";
import { isFreeWebsite } from "@/lib/dodo";
import { HttpError } from "./api";
import { releaseUnstartedFreeTrial } from "./free-trial";

/* An agency's client websites. */

export interface NewClient {
  url: string;
  domain: string;
  clientName: string | null;
  schedule: AuditSchedule;
}

/**
 * Adds a client website and starts its first audit. A website the owner already has moves to the
 * agency with its history, unless it's on a paid plan of its own. The agency's row is locked, so
 * simultaneous requests can't go over the plan's limit. `auditId` is null when the first audit
 * is waiting for credits or one was already running.
 */
export async function addClient(agencyId: string, client: NewClient): Promise<{ site: Website; auditId: string | null }> {
  let freeSubscriptionId: string | null = null;
  const result = await getDb().transaction(async (tx) => {
    const [agency] = await tx.select().from(agencies).where(eq(agencies.id, agencyId)).for("update");
    if (!agency || !isAutomationStatus(agency.status)) {
      throw new HttpError(409, "AGENCY_NOT_ACTIVE", "Your agency plan isn't active. Renew it to add client websites.");
    }
    const [existing] = await tx
      .select()
      .from(websites)
      .where(and(eq(websites.userId, agency.ownerUserId), eq(websites.url, client.url)))
      .for("update");
    if (existing?.agencyId) {
      throw new HttpError(409, "ALREADY_CLIENT", `${existing.domain} is already one of your client websites.`, { field: "url" });
    }
    if (existing && LIVE_SUBSCRIPTION_STATUSES.includes(existing.status) && !isFreeWebsite(existing)) {
      throw new HttpError(
        409,
        "ALREADY_SUBSCRIBED",
        `${existing.domain} has its own plan. Cancel that plan first, then add the website here once it has ended.`,
        { field: "url" },
      );
    }

    const limit = maxClientSites(agency);
    const count = await tx.$count(websites, eq(websites.agencyId, agency.id));
    if (limit !== null && count >= limit) {
      const downgrading = agency.pendingTier && limit !== AGENCY_TIERS[agency.tier].maxSites;
      throw new HttpError(
        409,
        "SITE_LIMIT",
        downgrading
          ? `You're moving to ${AGENCY_TIERS[agency.pendingTier!].name}, which covers ${limit} client websites. Stay on your current plan to add more.`
          : `${AGENCY_TIERS[agency.tier].name} covers ${limit} client websites. Upgrade your plan or remove a client to add another.`,
      );
    }

    const now = new Date();
    const values = {
      agencyId: agency.id,
      clientName: client.clientName,
      auditSchedule: client.schedule,
      plan: AGENCY_SITE_PLAN,
      status: agency.status,
      // Automatic pull requests cost credits, so the agency turns them on per client.
      githubAutoPullRequests: false,
      nextAuditAt: null,
      activatedAt: now,
      updatedAt: now,
    } satisfies Partial<typeof websites.$inferInsert>;
    let site: Website | undefined;
    if (existing) {
      if (isFreeWebsite(existing)) freeSubscriptionId = existing.subscriptionId;
      await releaseUnstartedFreeTrial(tx, agency.ownerUserId, existing.id);
      [site] = await tx
        .update(websites)
        .set({
          ...values,
          checkoutSessionId: null,
          subscriptionId: null,
          subscriptionStatus: null,
          productId: null,
          nextBillingDate: null,
          cancelAtPeriodEnd: false,
        })
        .where(eq(websites.id, existing.id))
        .returning();
    } else {
      [site] = await tx
        .insert(websites)
        .values({ ...values, userId: agency.ownerUserId, url: client.url, domain: client.domain })
        .onConflictDoNothing()
        .returning();
      if (!site) throw new HttpError(409, "CONFLICT", "This website was just added. Refresh the page.");
    }

    let auditId: string | null = null;
    try {
      auditId = await enqueueAudit(tx, site.id, "initial");
    } catch (err) {
      // Out of credits: the client is added anyway, and its audit starts once there are some.
      if (!(err instanceof CreditError)) throw err;
    }
    return { site, auditId };
  });
  if (freeSubscriptionId) await cancelFreeSubscription(freeSubscriptionId);
  return result;
}

/** Renames a client or changes how often it's audited. */
export async function updateClient(site: Website, change: { clientName?: string | null; schedule?: AuditSchedule }): Promise<void> {
  const { clientName, schedule } = change;
  await getDb()
    .update(websites)
    .set({
      ...(clientName !== undefined && { clientName }),
      ...(schedule !== undefined &&
        schedule !== site.auditSchedule && {
          auditSchedule: schedule,
          // Counted from the last audit. Without one, an audit is due right away.
          nextAuditAt: site.lastAuditAt ? nextAgencyAuditAt(schedule, site.lastAuditAt) : null,
        }),
      updatedAt: new Date(),
    })
    .where(eq(websites.id, site.id));
}

/**
 * Removes a client website with its history. Work that was paid for but hasn't started, or that
 * failed, is refunded first: the refund sweep can't find jobs once their website is gone.
 */
export async function removeClient(site: Pick<Website, "id" | "agencyId">): Promise<void> {
  if (!site.agencyId) throw new Error(`Website ${site.id} has no agency`);
  const agencyId = site.agencyId;
  await getDb().transaction(async (tx) => {
    const now = new Date();
    await tx.select({ id: agencies.id }).from(agencies).where(eq(agencies.id, agencyId)).for("update");
    await tx
      .update(audits)
      .set({ status: "cancelled", finishedAt: now, error: "Website removed" })
      .where(and(eq(audits.websiteId, site.id), eq(audits.status, "queued")));
    await tx
      .update(githubPullRequests)
      .set({ state: "failed", error: "Website removed", updatedAt: now })
      .where(and(eq(githubPullRequests.websiteId, site.id), eq(githubPullRequests.state, "queued")));
    await refundFailedJobs(tx, site.id);
    await tx.delete(websites).where(eq(websites.id, site.id));
  });
}

export type ClientRow = Website & {
  openAudit: { status: string; progress: string | null } | null;
  /** The newest finished audit failed. */
  lastFailed: boolean;
  /** Urgent issues found by the newest completed audit. Null before the first one. */
  issuesHigh: number | null;
};

/** The agency's client websites by name, each with its queued or running audit. */
export async function listClients(agencyId: string): Promise<ClientRow[]> {
  const db = getDb();
  const sites = await db.select().from(websites).where(eq(websites.agencyId, agencyId)).orderBy(asc(websites.domain));
  if (sites.length === 0) return [];
  const ids = sites.map((s) => s.id);
  /** Each website's newest audit with one of these statuses. */
  const newest = async (statuses: Array<"queued" | "running" | "completed" | "failed">) => {
    const rows = await db
      .selectDistinctOn([audits.websiteId], {
        websiteId: audits.websiteId,
        status: audits.status,
        progress: audits.progress,
        issuesHigh: audits.issuesHigh,
      })
      .from(audits)
      .where(and(inArray(audits.websiteId, ids), inArray(audits.status, statuses)))
      .orderBy(audits.websiteId, desc(audits.queuedAt));
    return new Map(rows.map((a) => [a.websiteId, a]));
  };
  const [open, finished, completed] = await Promise.all([newest(["queued", "running"]), newest(["completed", "failed"]), newest(["completed"])]);
  const label = (s: Website) => (s.clientName ?? s.domain).toLowerCase();
  return sites
    .map((s) => ({
      ...s,
      openAudit: open.get(s.id) ?? null,
      lastFailed: finished.get(s.id)?.status === "failed",
      issuesHigh: completed.get(s.id)?.issuesHigh ?? null,
    }))
    .sort((a, b) => label(a).localeCompare(label(b)));
}

/** Starts an audit for every client that isn't being audited, longest waiting first, until the credits run out. */
export async function auditAllClients(agency: Pick<Agency, "id" | "status">): Promise<{ started: number; skipped: number }> {
  if (!isAutomationStatus(agency.status)) throw new HttpError(409, "AGENCY_NOT_ACTIVE", "Your agency plan isn't active. Renew it first.");
  const db = getDb();
  const sites = await db
    .select({ id: websites.id })
    .from(websites)
    .where(
      and(
        eq(websites.agencyId, agency.id),
        notExists(db.select({ id: audits.id }).from(audits).where(and(eq(audits.websiteId, websites.id), inArray(audits.status, ["queued", "running"])))),
      ),
    )
    .orderBy(sql`${websites.lastAuditAt} nulls first`);
  let started = 0;
  for (const { id } of sites) {
    try {
      if (await enqueueAudit(db, id, "manual")) started++;
    } catch (err) {
      if (!(err instanceof CreditError)) throw err;
      if (started === 0) throw err;
      break;
    }
  }
  return { started, skipped: sites.length - started };
}

/** The agency's clients by name, to switch between them. */
export async function clientNames(agencyId: string): Promise<Array<{ id: string; name: string }>> {
  const rows = await getDb()
    .select({ id: websites.id, clientName: websites.clientName, domain: websites.domain })
    .from(websites)
    .where(eq(websites.agencyId, agencyId));
  return rows.map((r) => ({ id: r.id, name: r.clientName ?? r.domain })).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}
