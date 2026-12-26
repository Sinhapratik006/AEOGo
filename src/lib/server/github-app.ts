// No "server-only" import: the worker uses this to act as crawlsite-si[bot].
import { createPrivateKey, sign } from "node:crypto";

/*
 * The CrawlSite.si GitHub App: customers install it on the repos they choose, and it opens pull
 * requests with their fixes. Needs GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_CLIENT_ID,
 * GITHUB_APP_CLIENT_SECRET and GITHUB_APP_PRIVATE_KEY.
 */

const API = "https://api.github.com";
const UA = "CrawlSite.si";

export const GITHUB_STATE_COOKIE = "github_app_state";
/** The dashboard's GitHub section. */
export const GITHUB_SECTION = "/dashboard/github";

/** Only the GitHub section (optionally with a website picked) is a valid place to come back to. */
export function safeGithubReturn(value: unknown): string {
  if (typeof value !== "string") return GITHUB_SECTION;
  return /^\/dashboard\/github\?site=[0-9a-f-]{36}$/i.test(value) ? value : GITHUB_SECTION;
}

export function withParam(path: string, param: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${param}`;
}

export interface GithubAppConfig {
  appId: string;
  slug: string;
  clientId: string;
  clientSecret: string;
  privateKey: string;
}

/**
 * Turns however the .pem ended up in a hosting dashboard back into a PEM: wrapped in quotes, on one
 * line with literal "\n", with its line breaks turned into spaces, or base64-encoded as a whole.
 */
export function normalizePrivateKey(raw: string | undefined): string {
  let key = (raw ?? "").trim();
  if (key.length > 1 && /["'`]/.test(key[0]) && key.at(-1) === key[0]) key = key.slice(1, -1).trim();
  key = key.replace(/\\r\\n|\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  if (key && !key.includes("-----BEGIN")) {
    // The whole file base64-encoded (some hosts suggest this for multi-line values).
    const decoded = Buffer.from(key.replace(/\s+/g, ""), "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) return normalizePrivateKey(decoded);
    return key;
  }
  const match = key.match(/^(-----BEGIN [A-Z ]+-----)([\s\S]*?)(-----END [A-Z ]+-----)$/);
  if (!match) return key;
  // Rebuild the body as 64-character lines, whatever whitespace it arrived with.
  const body = match[2].replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `${match[1]}\n${lines.join("\n")}\n${match[3]}\n`;
}

export function githubAppConfig(): GithubAppConfig | null {
  const appId = process.env.GITHUB_APP_ID?.trim();
  const slug = process.env.GITHUB_APP_SLUG?.trim();
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim();
  const privateKey = normalizePrivateKey(process.env.GITHUB_APP_PRIVATE_KEY);
  if (!appId || !slug || !clientId || !clientSecret || !privateKey) return null;
  return { appId, slug, clientId, clientSecret, privateKey };
}

function requireConfig(): GithubAppConfig {
  const config = githubAppConfig();
  if (!config) throw new GithubError("GitHub isn't set up on this server yet.", 503);
  return config;
}

export class GithubError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

const b64url = (data: Buffer | string) => Buffer.from(data).toString("base64url");

/** A short-lived JWT that authenticates as the app itself. */
function appJwt(config: GithubAppConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  // Backdated a minute for clock drift; GitHub allows at most 10 minutes.
  const payload = b64url(JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: config.appId }));
  let key;
  try {
    key = createPrivateKey(config.privateKey);
  } catch {
    throw new GithubError(
      "The GitHub App private key on this server isn't valid. Paste the whole .pem file into GITHUB_APP_PRIVATE_KEY and restart the server.",
      503,
    );
  }
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), key);
  return `${header}.${payload}.${b64url(signature)}`;
}

/** Explains a GitHub API failure in words a customer can act on. */
export function explainGithubError(status: number, message: string): string {
  if (status === 401) return "GitHub didn't accept CrawlSite.si's credentials. Please try again, or reconnect GitHub.";
  if (status === 403 && /rate limit/i.test(message)) return "GitHub's rate limit was reached. Please try again in a few minutes.";
  if (status === 403 || status === 404)
    return "CrawlSite.si can't reach that repository any more. Check the CrawlSite.si app is still installed on it in your GitHub settings, then reconnect.";
  if (status === 409) return "The repository is empty. Push at least one commit first.";
  if (status === 422) return `GitHub refused the change: ${message}`;
  return "GitHub didn't respond as expected. Please try again in a moment.";
}

export async function githubApi<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": UA,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string; errors?: Array<{ message?: string }> };
    const detail = [data.message, ...(data.errors ?? []).map((e) => e.message)].filter(Boolean).join(" ");
    console.warn(`[github] ${init.method ?? "GET"} ${path.split("?")[0]} -> ${res.status}: ${detail}`);
    throw new GithubError(explainGithubError(res.status, detail), res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** An installation token, optionally limited to one repository. Cached until shortly before it expires. */
export async function installationToken(installationId: string, repo?: string): Promise<string> {
  const config = requireConfig();
  const key = `${installationId}:${repo ?? "*"}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 5 * 60_000) return cached.token;
  const data = await githubApi<{ token: string; expires_at: string }>(appJwt(config), `/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: "POST",
    body: repo ? { repositories: [repo.split("/")[1]] } : undefined,
  });
  tokenCache.set(key, { token: data.token, expiresAt: Date.parse(data.expires_at) });
  return data.token;
}

/** Where to send the user to sign in with GitHub (proves which installations they can access). */
export function authorizeUrl(state: string, redirectUri: string): string {
  const config = requireConfig();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "true");
  return url.toString();
}

/** Where to install the app on more repositories. */
export function installUrl(state: string): string {
  const config = requireConfig();
  return `https://github.com/apps/${encodeURIComponent(config.slug)}/installations/new?state=${encodeURIComponent(state)}`;
}

export async function exchangeCode(code: string, redirectUri: string): Promise<string> {
  const config = requireConfig();
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, code, redirect_uri: redirectUri }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!res.ok || !data.access_token) throw new GithubError(data.error_description ?? "GitHub sign-in failed. Please try again.", 400);
  return data.access_token;
}

/** The user's login and the app installations they can access. */
export async function userInstallations(userToken: string): Promise<{ login: string; installationIds: string[] }> {
  const user = await githubApi<{ login: string }>(userToken, "/user");
  const data = await githubApi<{ installations: Array<{ id: number }> }>(userToken, "/user/installations?per_page=100");
  return { login: user.login, installationIds: data.installations.map((i) => String(i.id)) };
}

export interface RepoOption {
  fullName: string;
  private: boolean;
  installationId: string;
}

/** Repositories each installation can reach. */
export async function installationRepos(installationIds: string[]): Promise<RepoOption[]> {
  const lists = await Promise.all(
    installationIds.map(async (id) => {
      try {
        const token = await installationToken(id);
        const data = await githubApi<{ repositories: Array<{ full_name: string; private: boolean; archived: boolean }> }>(
          token,
          "/installation/repositories?per_page=100",
        );
        return data.repositories.filter((r) => !r.archived).map((r) => ({ fullName: r.full_name, private: r.private, installationId: id }));
      } catch (err) {
        // An uninstalled app: just leave its repos out. Server setup problems must be seen.
        if (err instanceof GithubError && err.status !== 503) return [];
        throw err;
      }
    }),
  );
  return lists.flat().sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function isRepoName(value: string): boolean {
  return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
}
