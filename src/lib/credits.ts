import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, type DbOrTx, type Transaction } from "@/db";
import { agencies, creditLedger, websites, type Agency, type CreditLedgerKind } from "@/db/schema";
import { AGENCY_TIERS, CREDIT_COSTS, splitCost, type CreditAction } from "./agency-plans";
import { isAutomationStatus, type AgencyTierId } from "./constants";

/*
 * Agency credits. Every change locks the agency's row, updates its balances and writes one ledger
 * row in the same transaction, so balances always match the ledger and can't be spent twice.
 * Ledger keys are unique: repeating a grant, refund or top-up changes nothing.
 */

/** Thrown when an agency can't pay for an action. The surrounding transaction rolls back. */
export class CreditError extends Error {
  constructor(
    readonly code: "INSUFFICIENT_CREDITS" | "AGENCY_NOT_ACTIVE",
    message: string,
    readonly extra: { needed?: number; balance?: number } = {},
  ) {
    super(message);
    this.name = "CreditError";
  }
}

const DAY_MS = 86_400_000;
const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

async function lockAgency(tx: Transaction, agencyId: string): Promise<Agency> {
  const [agency] = await tx.select().from(agencies).where(eq(agencies.id, agencyId)).for("update");
  if (!agency) throw new Error(`Agency ${agencyId} not found`);
  return agency;
}

async function ledgerEntry(tx: Transaction, key: string) {
  const [row] = await tx.select().from(creditLedger).where(eq(creditLedger.idempotencyKey, key));
  return row;
}

/** Changes a locked agency's balances and records why. Returns the agency as it is afterwards. */
async function move(
  tx: Transaction,
  agency: Agency,
  entry: {
    kind: CreditLedgerKind;
    key: string;
    monthly?: number;
    topup?: number;
    websiteId?: string | null;
    auditId?: string | null;
    pullRequestId?: string | null;
  },
  set: Partial<typeof agencies.$inferInsert> = {},
): Promise<Agency> {
  const monthlyDelta = entry.monthly ?? 0;
  const topupDelta = entry.topup ?? 0;
  const [next] = await tx
    .update(agencies)
    .set({
      ...set,
      monthlyCredits: agency.monthlyCredits + monthlyDelta,
      topupCredits: agency.topupCredits + topupDelta,
      updatedAt: new Date(),
    })
    .where(eq(agencies.id, agency.id))
    .returning();
  await tx.insert(creditLedger).values({
    agencyId: agency.id,
    kind: entry.kind,
    idempotencyKey: entry.key,
    monthlyDelta,
    topupDelta,
    balanceAfter: next.monthlyCredits + next.topupCredits,
    websiteId: entry.websiteId,
    auditId: entry.auditId,
    pullRequestId: entry.pullRequestId,
  });
  return next;
}

/**
 * Charges the website's agency for an action. Does nothing for websites that aren't an agency's.
 * Call it in the transaction that queues the work, so neither can happen without the other.
 */
export async function chargeWebsite(tx: Transaction, websiteId: string, action: CreditAction, jobId: string): Promise<void> {
  const [site] = await tx.select({ agencyId: websites.agencyId }).from(websites).where(eq(websites.id, websiteId));
  if (!site?.agencyId) return;
  const agency = await lockAgency(tx, site.agencyId);
  if (!isAutomationStatus(agency.status)) {
    throw new CreditError("AGENCY_NOT_ACTIVE", "Your agency plan isn't active. Renew it to continue.");
  }
  const cost = CREDIT_COSTS[action];
  const balance = agency.monthlyCredits + agency.topupCredits;
  const parts = splitCost(cost, agency.monthlyCredits, agency.topupCredits);
  if (!parts) {
    throw new CreditError("INSUFFICIENT_CREDITS", `You need ${credits(cost)} and have ${balance}. Top up to continue.`, {
      needed: cost,
      balance,
    });
  }
  await move(tx, agency, {
    kind: action,
    key: `${action}:${jobId}`,
    monthly: -parts.monthly,
    topup: -parts.topup,
    websiteId,
    auditId: action === "audit" ? jobId : null,
    pullRequestId: action === "pull_request" ? jobId : null,
  });
}

/** Gives a charge back to the balances it came from, once. Returns false when there was nothing to refund. */
export async function refundCharge(db: DbOrTx, action: CreditAction, jobId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const charge = await ledgerEntry(tx, `${action}:${jobId}`);
    if (!charge) return false;
    const agency = await lockAgency(tx, charge.agencyId);
    const key = `refund:${charge.idempotencyKey}`;
    if (await ledgerEntry(tx, key)) return false;
    await move(tx, agency, {
      kind: "refund",
      key,
      monthly: -charge.monthlyDelta,
      topup: -charge.topupDelta,
      websiteId: charge.websiteId,
      auditId: charge.auditId,
      pullRequestId: charge.pullRequestId,
    });
    return true;
  });
}

/**
 * Refunds every charged job that ended without a result: audits that failed or were cancelled, and
 * pull requests that failed or had nothing to change. The worker runs this about once a minute, so
 * it also covers jobs that ended in a crash. `websiteId` limits it to one website. Returns how many
 * were refunded.
 */
export async function refundFailedJobs(db: DbOrTx, websiteId?: string): Promise<number> {
  const due = await db.execute<{ action: CreditAction; job_id: string }>(sql`
    select c.kind as action, coalesce(c.audit_id, c.pull_request_id) as job_id
    from credit_ledger c
    left join audits a on a.id = c.audit_id
    left join github_pull_requests p on p.id = c.pull_request_id
    where c.kind in ('audit', 'pull_request')
      and c.created_at > now() - interval '30 days'
      ${websiteId ? sql`and c.website_id = ${websiteId}` : sql``}
      and (a.status in ('failed', 'cancelled') or p.state in ('failed', 'empty'))
      and not exists (select 1 from credit_ledger r where r.idempotency_key = 'refund:' || c.idempotency_key)
  `);
  let refunded = 0;
  for (const row of due.rows) if (await refundCharge(db, row.action, row.job_id)) refunded++;
  return refunded;
}

/** Charges for an AI page fix, writes it, and refunds the charge if writing fails. */
export async function withPageFixCharge<T>(websiteId: string, write: () => Promise<T>): Promise<T> {
  const db = getDb();
  const id = randomUUID();
  await db.transaction((tx) => chargeWebsite(tx, websiteId, "page_fix", id));
  try {
    return await write();
  } catch (err) {
    await refundCharge(db, "page_fix", id).catch((e) => console.error(`[credits] could not refund page fix ${id}`, e));
    throw err;
  }
}

/**
 * Brings monthly credits in line with a paid billing period. Call it only for a period that has
 * been paid for. A period is known by its end: renewals and upgrades both move it.
 * - A new period: what's left expires and the tier's full bundle is granted.
 * - The same period (or an upgrade within a day of its start): a bigger tier adds the difference,
 *   once. Nothing is taken away.
 * - An older period (a late or repeated notification): ignored.
 */
export async function syncMonthlyCredits(
  db: DbOrTx,
  agencyId: string,
  paid: { subscriptionId: string; tier: AgencyTierId; periodStart: Date; periodEnd: Date },
): Promise<void> {
  await db.transaction(async (tx) => {
    let agency = await lockAgency(tx, agencyId);
    const moved = paid.periodEnd.getTime() - (agency.periodEnd?.getTime() ?? -Infinity);
    if (moved < -DAY_MS) return;
    const bundle = AGENCY_TIERS[paid.tier].monthlyCredits;
    const period = `${paid.subscriptionId}:${paid.periodEnd.toISOString()}`;

    if (moved <= DAY_MS) {
      const extra = bundle - agency.periodCreditsGranted;
      if (extra <= 0) return;
      await move(
        tx,
        agency,
        { kind: "monthly_grant", key: `upgrade:${period}:${paid.tier}`, monthly: extra },
        { periodCreditsGranted: bundle, creditsOutNotifiedAt: null },
      );
      return;
    }

    if (agency.monthlyCredits > 0) {
      agency = await move(tx, agency, { kind: "monthly_expiry", key: `expiry:${period}`, monthly: -agency.monthlyCredits });
    }
    await move(
      tx,
      agency,
      { kind: "monthly_grant", key: `grant:${period}`, monthly: bundle },
      { periodStart: paid.periodStart, periodEnd: paid.periodEnd, periodCreditsGranted: bundle, creditsOutNotifiedAt: null },
    );
  });
}

/** Adds a paid top-up, once per payment. */
export async function addTopup(db: DbOrTx, agencyId: string, amount: number, paymentId: string): Promise<boolean> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Invalid top-up of ${amount} credits`);
  return db.transaction(async (tx) => {
    const agency = await lockAgency(tx, agencyId);
    const key = `topup:${paymentId}`;
    if (await ledgerEntry(tx, key)) return false;
    await move(tx, agency, { kind: "topup", key, topup: amount }, { creditsOutNotifiedAt: null });
    return true;
  });
}

/** Takes a refunded top-up back, once, as far as it hasn't been spent. */
export async function reverseTopup(db: DbOrTx, paymentId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const topup = await ledgerEntry(tx, `topup:${paymentId}`);
    if (!topup) return false;
    const agency = await lockAgency(tx, topup.agencyId);
    const key = `topup_reversal:${paymentId}`;
    if (await ledgerEntry(tx, key)) return false;
    await move(tx, agency, { kind: "topup_reversal", key, topup: -Math.min(topup.topupDelta, agency.topupCredits) });
    return true;
  });
}
