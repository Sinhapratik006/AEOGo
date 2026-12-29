import { and, count, eq, gt, inArray, isNull, lte, max, min } from "drizzle-orm";
import type { Database } from "@/db";
import { audits, repoCommits, websites } from "@/db/schema";
import { enqueueAudit } from "./audits";
import { AUTOMATION_STATUSES } from "./constants";
import { CreditError } from "./credits";
import { PLANS } from "./plans";

/** Commits wait at most this long, even when new ones keep arriving. */
const MAX_WAIT_MS = 60 * 60_000;

/**
 * Queues one audit for each website whose pushed commits have had time to deploy. Commits pushed
 * close together share an audit. Over the plan's daily limit they wait and share a later one.
 * Returns how many audits were queued.
 */
export async function scheduleCommitAudits(db: Database, now = new Date()): Promise<number> {
  const waiting = await db
    .select({
      websiteId: websites.id,
      plan: websites.plan,
      deployMinutes: websites.repoDeployMinutes,
      first: min(repoCommits.createdAt),
      last: max(repoCommits.createdAt),
    })
    .from(repoCommits)
    .innerJoin(websites, eq(websites.id, repoCommits.websiteId))
    .where(and(isNull(repoCommits.auditId), inArray(websites.status, [...AUTOMATION_STATUSES])))
    .groupBy(websites.id);

  let queued = 0;
  for (const site of waiting) {
    if (!site.first || !site.last) continue;
    const deployed = new Date(now.getTime() - site.deployMinutes * 60_000);
    if (site.last > deployed && now.getTime() - site.first.getTime() < MAX_WAIT_MS) continue;

    const [{ recent }] = await db
      .select({ recent: count() })
      .from(audits)
      .where(
        and(
          eq(audits.websiteId, site.websiteId),
          eq(audits.trigger, "commit"),
          gt(audits.queuedAt, new Date(now.getTime() - 24 * 3_600_000)),
        ),
      );
    if (recent >= PLANS[site.plan].commitAuditsPerDay) continue;

    const auditId = await db.transaction(async (tx) => {
      const id = await enqueueAudit(tx, site.websiteId, "commit");
      // Null: another audit is open. It may have read the old pages, so the commits wait for their own.
      if (!id) return null;
      await tx
        .update(repoCommits)
        .set({ auditId: id })
        .where(and(eq(repoCommits.websiteId, site.websiteId), isNull(repoCommits.auditId), lte(repoCommits.createdAt, deployed)));
      return id;
    }).catch((err: unknown) => {
      // An agency without credits: the commits wait until it has some.
      if (err instanceof CreditError) return null;
      throw err;
    });
    if (auditId) queued++;
  }
  return queued;
}
