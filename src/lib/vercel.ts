import type { DnsRecord } from "@/db/schema";

/* The part of Vercel's API that adds agencies' report domains to our project. */

/** Whether agencies can connect a domain. VERCEL_PROJECT_ID is set by Vercel itself on deployments. */
export function customDomainsAvailable(): boolean {
  return Boolean(process.env.VERCEL_API_TOKEN && process.env.VERCEL_PROJECT_ID);
}

export class VercelError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "VercelError";
  }
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, options: { query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  const url = new URL(path, "https://api.vercel.com");
  for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value);
  if (process.env.VERCEL_TEAM_ID) url.searchParams.set("teamId", process.env.VERCEL_TEAM_ID);
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${process.env.VERCEL_API_TOKEN}`, ...(options.body ? { "Content-Type": "application/json" } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  if (!res.ok) throw new VercelError(res.status, data?.error?.code ?? "unknown", data?.error?.message ?? `HTTP ${res.status}`);
  return data as T;
}

const project = () => encodeURIComponent(process.env.VERCEL_PROJECT_ID ?? "");
const domainPath = (domain: string) => `/v9/projects/${project()}/domains/${encodeURIComponent(domain)}`;

interface ProjectDomain {
  verified: boolean;
  verification?: Array<{ type: string; domain: string; value: string }>;
}

async function getProjectDomain(domain: string): Promise<ProjectDomain | null> {
  try {
    return await call<ProjectDomain>("GET", domainPath(domain));
  } catch (err) {
    if (err instanceof VercelError && err.status === 404) return null;
    throw err;
  }
}

/**
 * Adds the domain to our project if it isn't there yet. Returns the TXT records Vercel still wants,
 * which happens when the domain is in use in another Vercel account.
 */
export async function attachDomain(domain: string): Promise<DnsRecord[]> {
  let current = (await getProjectDomain(domain)) ?? (await call<ProjectDomain>("POST", `/v10/projects/${project()}/domains`, { body: { name: domain } }));
  if (!current.verified) {
    try {
      current = await call<ProjectDomain>("POST", `${domainPath(domain)}/verify`);
    } catch (err) {
      // 400: the records aren't there yet.
      if (!(err instanceof VercelError && err.status === 400)) throw err;
    }
  }
  if (current.verified) return [];
  return (current.verification ?? []).filter((v) => v.type === "TXT").map((v) => ({ type: "TXT", name: v.domain, value: v.value }));
}

/** Removes the domain from our project. Fine when it's already gone. */
export async function detachDomain(domain: string): Promise<void> {
  try {
    await call("DELETE", domainPath(domain));
  } catch (err) {
    if (!(err instanceof VercelError && err.status === 404)) throw err;
  }
}

/** Where the domain has to point, and whether it does. */
export async function getDomainConfig(domain: string): Promise<{ cname: string; pointsToUs: boolean }> {
  const config = await call<{ misconfigured: boolean; recommendedCNAME?: Array<{ rank: number; value: string }> }>(
    "GET",
    `/v6/domains/${encodeURIComponent(domain)}/config`,
    { query: { projectIdOrName: process.env.VERCEL_PROJECT_ID ?? "" } },
  );
  const best = [...(config.recommendedCNAME ?? [])].sort((a, b) => a.rank - b.rank)[0];
  return { cname: (best?.value ?? "cname.vercel-dns.com").replace(/\.$/, ""), pointsToUs: !config.misconfigured };
}
