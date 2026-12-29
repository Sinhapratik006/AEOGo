import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies, agencyDomains } from "@/db/schema";
import type { AgencyTierId } from "./constants";
import { appUrl } from "./env";

/* Which address a request came in on: ours, or an agency's own report domain. Also used by the proxy. */

/** The lowercase hostname in a Host header, without the port. */
export function hostnameOf(host: string | null): string {
  return (host ?? "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

/** Whether a hostname is certainly ours, so it can't be an agency's. */
export function isOwnHost(hostname: string): boolean {
  const own = new URL(appUrl()).hostname.replace(/^www\./, "");
  return (
    hostname === own ||
    hostname.endsWith(`.${own}`) ||
    hostname === "vercel.app" ||
    hostname.endsWith(".vercel.app") ||
    // Local names and IP addresses.
    !hostname.includes(".") ||
    /^[\d.]+$/.test(hostname) ||
    hostname.startsWith("[")
  );
}

/** The agency whose reports live on this hostname. Null: not an agency's domain. */
export async function findReportHost(hostname: string): Promise<{ agencyId: string; tier: AgencyTierId } | null> {
  if (isOwnHost(hostname)) return null;
  const [row] = await getDb()
    .select({ agencyId: agencies.id, tier: agencies.tier })
    .from(agencyDomains)
    .innerJoin(agencies, eq(agencies.id, agencyDomains.agencyId))
    .where(and(eq(agencyDomains.domain, hostname), eq(agencyDomains.attached, true)));
  return row ?? null;
}
