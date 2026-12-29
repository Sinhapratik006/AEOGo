import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, afterEach, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
process.env.APP_URL = "https://www.crawlsite.si";
process.env.VERCEL_API_TOKEN = "test-token";
process.env.VERCEL_PROJECT_ID = "prj_test";
import { closeDb, getDb } from "@/db";
import { agencies, users, type Agency } from "@/db/schema";
import { findReportHost, hostnameOf, isOwnHost } from "@/lib/report-host";
import { addClient } from "@/lib/server/agency-clients";
import { HttpError } from "@/lib/server/api";
import { addReportDomain, checkReportDomain, getReportDomain, parseReportDomain, removeReportDomain } from "@/lib/server/report-domain";
import { createReportLink, getReportLink } from "@/lib/server/reports";

// Writes agency rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";
const userIds: string[] = [];
const realFetch = globalThis.fetch;

/** Stands in for Vercel: remembers the project's domains and whether each points at us. */
function fakeVercel(options: { usedElsewhere?: boolean } = {}) {
  const state = { attached: new Set<string>(), pointing: new Set<string>(), calls: [] as string[], conflict: false, down: false, txtDone: false };
  globalThis.fetch = (async (input: URL, init?: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.host, "api.vercel.com");
    const method = init?.method ?? "GET";
    state.calls.push(`${method} ${url.pathname}`);
    const reply = (status: number, body: unknown) => Response.json(body, { status });
    if (state.down) return reply(500, {});
    const config = url.pathname.match(/^\/v6\/domains\/(.+)\/config$/);
    if (config) return reply(200, { misconfigured: !state.pointing.has(config[1]), recommendedCNAME: [{ rank: 2, value: "old.example.net." }, { rank: 1, value: "abc.vercel-dns-017.com." }] });
    const domainOf = (name: string) => ({
      verified: !options.usedElsewhere || state.txtDone,
      verification: [{ type: "TXT", domain: "_vercel.x.com", value: "vc-domain-verify=1", reason: "pending" }],
      name,
    });
    if (url.pathname === "/v10/projects/prj_test/domains") {
      if (state.conflict) return reply(409, { error: { code: "domain_already_in_use", message: "in use" } });
      const { name } = JSON.parse(String(init?.body));
      state.attached.add(name);
      return reply(200, domainOf(name));
    }
    const [, name, verify] = url.pathname.match(/^\/v9\/projects\/prj_test\/domains\/([^/]+)(\/verify)?$/)!;
    if (!state.attached.has(name)) return reply(404, { error: { code: "not_found", message: "none" } });
    if (verify && !state.txtDone) return reply(400, { error: { code: "missing_txt_record", message: "missing" } });
    if (method === "DELETE") state.attached.delete(name);
    return reply(200, domainOf(name));
  }) as typeof fetch;
  return state;
}

async function newAgency(tier: Agency["tier"] = "agency_scale"): Promise<Agency> {
  const [user] = await getDb().insert(users).values({ name: "Domain Test", email: `domains-${randomUUID()}@example.com` }).returning({ id: users.id });
  userIds.push(user.id);
  const [agency] = await getDb().insert(agencies).values({ ownerUserId: user.id, name: "Test Agency", tier, status: "active" }).returning();
  return agency;
}

const newDomain = () => `reports.${randomUUID().slice(0, 13)}.com`;
const code = (expected: string) => (err: unknown) => err instanceof HttpError && err.code === expected;
/** DNS with this agency's proof in it. */
const dnsOf = async (agency: Agency) => {
  const row = await getReportDomain(agency.id);
  return async (name: string) => (name === `_report-domain.${row!.domain}` ? ["other", row!.proof] : []);
};

afterEach(() => {
  globalThis.fetch = realFetch;
});
after(async () => {
  if (skip) return;
  if (userIds.length) await getDb().delete(users).where(inArray(users.id, userIds));
  await closeDb();
});

test("report domains must be a subdomain of the agency's own website", () => {
  assert.equal(parseReportDomain(" https://Reports.Agency.co.uk/path?x "), "reports.agency.co.uk");
  for (const bad of ["", "agency", "agency.com", "www.agency.com", "agency.co.uk", "a_b.agency.com", "-a.agency.com", "1.2.3.4", "reports.agency.com:80", "*.agency.com"]) {
    assert.throws(() => parseReportDomain(bad), code("VALIDATION_ERROR"), bad);
  }
  for (const ours of ["reports.crawlsite.si", "app.www.crawlsite.si", "x.vercel.app"]) assert.throws(() => parseReportDomain(ours), code("VALIDATION_ERROR"), ours);
});

test("our own addresses are never treated as an agency's", () => {
  for (const own of ["crawlsite.si", "www.crawlsite.si", "aeogo-git-main.vercel.app", "localhost", "192.168.1.6", "[::1]", ""]) assert.ok(isOwnHost(own), own);
  for (const other of ["reports.agency.com", "notcrawlsite.si", "crawlsite.si.evil.com"]) assert.ok(!isOwnHost(other), other);
  assert.equal(hostnameOf("Reports.Agency.com:3000"), "reports.agency.com");
});

test("a domain connects step by step, and report links then use it", { skip }, async () => {
  const vercel = fakeVercel();
  const agency = await newAgency();
  const domain = newDomain();
  const { site } = await addClient(agency.id, { url: `https://${randomUUID()}.example.com`, domain: "client.example.com", clientName: null, schedule: "off" });
  const before = await createReportLink(site.id);
  assert.ok(before.startsWith("https://www.crawlsite.si/r/"));

  await addReportDomain(agency, domain);
  await assert.rejects(addReportDomain(agency, newDomain()), code("DOMAIN_EXISTS"));
  assert.deepEqual((await getReportDomain(agency.id))!.records[0], { type: "CNAME", name: domain, value: "abc.vercel-dns-017.com" });

  // Without proof, nothing is added to our hosting and the domain serves nothing.
  assert.equal((await checkReportDomain(agency, async () => ["wrong"])).connected, false);
  assert.equal(vercel.attached.size, 0);
  assert.equal(await findReportHost(domain), null);

  assert.match((await checkReportDomain(agency, await dnsOf(agency))).message, /CNAME/);
  assert.ok(vercel.attached.has(domain));
  assert.equal((await getReportLink(site.id))!.url, before);

  vercel.pointing.add(domain);
  assert.equal((await checkReportDomain(agency, async () => [])).connected, true);
  assert.equal((await findReportHost(domain))?.agencyId, agency.id);
  assert.equal((await getReportLink(site.id))!.url, before.replace("www.crawlsite.si", domain));

  // Links go back to our address without white label.
  await getDb().update(agencies).set({ tier: "agency_growth" }).where(eq(agencies.id, agency.id));
  assert.equal((await getReportLink(site.id))!.url, before);

  await removeReportDomain(agency);
  assert.equal(vercel.attached.size, 0);
  assert.equal(await findReportHost(domain), null);
});

test("a domain used in another hosting account needs that account's record too", { skip }, async () => {
  const vercel = fakeVercel({ usedElsewhere: true });
  const agency = await newAgency();
  const domain = newDomain();
  await addReportDomain(agency, domain);
  vercel.pointing.add(domain);
  assert.match((await checkReportDomain(agency, await dnsOf(agency))).message, /extra TXT/);
  assert.equal((await getReportDomain(agency.id))!.records.length, 3);
  vercel.txtDone = true;
  assert.equal((await checkReportDomain(agency)).connected, true);
  assert.equal((await getReportDomain(agency.id))!.records.length, 2);
});

test("only the agency that controls the DNS gets the domain", { skip }, async () => {
  const vercel = fakeVercel();
  const [first, second] = await Promise.all([newAgency(), newAgency()]);
  const domain = newDomain();
  vercel.pointing.add(domain);
  await addReportDomain(first, domain);
  await checkReportDomain(first, await dnsOf(first));

  await addReportDomain(second, domain);
  assert.equal((await checkReportDomain(second, await dnsOf(first))).connected, false);
  assert.equal((await findReportHost(domain))?.agencyId, first.id);
  // Removing an unproven domain must not disconnect the real owner.
  await removeReportDomain(second);
  assert.ok(vercel.attached.has(domain));

  await addReportDomain(second, domain);
  assert.equal((await checkReportDomain(second, await dnsOf(second))).connected, true);
  assert.equal((await findReportHost(domain))?.agencyId, second.id);
  assert.equal(await getReportDomain(first.id), null);
});

test("hosting problems and smaller plans give clear errors", { skip }, async () => {
  const vercel = fakeVercel();
  await assert.rejects(addReportDomain(await newAgency("agency_growth"), newDomain()), code("PLAN_REQUIRED"));
  const agency = await newAgency();
  await addReportDomain(agency, newDomain());
  const dns = await dnsOf(agency);
  vercel.conflict = true;
  await assert.rejects(checkReportDomain(agency, dns), code("DOMAIN_IN_USE"));
  vercel.conflict = false;
  vercel.down = true;
  await assert.rejects(removeReportDomain(agency), code("HOSTING_ERROR"));
  assert.ok(await getReportDomain(agency.id), "kept, so it can be removed later");
  vercel.down = false;
  vercel.pointing.add((await getReportDomain(agency.id))!.domain);
  assert.equal((await checkReportDomain(agency, dns)).connected, true);
});
