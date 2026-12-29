import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { loadEnv } from "../scripts/load-env";
loadEnv();
import { closeDb, getDb } from "@/db";
import { agencies, reportLinks, users, type Agency } from "@/db/schema";
import { contrastOnWhite, isHexColor, LOGO_MAX_BYTES, logoTypeOf } from "@/lib/branding";
import { addClient } from "@/lib/server/agency-clients";
import { HttpError } from "@/lib/server/api";
import { createReportLink, findReport, getBranding, getReportLink, logoResponse, recordReportView, revokeReportLink, saveBranding } from "@/lib/server/reports";

// Writes agency rows, so it only runs against a local throwaway database.
const skip = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "") ? false : "needs a local DATABASE_URL";
const userIds: string[] = [];
const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n", "latin1"), Buffer.from("rest")]);

async function newAgency(tier: Agency["tier"]): Promise<Agency> {
  const [user] = await getDb()
    .insert(users)
    .values({ name: "Report Test", email: `reports-${randomUUID()}@example.com` })
    .returning({ id: users.id });
  userIds.push(user.id);
  const [agency] = await getDb()
    .insert(agencies)
    .values({ ownerUserId: user.id, name: "Test Agency", tier, status: "active" })
    .returning();
  return agency;
}

async function newClient(agency: Agency) {
  const domain = `${randomUUID()}.example.com`;
  return (await addClient(agency.id, { url: `https://${domain}`, domain, clientName: null, schedule: "off" })).site;
}

const tokenOf = (url: string) => url.split("/").pop()!;
const setStatus = (id: string, status: Agency["status"]) => getDb().update(agencies).set({ status }).where(eq(agencies.id, id));
const rejects = (field: string) => (err: unknown) => err instanceof HttpError && err.extra.field === field;

after(async () => {
  if (skip) return;
  if (userIds.length) await getDb().delete(users).where(inArray(users.id, userIds));
  await closeDb();
});

test("logos are recognized by their content, not their name", () => {
  assert.equal(logoTypeOf(PNG), "image/png");
  assert.equal(logoTypeOf(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(logoTypeOf(Buffer.from("RIFF1234WEBPVP8 ", "latin1")), "image/webp");
  assert.equal(logoTypeOf(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(logoTypeOf(Buffer.alloc(0)), null);
});

test("accent colors", () => {
  assert.ok(isHexColor("#2563EB") && !isHexColor("red") && !isHexColor("#fff;}"));
  assert.equal(Math.round(contrastOnWhite("#000000")), 21);
  assert.equal(Math.round(contrastOnWhite("#ffffff")), 1);
});

test("a client has one working link, and turning it off is final", { skip }, async () => {
  const site = await newClient(await newAgency("agency_starter"));
  const urls = await Promise.all([1, 2, 3].map(() => createReportLink(site.id)));
  assert.equal(new Set(urls).size, 1);
  const token = tokenOf(urls[0]);
  assert.equal((await findReport(token))?.site.id, site.id);

  await revokeReportLink(site.id);
  assert.equal(await findReport(token), null);
  assert.equal(await getReportLink(site.id), null);
  const next = tokenOf(await createReportLink(site.id));
  assert.notEqual(next, token);
  assert.equal(await findReport(token), null);
  assert.ok(await findReport(next));
  assert.equal(await findReport("not-a-token"), null);
  assert.equal(await findReport("a".repeat(43)), null);
});

test("reports go offline with the agency's plan and return with it", { skip }, async () => {
  const agency = await newAgency("agency_starter");
  const token = tokenOf(await createReportLink((await newClient(agency)).id));
  await setStatus(agency.id, "expired");
  assert.equal(await findReport(token), null);
  await setStatus(agency.id, "active");
  assert.ok(await findReport(token));
});

test("a view is recorded at most every ten minutes", { skip }, async () => {
  const site = await newClient(await newAgency("agency_starter"));
  const { linkId } = (await findReport(tokenOf(await createReportLink(site.id))))!;
  await recordReportView(linkId);
  const first = (await getReportLink(site.id))!.lastViewedAt!;
  await recordReportView(linkId);
  assert.deepEqual((await getReportLink(site.id))!.lastViewedAt, first);
  await getDb().update(reportLinks).set({ lastViewedAt: new Date(first.getTime() - 3_600_000) }).where(eq(reportLinks.id, linkId));
  await recordReportView(linkId);
  assert.ok((await getReportLink(site.id))!.lastViewedAt! >= first);
});

test("branding is for white-label plans, and stops with them", { skip }, async () => {
  const small = await newAgency("agency_growth");
  await assert.rejects(saveBranding(small, { displayName: "X", accentColor: "" }), (e) => e instanceof HttpError && e.code === "PLAN_REQUIRED");

  const agency = await newAgency("agency_scale");
  const input = { displayName: "Studio", accentColor: "#0f766e" };
  await saveBranding(agency, { ...input, logo: PNG.toString("base64") });
  await saveBranding(agency, input); // Keeps the logo.
  const branding = await getBranding(agency);
  assert.deepEqual([branding.name, branding.whiteLabel, branding.accentColor], ["Studio", true, "#0f766e"]);
  assert.ok(branding.logoVersion);
  const res = await logoResponse(agency);
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);

  const downgraded = { ...agency, tier: "agency_growth" as const };
  assert.deepEqual(await getBranding(downgraded), { name: "Test Agency", whiteLabel: false, accentColor: null, logoVersion: null });
  assert.equal((await logoResponse(downgraded)).status, 404);

  await saveBranding(agency, { ...input, logo: null });
  assert.equal((await getBranding(agency)).logoVersion, null);
});

test("bad branding is refused", { skip }, async () => {
  const agency = await newAgency("agency_scale");
  const save = (accentColor: string, logo?: Buffer) => saveBranding(agency, { displayName: "", accentColor, logo: logo?.toString("base64") });
  await assert.rejects(save("#ffff00"), rejects("accentColor"));
  await assert.rejects(save("blue"), rejects("accentColor"));
  await assert.rejects(save("", Buffer.from("<svg></svg>")), rejects("logo"));
  await assert.rejects(save("", Buffer.concat([PNG, Buffer.alloc(LOGO_MAX_BYTES)])), rejects("logo"));
  assert.equal((await getBranding(agency)).name, "Test Agency");
});
