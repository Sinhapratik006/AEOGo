import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
import { closeDb, getDb } from "@/db";
import { agencies, agencyCheckouts, audits, subscriptions, users, websites, type Agency } from "@/db/schema";
import { isAgencySubscription, syncAgencyPayment, syncAgencySubscription } from "@/lib/agency-billing";
import { enqueueAudit } from "@/lib/audits";
import type { SubscriptionSnapshot } from "@/lib/billing";
import { refundFailedJobs } from "@/lib/credits";

// Writes agency rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";
process.env.DODO_PRODUCT_ID_AGENCY_STARTER = "prod_starter";
process.env.DODO_PRODUCT_ID_AGENCY_GROWTH = "prod_growth";
const userIds: string[] = [];

async function newAgency(): Promise<Agency> {
  const [user] = await getDb()
    .insert(users)
    .values({ name: "Agency Test", email: `agency-${randomUUID()}@example.com` })
    .returning({ id: users.id });
  userIds.push(user.id);
  const [agency] = await getDb().insert(agencies).values({ ownerUserId: user.id, name: "Test Agency", tier: "agency_starter" }).returning();
  return agency;
}

const reload = async (id: string) => (await getDb().select().from(agencies).where(eq(agencies.id, id)))[0];

const subscription = (agency: Agency, values: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot => ({
  subscription_id: `sub_${agency.id}`,
  status: "active",
  product_id: "prod_starter",
  customer: { customer_id: `cus_${agency.id}`, email: "a@example.com" },
  metadata: { agency_id: agency.id },
  previous_billing_date: "2027-01-01T10:00:00Z",
  next_billing_date: "2027-02-01T10:00:00Z",
  ...values,
});

after(async () => {
  if (skip) return;
  if (userIds.length) {
    await getDb().delete(subscriptions).where(inArray(subscriptions.userId, userIds));
    await getDb().delete(users).where(inArray(users.id, userIds));
  }
  await closeDb();
});

test("the first payment activates the agency; unpaid updates never add credits", { skip }, async () => {
  const agency = await newAgency();
  await syncAgencySubscription(subscription(agency, { status: "pending" }), { paid: false });
  assert.equal((await reload(agency.id)).status, "pending_payment");
  await syncAgencySubscription(subscription(agency), { paid: false });
  assert.equal((await reload(agency.id)).monthlyCredits, 0);
  await Promise.all([1, 2].map(() => syncAgencySubscription(subscription(agency), { paid: true })));
  const now = await reload(agency.id);
  assert.deepEqual([now.status, now.monthlyCredits], ["active", 40]);
  assert.equal(await isAgencySubscription({ ...subscription(agency), product_id: "unknown", metadata: null }), true);
  assert.equal(await isAgencySubscription({ subscription_id: "sub_other", product_id: "prod_x", metadata: { website_id: randomUUID() } }), false);
});

test("an upgrade starts a new month with the bigger bundle, and one on the first day adds the difference", { skip }, async () => {
  const later = await newAgency();
  await syncAgencySubscription(subscription(later), { paid: true });
  await syncAgencySubscription(
    subscription(later, { product_id: "prod_growth", previous_billing_date: "2027-01-20T10:00:00Z", next_billing_date: "2027-02-20T10:00:00Z" }),
    { paid: true },
  );
  const a = await reload(later.id);
  assert.deepEqual([a.tier, a.monthlyCredits, a.periodEnd?.toISOString()], ["agency_growth", 160, "2027-02-20T10:00:00.000Z"]);

  const sameDay = await newAgency();
  await getDb().update(agencies).set({ topupCredits: 5 }).where(eq(agencies.id, sameDay.id));
  await syncAgencySubscription(subscription(sameDay), { paid: true });
  await syncAgencySubscription(subscription(sameDay, { product_id: "prod_growth", next_billing_date: "2027-02-01T10:20:00Z" }), { paid: true });
  const b = await reload(sameDay.id);
  assert.deepEqual([b.monthlyCredits, b.topupCredits], [160, 5]);
});

test("a downgrade is remembered until it takes effect at renewal", { skip }, async () => {
  const agency = await newAgency();
  const growth = subscription(agency, { product_id: "prod_growth" });
  await syncAgencySubscription(growth, { paid: true });
  await syncAgencySubscription({ ...growth, scheduled_change: { product_id: "prod_starter" } }, { paid: false });
  let now = await reload(agency.id);
  assert.deepEqual([now.tier, now.pendingTier, now.monthlyCredits], ["agency_growth", "agency_starter", 160]);
  await syncAgencySubscription(subscription(agency, { previous_billing_date: "2027-02-01T10:00:00Z", next_billing_date: "2027-03-01T10:00:00Z" }), {
    paid: true,
  });
  now = await reload(agency.id);
  assert.deepEqual([now.tier, now.pendingTier, now.monthlyCredits], ["agency_starter", null, 40]);
});

test("client websites stop and start with the agency, and waiting audits are refunded", { skip }, async () => {
  const agency = await newAgency();
  await syncAgencySubscription(subscription(agency), { paid: true });
  const domain = `${randomUUID()}.example.com`;
  const [site] = await getDb()
    .insert(websites)
    .values({ userId: agency.ownerUserId, agencyId: agency.id, url: `https://${domain}`, domain, plan: "growth", status: "active" })
    .returning();
  const auditId = await enqueueAudit(getDb(), site.id, "manual");
  const siteStatus = async () => (await getDb().select().from(websites).where(eq(websites.id, site.id)))[0].status;

  await syncAgencySubscription(subscription(agency, { status: "on_hold" }), { paid: false });
  assert.equal(await siteStatus(), "on_hold");
  assert.equal((await getDb().select().from(audits).where(eq(audits.id, auditId!)))[0].status, "cancelled");
  await refundFailedJobs(getDb());
  assert.equal((await reload(agency.id)).monthlyCredits, 40);
  await syncAgencySubscription(subscription(agency), { paid: true });
  assert.equal(await siteStatus(), "active");
});

test("a second subscription is flagged, but may replace one that ended, even on the same day", { skip }, async () => {
  const agency = await newAgency();
  const first = subscription(agency);
  const second = { ...first, subscription_id: `sub2_${agency.id}` };
  await syncAgencySubscription(first, { paid: true });
  assert.equal(await syncAgencySubscription(second, { paid: true }), null);
  assert.equal((await getDb().select().from(subscriptions).where(eq(subscriptions.id, second.subscription_id)))[0].isDuplicate, true);

  await getDb().update(agencies).set({ monthlyCredits: 3 }).where(eq(agencies.id, agency.id));
  await syncAgencySubscription({ ...first, status: "cancelled" }, { paid: false });
  await syncAgencySubscription(second, { paid: true });
  const now = await reload(agency.id);
  assert.deepEqual([now.subscriptionId, now.status, now.monthlyCredits], [second.subscription_id, "active", 40]);
  // A late notification about the old one changes nothing.
  await syncAgencySubscription({ ...first, status: "expired" }, { paid: false });
  assert.equal((await reload(agency.id)).status, "active");
});

test("a top-up adds what our checkout sold, once; other payments are left alone", { skip }, async () => {
  const agency = await newAgency();
  const id = `cks_${randomUUID()}`;
  await getDb().insert(agencyCheckouts).values({ id, agencyId: agency.id, kind: "topup", productId: "prod_credits", credits: 25 });
  const payment = { payment_id: `pay_${randomUUID()}`, checkout_session_id: id, metadata: { credit_pack: "credits_100" } };
  assert.equal(await syncAgencyPayment(payment), true);
  assert.equal(await syncAgencyPayment(payment), true);
  assert.equal((await reload(agency.id)).topupCredits, 25);
  assert.ok((await getDb().select().from(agencyCheckouts).where(eq(agencyCheckouts.id, id)))[0].completedAt);

  // Without the checkout id, the metadata our server attached is enough.
  await syncAgencyPayment({ payment_id: `pay_${randomUUID()}`, metadata: { agency_id: agency.id, credit_pack: "credits_100" } });
  assert.equal((await reload(agency.id)).topupCredits, 125);
  assert.equal(await syncAgencyPayment({ payment_id: "pay_x", checkout_session_id: "cks_website" }), false);
});
