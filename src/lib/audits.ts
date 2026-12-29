import type { DbOrTx } from "@/db";
import { audits } from "@/db/schema";
import type { AuditTrigger } from "./constants";
import { chargeWebsite } from "./credits";

/**
 * Queues an audit for a website. A partial unique index guarantees at most one
 * queued/running audit per website, so concurrent calls can't create duplicates.
 * Returns the new audit id, or null when an audit is already queued or running.
 * An agency's website is charged a credit for it; throws CreditError when there are none left.
 */
export async function enqueueAudit(db: DbOrTx, websiteId: string, trigger: AuditTrigger): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [audit] = await tx
      .insert(audits)
      .values({ websiteId, trigger, status: "queued" })
      .onConflictDoNothing()
      .returning({ id: audits.id });
    if (!audit) return null;
    await chargeWebsite(tx, websiteId, "audit", audit.id);
    return audit.id;
  });
}
