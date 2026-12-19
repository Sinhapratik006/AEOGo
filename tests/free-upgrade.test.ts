import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
import { closeDb, getDb } from "@/db";
import { subscriptions, users, websites, type Website } from "@/db/schema";
import { joinSharedSubscription, syncSubscription } from "@/lib/billing";
import type { PlanId } from "@/lib/constants";

// Writes billing rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";

const userIds: string[] = [];

async function newUser(): Promise<string> {
  const [user] = await getDb()
    .insert(users)
    .values({ name: "Upgrade Test", email: `upgrade-${randomUUID()}@example.com` })
    .returning({ id: users.id });
  userIds.push(user.id);
  return user.id;
}

async function newSite(userId: string, values: Partial<typeof websites.$inferInsert> = {}): Promise<Website> {
  const domain = `${randomUUID()}.example.com`;
  const [site] = await getDb()
    .insert(websites)
    .values({ userId, url: `https://${domain}`, domain, plan: "free", status: "active", ...values })
    .returning();
  return site;
}

async function reload(id: string): Promise<Website> {
  const [site] = await getDb().select().from(websites).where(eq(websites.id, id));
  return site;
}

const subscription = (site: Website, status: string, plan: PlanId = "growth") => ({
  subscription_id: `sub_${site.id}`,
  status,
  product_id: `unknown_${plan}`,
  customer: { customer_id: `cus_${site.id}`, email: "a@example.com" },
  metadata: { website_id: site.id, user_id: site.userId, plan },
});

after(async () => {
  if (skip) return;
  for (const id of userIds) {
    await getDb().delete(subscriptions).where(eq(subscriptions.userId, id));
    await getDb().delete(users).where(eq(users.id, id));
  }
  await closeDb();
});

test("an unpaid upgrade never takes a free website offline", { skip }, async () => {
  const site = await newSite(await newUser());
  for (const status of ["pending", "failed", "expired"]) {
    const result = await syncSubscription(subscription(site, status));
    const now = await reload(site.id);
    assert.deepEqual([now.plan, now.status, now.subscriptionId], ["free", "active", null], status);
    assert.equal(result.activatedNow, false);
    assert.equal(result.duplicate, false);
  }
});

test("a paid upgrade switches the plan once and schedules a new audit", { skip }, async () => {
  const site = await newSite(await newUser(), { lastAuditAt: new Date(), nextAuditAt: new Date(Date.now() + 5 * 864e5) });
  await syncSubscription(subscription(site, "pending"));
  assert.equal((await syncSubscription(subscription(site, "active"))).activatedNow, true);
  const paid = await reload(site.id);
  assert.deepEqual([paid.plan, paid.status, paid.subscriptionId], ["growth", "active", `sub_${site.id}`]);
  assert.ok(paid.nextAuditAt && paid.nextAuditAt <= new Date());
  assert.equal((await syncSubscription(subscription(site, "active"))).activatedNow, false, "a repeated event changes nothing");

  await syncSubscription(subscription(site, "cancelled"));
  assert.equal((await reload(site.id)).status, "cancelled", "ending the paid plan still applies");
});

test("a free website can fill a spare slot of a plan the customer already pays for", { skip }, async () => {
  const userId = await newUser();
  const paid = await newSite(userId, { status: "pending_payment", plan: "growth" });
  await syncSubscription(subscription(paid, "active"));
  const free = await newSite(userId);
  assert.equal(await getDb().transaction((tx) => joinSharedSubscription(tx, free.id, "growth")), true);
  assert.equal((await reload(free.id)).plan, "growth");
  const third = await newSite(userId);
  assert.equal(await getDb().transaction((tx) => joinSharedSubscription(tx, third.id, "growth")), false, "growth covers two");
  assert.equal((await reload(third.id)).plan, "free");
});
