import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
import { closeDb, getDb } from "@/db";
import { agencies, audits, creditLedger, githubPullRequests, users, websites, type Agency } from "@/db/schema";
import { maxClientSites } from "@/lib/agency-plans";
import { syncSubscription } from "@/lib/billing";
import { queuePullRequest } from "@/lib/server/github-pr";
import { addClient, auditAllClients, listClients, removeClient, updateClient } from "@/lib/server/agency-clients";
import { setWebsitePlan } from "@/lib/server/admin-plans";
import { HttpError } from "@/lib/server/api";
import { loadTrends } from "@/lib/server/trends";
import { trendOf } from "@/lib/aeo/trend";

// Writes agency rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";
const userIds: string[] = [];

async function newAgency(values: Partial<typeof agencies.$inferInsert> = {}): Promise<Agency> {
  const [user] = await getDb()
    .insert(users)
    .values({ name: "Client Test", email: `clients-${randomUUID()}@example.com` })
    .returning({ id: users.id });
  userIds.push(user.id);
  const [agency] = await getDb()
    .insert(agencies)
    .values({ ownerUserId: user.id, name: "Test Agency", tier: "agency_starter", status: "active", monthlyCredits: 10, ...values })
    .returning();
  return agency;
}

const client = (domain = `${randomUUID()}.example.com`) => ({
  url: `https://${domain}`,
  domain,
  clientName: "Acme" as string | null,
  schedule: "weekly" as const,
});
const reload = async (id: string) => (await getDb().select().from(websites).where(eq(websites.id, id)))[0];
const credits = async (id: string) => (await getDb().select().from(agencies).where(eq(agencies.id, id)))[0].monthlyCredits;
const isHttpError = (code: string) => (err: unknown) => err instanceof HttpError && err.code === code;

after(async () => {
  if (skip) return;
  if (userIds.length) {
    await getDb().delete(websites).where(inArray(websites.userId, userIds));
    await getDb().delete(users).where(inArray(users.id, userIds));
  }
  await closeDb();
});

test("a smaller plan that starts at the renewal already limits client websites", () => {
  assert.equal(maxClientSites({ tier: "agency_starter", pendingTier: null }), 5);
  assert.equal(maxClientSites({ tier: "agency_scale", pendingTier: null }), null);
  assert.equal(maxClientSites({ tier: "agency_scale", pendingTier: "agency_growth" }), 20);
});

test("adding a client starts its first audit for one credit", { skip }, async () => {
  const agency = await newAgency();
  const { site, auditId } = await addClient(agency.id, client());
  assert.ok(auditId);
  assert.deepEqual([site.status, site.plan, site.clientName, site.githubAutoPullRequests], ["active", "growth", "Acme", false]);
  assert.equal(await credits(agency.id), 9);
  await assert.rejects(addClient(agency.id, client(site.domain)), isHttpError("ALREADY_CLIENT"));
  const [row] = await listClients(agency.id);
  assert.equal(row.openAudit?.status, "queued");
});

test("a client can be added without credits, and an inactive agency can't add any", { skip }, async () => {
  const broke = await newAgency({ monthlyCredits: 0 });
  const { site, auditId } = await addClient(broke.id, client());
  assert.equal(auditId, null);
  assert.equal(await getDb().$count(audits, eq(audits.websiteId, site.id)), 0);
  const ended = await newAgency({ status: "cancelled" });
  await assert.rejects(addClient(ended.id, client()), isHttpError("AGENCY_NOT_ACTIVE"));
});

test("simultaneous requests can't go over the plan's limit", { skip }, async () => {
  const agency = await newAgency();
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => addClient(agency.id, client())));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 5);
  assert.ok(results.every((r) => r.status === "fulfilled" || isHttpError("SITE_LIMIT")(r.reason)));
  assert.equal(await credits(agency.id), 5);
});

test("the owner's own website moves to the agency unless it has a paid plan", { skip }, async () => {
  const agency = await newAgency();
  const own = client();
  const values = { userId: agency.ownerUserId, url: own.url, domain: own.domain, status: "active", latestScore: 70 } as const;
  const [site] = await getDb().insert(websites).values({ ...values, plan: "starter" }).returning();
  await assert.rejects(addClient(agency.id, own), isHttpError("ALREADY_SUBSCRIBED"));

  await getDb().update(websites).set({ status: "expired", subscriptionId: "sub_old", subscriptionStatus: "expired" }).where(eq(websites.id, site.id));
  const moved = (await addClient(agency.id, own)).site;
  assert.deepEqual([moved.id, moved.agencyId, moved.subscriptionId, moved.latestScore], [site.id, agency.id, null, 70]);

  // A late message about the old subscription, or an admin override, no longer controls it.
  const subscriptionId = `sub_${randomUUID()}`;
  await syncSubscription(
    { subscription_id: subscriptionId, status: "expired", product_id: "prod_x", customer: { customer_id: "cus_x", email: "a@example.com" }, metadata: { website_id: site.id } },
    { trustedWebsiteId: site.id },
  );
  assert.equal(await setWebsitePlan(site.id, "pro"), false);
  const after = await reload(site.id);
  assert.deepEqual([after.status, after.plan, after.subscriptionId], ["active", "growth", null]);
});

test("removing a client refunds work that hasn't started, and only that", { skip }, async () => {
  const agency = await newAgency();
  const { site: queued } = await addClient(agency.id, client());
  const [withRepo] = await getDb().update(websites).set({ githubRepo: "a/b" }).where(eq(websites.id, queued.id)).returning();
  await queuePullRequest(withRepo);
  assert.equal(await credits(agency.id), 6);
  await removeClient(queued);
  assert.equal(await credits(agency.id), 10);
  assert.equal(await reload(queued.id), undefined);
  assert.equal(await getDb().$count(githubPullRequests, eq(githubPullRequests.websiteId, queued.id)), 0);

  const { site: started, auditId } = await addClient(agency.id, client());
  await getDb().update(audits).set({ status: "running" }).where(eq(audits.id, auditId!));
  await removeClient(started);
  assert.equal(await credits(agency.id), 9);
  // The history outlives the websites.
  assert.equal(await getDb().$count(creditLedger, eq(creditLedger.agencyId, agency.id)), 5);
});

test("a new schedule counts from the last audit", { skip }, async () => {
  const agency = await newAgency();
  const { site } = await addClient(agency.id, client());
  const lastAuditAt = new Date("2027-01-01T00:00:00Z");
  await updateClient({ ...site, lastAuditAt }, { schedule: "monthly" });
  assert.equal((await reload(site.id)).nextAuditAt?.toISOString(), "2027-01-31T00:00:00.000Z");
  await updateClient({ ...site, lastAuditAt }, { schedule: "off", clientName: null });
  const off = await reload(site.id);
  assert.deepEqual([off.nextAuditAt, off.auditSchedule, off.clientName], [null, "off", null]);
});

test("trends read scores and AI answers from the stored reports", { skip }, async () => {
  const agency = await newAgency();
  const { site, auditId } = await addClient(agency.id, client());
  const questions = (cited: number, names: string[]) => names.map((question) => ({ question, cited: cited > 0, runs: 4, citedRuns: cited }));
  const row = (n: number, visibility: object, visibilityScore: number | null, score: number) => ({
    websiteId: site.id,
    trigger: "scheduled" as const,
    status: "completed" as const,
    finishedAt: new Date(Date.UTC(2027, 0, n)),
    visibility: visibility as never,
    visibilityScore,
    score,
  });
  await getDb().insert(audits).values([
    row(1, { questions: questions(4, ["Other"]) }, 90, 40),
    row(8, { questions: questions(1, ["One?", "Two?"]) }, 30, 50),
    row(15, { questions: [...questions(3, ["two?", "one?"]), { question: "Two?", cited: true, error: "timeout" }] }, 60, 55),
    row(22, { status: "failed" }, null, 60),
  ]);
  await getDb().update(audits).set({ status: "failed" }).where(eq(audits.id, auditId!));
  const list = (await loadTrends([site.id], 10)).get(site.id)!;
  assert.deepEqual(list.map((a) => [a.cited, a.answers]), [[4, 4], [2, 8], [6, 8], [0, 0]]);
  assert.deepEqual([trendOf(list, "visibility").change, trendOf(list, "aeo").change], [30, 20]);
  assert.equal((await loadTrends([site.id], 2)).get(site.id)!.length, 2);
});

test("auditing all clients skips running ones and stops when credits run out", { skip }, async () => {
  const agency = await newAgency({ monthlyCredits: 6 });
  const sites = [];
  for (let i = 0; i < 4; i++) sites.push((await addClient(agency.id, client())).site); // Each first audit costs a credit.
  const finish = (id: string, status: "completed" | "failed", issuesHigh = 0) =>
    getDb().update(audits).set({ status, issuesHigh, finishedAt: new Date() }).where(eq(audits.websiteId, id));
  await finish(sites[0].id, "completed", 3);
  await finish(sites[1].id, "failed");
  await finish(sites[2].id, "completed");
  const rows = new Map((await listClients(agency.id)).map((c) => [c.id, c]));
  assert.deepEqual([rows.get(sites[0].id)?.lastFailed, rows.get(sites[0].id)?.issuesHigh], [false, 3]);
  assert.deepEqual([rows.get(sites[1].id)?.lastFailed, rows.get(sites[1].id)?.issuesHigh], [true, null]);
  assert.equal(rows.get(sites[3].id)?.openAudit?.status, "queued");

  assert.deepEqual(await auditAllClients(agency), { started: 2, skipped: 1 });
  assert.equal(await credits(agency.id), 0);
  await assert.rejects(auditAllClients(agency), (err: Error) => err.name === "CreditError");
  await assert.rejects(auditAllClients({ ...agency, status: "cancelled" }), isHttpError("AGENCY_NOT_ACTIVE"));
});
