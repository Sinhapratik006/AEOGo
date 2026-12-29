import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
import { closeDb, getDb } from "@/db";
import { agencies, audits, creditLedger, githubPullRequests, users, websites, type Agency, type Website } from "@/db/schema";
import { scheduleAgencyAudits } from "@/lib/agency-audits";
import { AGENCY_SITE_PLAN, AGENCY_TIERS, CREDIT_PACKS, nextAgencyAuditAt, splitCost } from "@/lib/agency-plans";
import { enqueueAudit } from "@/lib/audits";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { addTopup, CreditError, refundCharge, refundFailedJobs, reverseTopup, syncMonthlyCredits, withPageFixCharge } from "@/lib/credits";
import { queuePullRequest } from "@/lib/server/github-pr";

// Writes agency rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";
const DAY = 86_400_000;
const userIds: string[] = [];

async function newAgency(values: Partial<typeof agencies.$inferInsert> = {}): Promise<Agency> {
  const [user] = await getDb()
    .insert(users)
    .values({ name: "Credit Test", email: `credits-${randomUUID()}@example.com` })
    .returning({ id: users.id });
  userIds.push(user.id);
  const [agency] = await getDb()
    .insert(agencies)
    .values({ ownerUserId: user.id, name: "Test Agency", tier: "agency_starter", status: "active", ...values })
    .returning();
  return agency;
}

async function newClient(agency: Agency, values: Partial<typeof websites.$inferInsert> = {}): Promise<Website> {
  const domain = `${randomUUID()}.example.com`;
  const [site] = await getDb()
    .insert(websites)
    .values({
      userId: agency.ownerUserId,
      agencyId: agency.id,
      url: `https://${domain}`,
      domain,
      plan: AGENCY_SITE_PLAN,
      status: "active",
      nextAuditAt: new Date(Date.now() + DAY),
      ...values,
    })
    .returning();
  return site;
}

async function balances(id: string): Promise<[monthly: number, topup: number]> {
  const [a] = await getDb().select().from(agencies).where(eq(agencies.id, id));
  return [a.monthlyCredits, a.topupCredits];
}

const auditsOf = (siteId: string) => getDb().select().from(audits).where(eq(audits.websiteId, siteId));
const isCreditError = (code: string) => (err: unknown) => err instanceof CreditError && err.code === code;

after(async () => {
  if (skip) return;
  if (userIds.length) await getDb().delete(users).where(inArray(users.id, userIds));
  await closeDb();
});

test("monthly credits are spent before top-ups, and a cost is never split short", () => {
  assert.deepEqual(splitCost(3, 5, 5), { monthly: 3, topup: 0 });
  assert.deepEqual(splitCost(3, 1, 5), { monthly: 1, topup: 2 });
  assert.equal(splitCost(3, 1, 1), null);
});

test("top-ups cost more per credit than any agency plan", () => {
  const dearestPlan = Math.max(...AGENCY_TIER_IDS.map((id) => AGENCY_TIERS[id].priceMonthly / AGENCY_TIERS[id].monthlyCredits));
  for (const pack of Object.values(CREDIT_PACKS)) assert.ok(pack.price / pack.credits > dearestPlan);
});

test("client audit schedules", () => {
  const from = new Date("2027-01-01T00:00:00Z");
  assert.equal(nextAgencyAuditAt("off", from), null);
  assert.equal(nextAgencyAuditAt("weekly", from)?.toISOString(), "2027-01-08T00:00:00.000Z");
  assert.equal(nextAgencyAuditAt("monthly", from)?.toISOString(), "2027-01-31T00:00:00.000Z");
});

test("an audit costs one credit, and a second click isn't charged", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 5 });
  const site = await newClient(agency);
  assert.ok(await enqueueAudit(getDb(), site.id, "manual"));
  assert.equal(await enqueueAudit(getDb(), site.id, "manual"), null);
  assert.deepEqual(await balances(agency.id), [4, 0]);
});

test("without credits nothing is queued", { skip }, async () => {
  const agency = await newAgency();
  const site = await newClient(agency);
  await assert.rejects(enqueueAudit(getDb(), site.id, "manual"), isCreditError("INSUFFICIENT_CREDITS"));
  assert.equal((await auditsOf(site.id)).length, 0);
});

test("a lapsed agency can't spend the credits it has left", { skip }, async () => {
  const agency = await newAgency({ topupCredits: 10, status: "cancelled" });
  const site = await newClient(agency);
  await assert.rejects(enqueueAudit(getDb(), site.id, "manual"), isCreditError("AGENCY_NOT_ACTIVE"));
  assert.deepEqual(await balances(agency.id), [0, 10]);
});

test("websites without an agency aren't charged", { skip }, async () => {
  const agency = await newAgency();
  const site = await newClient(agency, { agencyId: null });
  assert.ok(await enqueueAudit(getDb(), site.id, "manual"));
});

test("simultaneous audits can't spend the same credit", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 2, topupCredits: 1 });
  const sites = await Promise.all(Array.from({ length: 8 }, () => newClient(agency)));
  const results = await Promise.allSettled(sites.map((s) => enqueueAudit(getDb(), s.id, "manual")));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 3);
  assert.ok(results.every((r) => r.status === "fulfilled" || isCreditError("INSUFFICIENT_CREDITS")(r.reason)));
  assert.deepEqual(await balances(agency.id), [0, 0]);
  const queued = (await Promise.all(sites.map((s) => auditsOf(s.id)))).flat();
  assert.equal(queued.length, 3);
});

test("pull requests cost three credits and use both balances", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 1, topupCredits: 4 });
  const site = await newClient(agency, { githubRepo: "owner/repo" });
  await queuePullRequest(site);
  assert.deepEqual(await balances(agency.id), [0, 2]);
  await assert.rejects(queuePullRequest(site), isCreditError("INSUFFICIENT_CREDITS"));
  const jobs = await getDb().select().from(githubPullRequests).where(eq(githubPullRequests.websiteId, site.id));
  assert.equal(jobs.length, 1);
});

test("jobs without a result are refunded once, to the balance they came from", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 2, topupCredits: 3 });
  const [failed, done, repo] = [await newClient(agency), await newClient(agency), await newClient(agency, { githubRepo: "owner/repo" })];
  const failedId = await enqueueAudit(getDb(), failed.id, "manual");
  const doneId = await enqueueAudit(getDb(), done.id, "manual");
  const pr = await queuePullRequest(repo);
  assert.deepEqual(await balances(agency.id), [0, 0]);

  await refundFailedJobs(getDb());
  assert.deepEqual(await balances(agency.id), [0, 0], "queued jobs aren't refunded");

  await getDb().update(audits).set({ status: "failed" }).where(eq(audits.id, failedId!));
  await getDb().update(audits).set({ status: "completed" }).where(eq(audits.id, doneId!));
  await getDb().update(githubPullRequests).set({ state: "empty" }).where(eq(githubPullRequests.id, pr.id));
  await Promise.all([refundFailedJobs(getDb()), refundFailedJobs(getDb())]);
  await refundFailedJobs(getDb());
  assert.deepEqual(await balances(agency.id), [1, 3]);
});

test("an AI page fix is only paid for when it's written", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 1 });
  const site = await newClient(agency);
  await assert.rejects(withPageFixCharge(site.id, () => Promise.reject(new Error("AI is down"))), /AI is down/);
  assert.deepEqual(await balances(agency.id), [1, 0]);
  assert.equal(await withPageFixCharge(site.id, async () => "fix"), "fix");
  assert.deepEqual(await balances(agency.id), [0, 0]);
  let called = false;
  await assert.rejects(withPageFixCharge(site.id, async () => void (called = true)), isCreditError("INSUFFICIENT_CREDITS"));
  assert.equal(called, false);
});

test("a paid period resets monthly credits once and keeps top-ups", { skip }, async () => {
  const agency = await newAgency({ topupCredits: 7 });
  const site = await newClient(agency);
  const subscriptionId = `sub_${randomUUID()}`;
  const period = (month: number) => ({
    subscriptionId,
    tier: "agency_starter" as const,
    periodStart: new Date(Date.UTC(2027, month, 1)),
    periodEnd: new Date(Date.UTC(2027, month + 1, 1)),
  });
  // Dodo repeats notifications, sometimes at the same moment.
  await Promise.all([1, 2, 3].map(() => syncMonthlyCredits(getDb(), agency.id, period(0))));
  assert.deepEqual(await balances(agency.id), [40, 7]);
  await enqueueAudit(getDb(), site.id, "manual");
  await syncMonthlyCredits(getDb(), agency.id, period(0));
  assert.deepEqual(await balances(agency.id), [39, 7], "a repeat doesn't refill");
  await syncMonthlyCredits(getDb(), agency.id, period(1));
  assert.deepEqual(await balances(agency.id), [40, 7], "unused credits don't add up");
  await syncMonthlyCredits(getDb(), agency.id, period(0));
  assert.deepEqual(await balances(agency.id), [40, 7], "a late notification is ignored");

  const rows = await getDb().select().from(creditLedger).where(eq(creditLedger.agencyId, agency.id)).orderBy(creditLedger.id);
  assert.deepEqual(rows.map((r) => [r.kind, r.monthlyDelta, r.balanceAfter]), [
    ["monthly_grant", 40, 47],
    ["audit", -1, 46],
    ["monthly_expiry", -39, 7],
    ["monthly_grant", 40, 47],
  ]);
});

test("an upgrade adds the difference once, however often the tier changes", { skip }, async () => {
  const agency = await newAgency();
  const paid = { subscriptionId: `sub_${randomUUID()}`, periodStart: new Date("2027-01-01"), periodEnd: new Date("2027-02-01") };
  for (const tier of ["agency_starter", "agency_growth", "agency_starter", "agency_growth"] as const) {
    await syncMonthlyCredits(getDb(), agency.id, { ...paid, tier });
  }
  assert.deepEqual(await balances(agency.id), [160, 0]);
});

test("a top-up counts once per payment, and a refund takes back only what's left", { skip }, async () => {
  const agency = await newAgency();
  const site = await newClient(agency);
  const payment = `pay_${randomUUID()}`;
  await Promise.all([addTopup(getDb(), agency.id, 25, payment), addTopup(getDb(), agency.id, 25, payment)]);
  assert.deepEqual(await balances(agency.id), [0, 25]);
  await enqueueAudit(getDb(), site.id, "manual");
  assert.equal(await reverseTopup(getDb(), payment), true);
  assert.equal(await reverseTopup(getDb(), payment), false);
  assert.deepEqual(await balances(agency.id), [0, 0]);
  await assert.rejects(addTopup(getDb(), agency.id, -5, "x"), /Invalid top-up/);
  assert.equal(await refundCharge(getDb(), "audit", randomUUID()), false);
});

test("scheduled client audits stop when credits run out and resume after a top-up", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 1 });
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const newer = await newClient(agency, { nextAuditAt: ago(1) });
  const older = await newClient(agency, { nextAuditAt: ago(2) });
  const off = await newClient(agency, { nextAuditAt: null, auditSchedule: "off" });
  const notDue = await newClient(agency);
  const counts = async () => Promise.all([older, newer, off, notDue].map(async (s) => (await auditsOf(s.id)).length));
  const notified = async () => (await getDb().select().from(agencies).where(eq(agencies.id, agency.id)))[0].creditsOutNotifiedAt;

  await scheduleAgencyAudits(getDb());
  assert.deepEqual(await counts(), [1, 0, 0, 0], "the longest waiting goes first");
  const first = await notified();
  assert.ok(first, "the owner is told");
  await scheduleAgencyAudits(getDb());
  assert.deepEqual(await notified(), first, "but only once");

  await addTopup(getDb(), agency.id, 25, `pay_${randomUUID()}`);
  await scheduleAgencyAudits(getDb());
  assert.deepEqual(await counts(), [1, 1, 0, 0]);
  assert.deepEqual(await balances(agency.id), [0, 24]);
});

test("an agency can't be deleted while it has client websites", { skip }, async () => {
  const agency = await newAgency();
  await newClient(agency);
  await assert.rejects(getDb().delete(agencies).where(eq(agencies.id, agency.id)));
});
