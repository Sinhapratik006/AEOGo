import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { type DbOrTx } from "@/db";
import { users, websites } from "@/db/schema";
import { HttpError } from "./api";

/** API error code returned when a user tries to claim a second free trial. */
export const FREE_TRIAL_USED_CODE = "FREE_TRIAL_USED";
/** Message shown to users who already used the lifetime free trial. */
export const FREE_TRIAL_USED_MESSAGE =
  "You have already used your free trial. Please choose a paid plan to continue.";

/**
 * Atomically marks the user's lifetime free trial as used. The UPDATE only
 * matches while `free_trial_used` is false, so concurrent claims serialize on
 * the users row and exactly one wins — later calls see zero rows. Call inside a
 * transaction together with the website insert so a failed insert rolls the
 * claim back and a burned claim never exists without a website.
 *
 * Returns true when this call performed the claim; false when the trial was
 * already used.
 */
export async function claimFreeTrial(db: DbOrTx, userId: string): Promise<boolean> {
  const [row] = await db
    .update(users)
    .set({ freeTrialUsed: true, updatedAt: new Date() })
    .where(and(eq(users.id, userId), eq(users.freeTrialUsed, false)))
    .returning({ id: users.id });
  return row !== undefined;
}

/**
 * Finds the user's Free website whose checkout was never completed. Their trial is
 * claimed but unused, so they may finish it or start over with another address.
 */
export async function findUnstartedFreeWebsite(db: DbOrTx, userId: string): Promise<{ id: string; url: string } | undefined> {
  const [site] = await db
    .select({ id: websites.id, url: websites.url })
    .from(websites)
    .where(
      and(
        eq(websites.userId, userId),
        eq(websites.plan, "free"),
        inArray(websites.status, ["pending_payment", "payment_failed"]),
        isNull(websites.activatedAt),
        isNull(websites.lastAuditAt),
      ),
    )
    .limit(1);
  return site;
}

/** Gives the trial back when a Free website is dropped before its checkout was completed. */
export async function releaseUnstartedFreeTrial(db: DbOrTx, userId: string, websiteId: string): Promise<void> {
  if ((await findUnstartedFreeWebsite(db, userId))?.id !== websiteId) return;
  await db.update(users).set({ freeTrialUsed: false, updatedAt: new Date() }).where(eq(users.id, userId));
}

/** Reads the user's free-trial flag without writing. */
export async function isFreeTrialUsed(db: DbOrTx, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ freeTrialUsed: users.freeTrialUsed })
    .from(users)
    .where(eq(users.id, userId));
  return row?.freeTrialUsed ?? false;
}

/** Throws the user-facing error when the free trial is already used. */
export function assertFreeTrialAvailable(used: boolean): void {
  if (used) throw new HttpError(409, FREE_TRIAL_USED_CODE, FREE_TRIAL_USED_MESSAGE);
}
