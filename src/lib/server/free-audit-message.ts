// No "server-only" import: the audit worker (plain Node) imports this module.
import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "../../db";
import { appSettings, messages, users } from "../../db/schema";
import {
  FREE_AUDIT_MESSAGE_KEY,
  fillPlaceholders,
  parseFreeAuditMessage,
  type FreeAuditMessage,
} from "../free-audit-message";

export async function getFreeAuditMessage(): Promise<FreeAuditMessage & { updatedBy: string | null }> {
  const [row] = await getDb()
    .select({ value: appSettings.value, updatedBy: appSettings.updatedBy })
    .from(appSettings)
    .where(eq(appSettings.key, FREE_AUDIT_MESSAGE_KEY));
  return { ...parseFreeAuditMessage(row?.value), updatedBy: row?.updatedBy ?? null };
}

export async function saveFreeAuditMessage(adminId: string, message: FreeAuditMessage): Promise<void> {
  const now = new Date();
  await getDb()
    .insert(appSettings)
    .values({ key: FREE_AUDIT_MESSAGE_KEY, value: message, updatedBy: adminId, updatedAt: now })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: message, updatedBy: adminId, updatedAt: now } });
}

/** The admin the message comes from: whoever last edited it, else the longest-standing admin. */
async function senderId(updatedBy: string | null): Promise<string | null> {
  const db = getDb();
  if (updatedBy) {
    const [admin] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, updatedBy), eq(users.isAdmin, true)));
    if (admin) return admin.id;
  }
  const [first] = await db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true)).orderBy(asc(users.createdAt)).limit(1);
  return first?.id ?? null;
}

/**
 * Sends the automatic admin message after a user's first free audit, at most once per account.
 * The claim is a conditional UPDATE, so concurrent audits can't both send it. Admins never get it.
 */
export async function sendFreeAuditMessage(userId: string, domain: string): Promise<boolean> {
  const config = await getFreeAuditMessage();
  if (!config.enabled) return false;
  const db = getDb();
  return db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ freeAuditMessageSentAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.freeAuditMessageSentAt), eq(users.isAdmin, false)))
      .returning({ name: users.name });
    if (!user) return false;
    const values = { name: user.name.trim().split(/\s+/)[0] || "there", domain };
    await tx.insert(messages).values({
      batchId: randomUUID(),
      userId,
      senderId: await senderId(config.updatedBy),
      subject: fillPlaceholders(config.subject, values).slice(0, 150),
      body: fillPlaceholders(config.body, values).slice(0, 5000),
    });
    return true;
  });
}
