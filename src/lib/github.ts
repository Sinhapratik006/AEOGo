import { createHmac, timingSafeEqual } from "node:crypto";

/* GitHub push webhooks: checking they're genuine, and reading the commits. */

export interface PushedCommit {
  sha: string;
  message: string;
  author: string;
  url: string | null;
}

/** Commits kept from one push: enough for any normal push. */
const MAX_COMMITS = 50;

/** Checks the X-Hub-Signature-256 header against the website's own secret. */
export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const actual = Buffer.from(signature.slice("sha256=".length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** GitHub sends JSON, or a form with the JSON in `payload`, depending on the webhook's content type. */
export function parsePayload(rawBody: string, contentType: string | null): Record<string, unknown> | null {
  try {
    const json = contentType?.includes("application/x-www-form-urlencoded")
      ? (new URLSearchParams(rawBody).get("payload") ?? "")
      : rawBody;
    const data: unknown = JSON.parse(json);
    return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const record = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

export function repositoryName(payload: Record<string, unknown>): string | null {
  return text(record(payload.repository).full_name, 200) || null;
}

/** The commits of a push to the default branch. Empty for other branches, tags and branch deletions. */
export function pushedCommits(payload: Record<string, unknown>): PushedCommit[] {
  const branch = text(record(payload.repository).default_branch, 200);
  if (!branch || payload.ref !== `refs/heads/${branch}` || payload.deleted === true) return [];
  const commits = Array.isArray(payload.commits) ? payload.commits : [];
  return commits
    .map(record)
    .map((c) => {
      const url = text(c.url, 500);
      return {
        sha: text(c.id, 64),
        // The first line is the commit's title.
        message: text(c.message, 5000).split("\n")[0].slice(0, 200),
        author: text(record(c.author).name, 100),
        url: url.startsWith("https://") ? url : null,
      };
    })
    .filter((c) => /^[0-9a-f]{40,64}$/.test(c.sha))
    .slice(-MAX_COMMITS);
}
