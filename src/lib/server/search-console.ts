import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { searchConsoleConnections } from "@/db/schema";
import { appUrl, requireEnv } from "@/lib/env";
import { groupByQuery, LONG_QUERY_REGEX, type ApiRow, type SearchQuestion } from "@/lib/aeo/search-questions";
import { codeChallenge } from "./google";

/*
 * Read-only Google Search Console access. It shares the sign-in OAuth client and redirect URI
 * (/api/auth/google/callback); a cookie tells the callback which flow it is finishing.
 */

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const API = "https://www.googleapis.com/webmasters/v3";

export const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
/** Cookie that marks an OAuth round trip as a Search Console connection, holding the website id. */
export const SEARCH_CONSOLE_COOKIE = "google_oauth_search_console";

export class SearchConsoleError extends Error {
  constructor(
    message: string,
    /** True when the stored grant no longer works and the user must connect again. */
    readonly reconnect = false,
  ) {
    super(message);
    this.name = "SearchConsoleError";
  }
}

function config() {
  return { clientId: requireEnv("GOOGLE_CLIENT_ID"), clientSecret: requireEnv("GOOGLE_CLIENT_SECRET") };
}

const redirectUri = () => `${appUrl()}/api/auth/google/callback`;

export function searchConsoleAuthUrl({ state, codeVerifier }: { state: string; codeVerifier: string }): URL {
  const params = new URLSearchParams({
    client_id: config().clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: ["openid", "email", SEARCH_CONSOLE_SCOPE].join(" "),
    state,
    code_challenge: codeChallenge(codeVerifier),
    code_challenge_method: "S256",
    // Offline access + consent: Google only returns a refresh token on a consent screen.
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
  });
  return new URL(`${GOOGLE_AUTH_URL}?${params.toString()}`);
}

// ─── Token encryption ────────────────────────────────────────────────────
// Refresh tokens are encrypted with a key derived from the OAuth client secret: a database leak
// alone doesn't expose them, and rotating the secret just asks users to connect again.

function key(): Buffer {
  return Buffer.from(hkdfSync("sha256", config().clientSecret, "crawlsite", "search-console-refresh-token", 32));
}

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptToken(value: string): string | null {
  try {
    const [version, iv, tag, data] = value.split(".");
    if (version !== "v1" || !iv || !tag || !data) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// ─── OAuth ───────────────────────────────────────────────────────────────

async function tokenRequest(body: Record<string, string>): Promise<Record<string, unknown>> {
  const { clientId, clientSecret } = config();
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }).toString(),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = typeof data.error === "string" ? data.error : "";
    throw new SearchConsoleError(
      code === "invalid_grant" ? "Google access was revoked or expired. Connect Search Console again." : `Google token request failed (${res.status}).`,
      code === "invalid_grant",
    );
  }
  return data;
}

/** Finishes the OAuth round trip and stores the encrypted refresh token for the user. */
export async function completeSearchConsoleConnection(userId: string, code: string, codeVerifier: string): Promise<void> {
  const tokens = await tokenRequest({ code, code_verifier: codeVerifier, redirect_uri: redirectUri(), grant_type: "authorization_code" });
  const scopes = String(tokens.scope ?? "").split(" ");
  if (!scopes.includes(SEARCH_CONSOLE_SCOPE)) {
    throw new SearchConsoleError("Search Console access wasn't granted. Tick the Search Console box on Google's consent screen.");
  }
  const refreshToken = typeof tokens.refresh_token === "string" ? tokens.refresh_token : "";
  if (!refreshToken) throw new SearchConsoleError("Google didn't return offline access. Please try connecting again.");

  let googleEmail = "";
  try {
    const res = await fetch(GOOGLE_USERINFO_URL, { headers: { Authorization: `Bearer ${String(tokens.access_token)}` }, cache: "no-store" });
    if (res.ok) googleEmail = String(((await res.json()) as { email?: unknown }).email ?? "");
  } catch {
    // The email is only shown as a label; the connection works without it.
  }

  const values = { googleEmail: googleEmail || "Google account", refreshToken: encryptToken(refreshToken), updatedAt: new Date() };
  await getDb()
    .insert(searchConsoleConnections)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: searchConsoleConnections.userId, set: values });
}

export async function getConnection(userId: string): Promise<{ googleEmail: string; refreshToken: string } | null> {
  const [row] = await getDb()
    .select({ googleEmail: searchConsoleConnections.googleEmail, refreshToken: searchConsoleConnections.refreshToken })
    .from(searchConsoleConnections)
    .where(eq(searchConsoleConnections.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function disconnectSearchConsole(userId: string): Promise<void> {
  const conn = await getConnection(userId);
  if (!conn) return;
  const token = decryptToken(conn.refreshToken);
  if (token) {
    // Best effort: revoke at Google too, so the grant disappears from the user's Google account.
    await fetch(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
    }).catch(() => undefined);
  }
  await getDb().delete(searchConsoleConnections).where(eq(searchConsoleConnections.userId, userId));
}

async function accessToken(userId: string): Promise<string> {
  const conn = await getConnection(userId);
  if (!conn) throw new SearchConsoleError("Search Console isn't connected.", true);
  const refreshToken = decryptToken(conn.refreshToken);
  if (!refreshToken) throw new SearchConsoleError("Your Search Console connection expired. Connect it again.", true);
  try {
    const tokens = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
    return String(tokens.access_token ?? "");
  } catch (err) {
    if (err instanceof SearchConsoleError && err.reconnect) {
      await getDb().delete(searchConsoleConnections).where(eq(searchConsoleConnections.userId, userId));
    }
    throw err;
  }
}

async function gsc<T>(token: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: GoogleApiError };
  if (!res.ok) {
    console.warn("[search-console] API error", res.status, path.split("?")[0], JSON.stringify(data.error ?? {}).slice(0, 800));
    throw explainApiError(res.status, data.error);
  }
  return data;
}

interface GoogleApiError {
  message?: string;
  status?: string;
  errors?: Array<{ reason?: string }>;
  details?: Array<{ reason?: string; metadata?: Record<string, string> }>;
}

/** Turns a Search Console API failure into a message that says what to actually do about it. */
export function explainApiError(status: number, error: GoogleApiError | undefined): SearchConsoleError {
  const reasons = [
    error?.status,
    ...(error?.errors ?? []).map((e) => e.reason),
    ...(error?.details ?? []).map((d) => d.reason),
  ].filter((r): r is string => Boolean(r));
  const message = error?.message ?? "";
  const has = (...r: string[]) => reasons.some((x) => r.includes(x)) || r.some((x) => message.includes(x));

  if (has("SERVICE_DISABLED", "accessNotConfigured", "has not been used in project", "is disabled")) {
    return new SearchConsoleError(
      "The Google Search Console API isn't enabled for this app. In Google Cloud Console, open APIs & Services > Library, enable \"Google Search Console API\", wait a few minutes, then reload.",
    );
  }
  if (has("ACCESS_TOKEN_SCOPE_INSUFFICIENT", "insufficientPermissions", "insufficient authentication scopes")) {
    return new SearchConsoleError("Search Console access wasn't granted. Connect again and tick the Search Console box on Google's screen.", true);
  }
  if (status === 401) return new SearchConsoleError("Google rejected the Search Console connection. Connect it again.", true);
  if (status === 429 || has("RATE_LIMIT_EXCEEDED", "quotaExceeded", "rateLimitExceeded")) {
    return new SearchConsoleError("Google's Search Console quota is busy. Try again in a minute.");
  }
  if (status === 403) {
    return new SearchConsoleError(
      `This Google account can't read that Search Console property. Pick another property, or connect the account that owns it.${message ? ` (Google: ${message})` : ""}`,
    );
  }
  return new SearchConsoleError(message || `Search Console returned an error (${status}).`);
}

/** Properties the connected Google account can read. */
export async function listProperties(userId: string): Promise<string[]> {
  const token = await accessToken(userId);
  const data = await gsc<{ siteEntry?: Array<{ siteUrl: string; permissionLevel: string }> }>(token, "/sites");
  return (data.siteEntry ?? [])
    .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
    .map((s) => s.siteUrl)
    .sort();
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export const QUERY_DAYS = [28, 90] as const;
export type QueryDays = (typeof QUERY_DAYS)[number];

/**
 * Long (8+ word) queries for a property over the last `days` days, with the page that ranks for
 * each. Search Console data lags by about two days, so the window ends three days ago.
 */
export async function fetchLongQueries(
  userId: string,
  property: string,
  days: QueryDays,
): Promise<{ rows: SearchQuestion[]; startDate: string; endDate: string }> {
  const token = await accessToken(userId);
  const end = new Date(Date.now() - 3 * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  const data = await gsc<{ rows?: ApiRow[] }>(token, `/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    startDate: isoDate(start),
    endDate: isoDate(end),
    dimensions: ["query", "page"],
    type: "web",
    dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "includingRegex", expression: LONG_QUERY_REGEX }] }],
    rowLimit: 5000,
  });
  return { rows: groupByQuery(data.rows ?? []), startDate: isoDate(start), endDate: isoDate(end) };
}

export interface PerformanceRow {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface Performance {
  range: { startDate: string; endDate: string };
  totals: PerformanceRow;
  /** Same-length window just before `range`, for change figures. */
  previous: PerformanceRow;
  daily: Array<PerformanceRow & { date: string }>;
  queries: Array<PerformanceRow & { query: string }>;
  pages: Array<PerformanceRow & { page: string }>;
}

const toRow = (r: ApiRow): PerformanceRow => ({
  clicks: r.clicks ?? 0,
  impressions: r.impressions ?? 0,
  ctr: r.ctr ?? 0,
  position: Math.round((r.position ?? 0) * 10) / 10,
});

/** Totals, daily trend, top queries and top pages for the last `days` days (plus the window before). */
export async function fetchPerformance(userId: string, property: string, days: QueryDays): Promise<Performance> {
  const token = await accessToken(userId);
  const end = new Date(Date.now() - 3 * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  const prevEnd = new Date(start.getTime() - 86_400_000);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86_400_000);
  const path = `/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
  const window = { startDate: isoDate(start), endDate: isoDate(end), type: "web" };
  const q = (body: Record<string, unknown>) => gsc<{ rows?: ApiRow[] }>(token, path, body).then((d) => d.rows ?? []);

  const [totals, previous, daily, queries, pages] = await Promise.all([
    q(window),
    q({ startDate: isoDate(prevStart), endDate: isoDate(prevEnd), type: "web" }),
    q({ ...window, dimensions: ["date"], rowLimit: 500 }),
    q({ ...window, dimensions: ["query"], rowLimit: 250 }),
    q({ ...window, dimensions: ["page"], rowLimit: 250 }),
  ]);
  const empty = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  return {
    range: { startDate: window.startDate, endDate: window.endDate },
    totals: totals[0] ? toRow(totals[0]) : empty,
    previous: previous[0] ? toRow(previous[0]) : empty,
    daily: daily.map((r) => ({ date: r.keys?.[0] ?? "", ...toRow(r) })),
    queries: queries.map((r) => ({ query: r.keys?.[0] ?? "", ...toRow(r) })),
    pages: pages.map((r) => ({ page: r.keys?.[0] ?? "", ...toRow(r) })),
  };
}

/** The top search queries Google shows each of these pages for, so AI can write titles that match them. */
export async function fetchPageQueries(
  userId: string,
  property: string,
  pageUrls: string[],
  days: QueryDays = 28,
): Promise<Map<string, Array<PerformanceRow & { query: string }>>> {
  const token = await accessToken(userId);
  const end = new Date(Date.now() - 3 * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  const path = `/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
  const entries = await Promise.all(
    pageUrls.map(async (page) => {
      const data = await gsc<{ rows?: ApiRow[] }>(token, path, {
        startDate: isoDate(start),
        endDate: isoDate(end),
        type: "web",
        dimensions: ["query"],
        dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: page }] }],
        rowLimit: 15,
      });
      return [page, (data.rows ?? []).map((r) => ({ query: r.keys?.[0] ?? "", ...toRow(r) }))] as const;
    }),
  );
  return new Map(entries);
}
