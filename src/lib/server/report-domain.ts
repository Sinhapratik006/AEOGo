import "server-only";
import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { agencyDomains, type Agency, type DnsRecord } from "@/db/schema";
import { registrableDomain } from "@/lib/aeo/ranking";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { isOwnHost } from "@/lib/report-host";
import { attachDomain, customDomainsAvailable, detachDomain, getDomainConfig, VercelError } from "@/lib/vercel";
import { HttpError } from "./api";
import { usesWhiteLabel } from "./reports";

/* An agency's own domain for client reports, e.g. reports.agency.com. */

export type ReportDomain = typeof agencyDomains.$inferSelect;

/** Our name isn't in it: DNS is public, and reports are white-label. */
const PROOF_PREFIX = "_report-domain";

const invalid = (message: string) => new HttpError(400, "VALIDATION_ERROR", message, { field: "domain" });

/** Reads a hostname someone typed or pasted. Throws a message they can act on. */
export function parseReportDomain(input: string): string {
  const domain = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "");
  const labels = domain.split(".");
  const root = registrableDomain(domain);
  if (!root || domain.length > 200 || labels.some((l) => !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) {
    throw invalid("Enter a domain like reports.youragency.com.");
  }
  if (isOwnHost(domain)) throw invalid("Use a domain that belongs to your agency.");
  // A main domain can't have a CNAME record, and would take the agency's website offline.
  if (domain === root || domain === `www.${root}`) throw invalid(`Use a subdomain, like reports.${root}. Your website keeps working as it is.`);
  return domain;
}

function requireDomains(agency: Agency): void {
  if (!usesWhiteLabel(agency)) {
    throw new HttpError(403, "PLAN_REQUIRED", `Reports on your own domain are part of ${AGENCY_TIERS.agency_scale.name}.`);
  }
  if (!customDomainsAvailable()) throw new HttpError(503, "NOT_AVAILABLE", "Custom domains aren't available yet. Please try again later.");
}

/** Turns hosting errors into something the agency can act on. */
async function hosting<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    console.error("[report-domain] hosting request failed", err);
    if (err instanceof VercelError && err.status === 409) {
      throw new HttpError(409, "DOMAIN_IN_USE", "This domain is already in use by another project. Remove it there first, or choose another one.");
    }
    if (err instanceof VercelError && err.status === 400) throw invalid("Our hosting provider doesn't accept this domain. Try another one.");
    throw new HttpError(502, "HOSTING_ERROR", "We couldn't reach our hosting provider. Please try again in a few minutes.");
  }
}

export async function getReportDomain(agencyId: string): Promise<ReportDomain | null> {
  const [row] = await getDb().select().from(agencyDomains).where(eq(agencyDomains.agencyId, agencyId));
  return row ?? null;
}

/** Saves the domain and works out the DNS records. Nothing is claimed until the agency proves it controls the domain. */
export async function addReportDomain(agency: Agency, input: string): Promise<void> {
  requireDomains(agency);
  const domain = parseReportDomain(input);
  const { cname } = await hosting(getDomainConfig(domain));
  const proof = randomBytes(16).toString("hex");
  const added = await getDb()
    .insert(agencyDomains)
    .values({ agencyId: agency.id, domain, proof, records: baseRecords(domain, cname, proof) })
    .onConflictDoNothing()
    .returning({ id: agencyDomains.id });
  if (!added.length) throw new HttpError(409, "DOMAIN_EXISTS", "Remove your current domain before adding another one.");
}

function baseRecords(domain: string, cname: string, proof: string): DnsRecord[] {
  return [
    { type: "CNAME", name: domain, value: cname },
    { type: "TXT", name: `${PROOF_PREFIX}.${domain}`, value: proof },
  ];
}

async function lookupTxt(name: string): Promise<string[]> {
  try {
    return (await resolveTxt(name)).map((chunks) => chunks.join(""));
  } catch {
    return []; // No record yet, or DNS didn't answer: the agency checks again either way.
  }
}

/** Checks the DNS records and connects the domain once they're right. `message` says what's still missing. */
export async function checkReportDomain(agency: Agency, readTxt = lookupTxt): Promise<{ connected: boolean; message: string }> {
  requireDomains(agency);
  const row = await getReportDomain(agency.id);
  if (!row) throw new HttpError(404, "NOT_FOUND", "Add a domain first.");
  const db = getDb();
  const mine = eq(agencyDomains.id, row.id);

  if (!row.attached) {
    // Our hosting can't tell our customers apart, so each one proves control with a value of its own.
    if (!(await readTxt(`${PROOF_PREFIX}.${row.domain}`)).includes(row.proof)) {
      return { connected: false, message: "We can't see the TXT record yet. New records can take up to an hour to show." };
    }
    await db.transaction(async (tx) => {
      // Whoever controls the DNS now is the owner, so an earlier agency loses the domain.
      await tx.delete(agencyDomains).where(and(eq(agencyDomains.domain, row.domain), eq(agencyDomains.attached, true), ne(agencyDomains.id, row.id)));
      await tx.update(agencyDomains).set({ attached: true }).where(mine);
    });
  }

  const extra = await hosting(attachDomain(row.domain));
  const { cname, pointsToUs } = await hosting(getDomainConfig(row.domain));
  const connected = extra.length === 0 && pointsToUs;
  await db
    .update(agencyDomains)
    .set({
      records: [...baseRecords(row.domain, cname, row.proof), ...extra],
      status: connected ? "verified" : "pending",
      verifiedAt: connected ? (row.verifiedAt ?? new Date()) : null,
    })
    .where(mine);
  if (connected) return { connected, message: "Your domain is connected. The secure certificate can take a few minutes." };
  return {
    connected,
    message: extra.length
      ? "This domain is also used elsewhere on our hosting provider. Add the extra TXT record below to confirm it's yours."
      : "We can't see the CNAME record yet. New records can take up to an hour to show.",
  };
}

/** Disconnects the domain. Reports stay available on our own address. */
export async function removeReportDomain(agency: Agency): Promise<void> {
  const row = await getReportDomain(agency.id);
  if (!row) return;
  // Only a proven domain is on our hosting: others may belong to someone else.
  if (row.attached) await hosting(detachDomain(row.domain));
  await getDb().delete(agencyDomains).where(eq(agencyDomains.id, row.id));
}
