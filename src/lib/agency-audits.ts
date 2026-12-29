import { eq, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { users } from "@/db/schema";
import { CREDIT_COSTS } from "./agency-plans";
import { enqueueAudit } from "./audits";
import { AUTOMATION_STATUSES } from "./constants";
import { CreditError } from "./credits";
import { creditsUsedUpEmail, sendEmailSafely } from "./email";

const statuses = sql.join(AUTOMATION_STATUSES.map((s) => sql`${s}`), sql`, `);

/** Client websites whose scheduled audit is due, on an active agency plan. */
const due = sql`
  w.audit_schedule <> 'off' and w.status in (${statuses}) and g.status in (${statuses})
  and (w.next_audit_at is null or w.next_audit_at <= now())
  and not exists (select 1 from audits a where a.website_id = w.id and a.status in ('queued', 'running'))
`;

/**
 * Queues the client audits that are due, longest waiting first, while each agency has credits.
 * Websites without credits stay due and are picked up once credits return.
 */
export async function scheduleAgencyAudits(db: Database): Promise<number> {
  const sites = await db.execute<{ id: string }>(sql`
    select w.id from websites w join agencies g on g.id = w.agency_id
    where ${due} and g.monthly_credits + g.topup_credits >= ${CREDIT_COSTS.audit}
    order by w.next_audit_at nulls first
    limit 200
  `);
  let queued = 0;
  for (const { id } of sites.rows) {
    try {
      if (await enqueueAudit(db, id, "scheduled")) queued++;
    } catch (err) {
      // An earlier website in this list used the last credit.
      if (!(err instanceof CreditError)) throw err;
    }
  }
  await notifyCreditsUsedUp(db);
  return queued;
}

/** Emails agencies whose due audits are waiting for credits, once until they get new credits. */
async function notifyCreditsUsedUp(db: Database): Promise<void> {
  const out = await db.execute<{ owner_user_id: string }>(sql`
    update agencies g set credits_out_notified_at = now()
    where g.credits_out_notified_at is null
      and g.monthly_credits + g.topup_credits < ${CREDIT_COSTS.audit}
      and exists (select 1 from websites w where w.agency_id = g.id and ${due})
    returning g.owner_user_id
  `);
  for (const row of out.rows) {
    const [owner] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, row.owner_user_id));
    if (owner) await sendEmailSafely(creditsUsedUpEmail(owner.email, owner.name));
  }
}
