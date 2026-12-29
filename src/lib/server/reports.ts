import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db";
import { agencies, agencyBranding, agencyDomains, audits, reportLinks, websites, type Agency, type Audit } from "@/db/schema";
import type { KeywordMove, TrendAudit } from "@/lib/aeo/trend";
import { buildProgressReport } from "@/lib/aeo/progress-report";
import type { ProgressReport } from "@/lib/aeo/progress";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { contrastOnWhite, isHexColor, LOGO_MAX_BYTES, logoTypeOf, MIN_ACCENT_CONTRAST } from "@/lib/branding";
import { isAutomationStatus, REPORT_PATH } from "@/lib/constants";
import { appUrl } from "@/lib/env";
import { findReportHost, hostnameOf } from "@/lib/report-host";
import { HttpError } from "./api";
import { loadKeywordMoves, loadTrends, MAX_TREND_AUDITS } from "./trends";

/* Client reports: private links, what they show, and the agency's branding on them. */

const TOKEN_RE = /^[\w-]{43}$/;
/** How precisely "last opened" is recorded, so reloading doesn't write each time. */
const VIEW_PRECISION_MS = 10 * 60_000;

const reportUrl = (token: string, domain: string | null) => `${domain ? `https://${domain}` : appUrl()}${REPORT_PATH}${token}`;

const activeLink = (websiteId: string) => and(eq(reportLinks.websiteId, websiteId), isNull(reportLinks.revokedAt));

export async function getReportLink(websiteId: string): Promise<{ url: string; lastViewedAt: Date | null } | null> {
  const [row] = await getDb()
    .select({ link: reportLinks, agency: { tier: agencies.tier, status: agencies.status }, domain: agencyDomains.domain })
    .from(reportLinks)
    .innerJoin(websites, eq(websites.id, reportLinks.websiteId))
    .innerJoin(agencies, eq(agencies.id, websites.agencyId))
    .leftJoin(agencyDomains, and(eq(agencyDomains.agencyId, agencies.id), eq(agencyDomains.status, "verified")))
    .where(activeLink(websiteId));
  if (!row) return null;
  return { url: reportUrl(row.link.token, usesWhiteLabel(row.agency) ? row.domain : null), lastViewedAt: row.link.lastViewedAt };
}

/** Creates the website's report link, or returns the one that already works. */
export async function createReportLink(websiteId: string): Promise<string> {
  await getDb()
    .insert(reportLinks)
    .values({ websiteId, token: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  const link = await getReportLink(websiteId);
  if (!link) throw new HttpError(409, "CONFLICT", "The link was just turned off. Please try again.");
  return link.url;
}

/** Turns the website's report link off for good. A new link gets a new address. */
export async function revokeReportLink(websiteId: string): Promise<void> {
  await getDb().update(reportLinks).set({ revokedAt: new Date() }).where(activeLink(websiteId));
}

/** The agency's own look, while its plan includes white label. */
export interface Branding {
  name: string;
  whiteLabel: boolean;
  accentColor: string | null;
  /** Changes with the logo, so browsers don't show an old one. Null: no logo. */
  logoVersion: number | null;
}

export function usesWhiteLabel(agency: Pick<Agency, "tier" | "status">): boolean {
  return AGENCY_TIERS[agency.tier].whiteLabel && isAutomationStatus(agency.status);
}

export async function getBranding(agency: Agency): Promise<Branding> {
  const plain = { name: agency.name, whiteLabel: false, accentColor: null, logoVersion: null };
  if (!usesWhiteLabel(agency)) return plain;
  const [row] = await getDb()
    .select({
      displayName: agencyBranding.displayName,
      accentColor: agencyBranding.accentColor,
      logoType: agencyBranding.logoType,
      updatedAt: agencyBranding.updatedAt,
    })
    .from(agencyBranding)
    .where(eq(agencyBranding.agencyId, agency.id));
  return {
    name: row?.displayName ?? agency.name,
    whiteLabel: true,
    accentColor: row?.accentColor ?? null,
    logoVersion: row?.logoType ? row.updatedAt.getTime() : null,
  };
}

/** Saves the agency's report branding. `logo`: base64 to replace it, null to remove it, undefined to keep it. */
export async function saveBranding(
  agency: Agency,
  input: { displayName: string; accentColor: string; logo?: string | null },
): Promise<void> {
  if (!usesWhiteLabel(agency)) {
    throw new HttpError(403, "PLAN_REQUIRED", `Your own branding on reports is part of ${AGENCY_TIERS.agency_scale.name}.`);
  }
  if (input.accentColor && !isHexColor(input.accentColor)) {
    throw new HttpError(400, "VALIDATION_ERROR", "Enter the color as #rrggbb.", { field: "accentColor" });
  }
  if (input.accentColor && contrastOnWhite(input.accentColor) < MIN_ACCENT_CONTRAST) {
    throw new HttpError(400, "VALIDATION_ERROR", "That color is hard to read on white. Choose a darker one.", { field: "accentColor" });
  }
  let logo: Partial<typeof agencyBranding.$inferInsert> = {};
  if (input.logo === null) logo = { logo: null, logoType: null };
  if (typeof input.logo === "string") {
    const bytes = Buffer.from(input.logo, "base64");
    const type = logoTypeOf(bytes);
    if (!type) throw new HttpError(400, "VALIDATION_ERROR", "Use a PNG, JPEG or WebP image.", { field: "logo" });
    if (bytes.length > LOGO_MAX_BYTES) {
      throw new HttpError(400, "VALIDATION_ERROR", `The logo can be up to ${LOGO_MAX_BYTES / 1024} KB.`, { field: "logo" });
    }
    logo = { logo: bytes, logoType: type };
  }
  const values = { displayName: input.displayName || null, accentColor: input.accentColor || null, updatedAt: new Date(), ...logo };
  await getDb()
    .insert(agencyBranding)
    .values({ agencyId: agency.id, ...values })
    .onConflictDoUpdate({ target: agencyBranding.agencyId, set: values });
}

/** The agency's logo as an image response, or a 404. */
export async function logoResponse(agency: Agency | null): Promise<Response> {
  const [row] =
    agency && usesWhiteLabel(agency)
      ? await getDb()
          .select({ logo: agencyBranding.logo, type: agencyBranding.logoType })
          .from(agencyBranding)
          .where(eq(agencyBranding.agencyId, agency.id))
      : [];
  if (!row?.logo || !row.type) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.logo), {
    headers: { "Content-Type": row.type, "Cache-Control": "private, max-age=86400" },
  });
}

/** The website and agency behind a working link. The report is offline while the agency's plan isn't active. */
export const findReport = cache(async (token: string) => {
  if (!TOKEN_RE.test(token)) return null;
  const [row] = await getDb()
    .select({ linkId: reportLinks.id, site: websites, agency: agencies })
    .from(reportLinks)
    .innerJoin(websites, eq(websites.id, reportLinks.websiteId))
    .innerJoin(agencies, eq(agencies.id, websites.agencyId))
    .where(and(eq(reportLinks.token, token), isNull(reportLinks.revokedAt)));
  return row && isAutomationStatus(row.agency.status) ? row : null;
});

/** `findReport` for the address the visitor opened: an agency's own domain only shows that agency's reports. */
export const findReportHere = cache(async (token: string) => {
  const report = await findReport(token);
  if (!report) return null;
  const host = await findReportHost(hostnameOf((await headers()).get("host")));
  return host && host.agencyId !== report.agency.id ? null : report;
});

export async function recordReportView(linkId: string): Promise<void> {
  const now = new Date();
  await getDb()
    .update(reportLinks)
    .set({ lastViewedAt: now })
    .where(
      and(
        eq(reportLinks.id, linkId),
        or(isNull(reportLinks.lastViewedAt), lt(reportLinks.lastViewedAt, new Date(now.getTime() - VIEW_PRECISION_MS))),
      ),
    );
}

export interface ReportData {
  latest: Audit | null;
  history: TrendAudit[];
  moves: KeywordMove[];
  /** What changed between the two latest audits. Null after the first one. */
  progress: ProgressReport | null;
}

export async function loadReportData(websiteId: string): Promise<ReportData> {
  const [recent, trends, moves] = await Promise.all([
    getDb()
      .select()
      .from(audits)
      .where(and(eq(audits.websiteId, websiteId), eq(audits.status, "completed")))
      .orderBy(desc(audits.finishedAt))
      .limit(2),
    loadTrends([websiteId], MAX_TREND_AUDITS),
    loadKeywordMoves(websiteId),
  ]);
  const [latest, previous] = recent;
  return {
    latest: latest ?? null,
    history: trends.get(websiteId) ?? [],
    moves,
    progress: latest && previous ? await buildProgressReport(previous, latest) : null,
  };
}
