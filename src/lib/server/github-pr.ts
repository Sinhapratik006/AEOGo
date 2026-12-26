import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { drafts, githubPullRequests, type GithubPullRequest, type Website } from "@/db/schema";
import { appUrl } from "../env";
import { fixBranchName, planFixes, pullRequestBody, readTarball, type FixInput, type FixOutcome } from "../github-fixes";
import { githubApi, GithubError, installationToken } from "./github-app";

const MAX_TARBALL_BYTES = 80 * 1024 * 1024;

/** The newest unreviewed fix for each page and field: what a pull request would include. */
export async function pendingFixes(websiteId: string): Promise<FixInput[]> {
  const rows = await getDb()
    .select({ id: drafts.id, field: drafts.field, url: drafts.url, currentValue: drafts.currentValue, proposed: drafts.proposed })
    .from(drafts)
    .where(and(eq(drafts.websiteId, websiteId), eq(drafts.status, "draft")))
    .orderBy(desc(drafts.createdAt))
    .limit(500);
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.url}\n${r.field}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function downloadTarball(token: string, repo: string, sha: string): Promise<Buffer> {
  const res = await fetch(`https://api.github.com/repos/${repo}/tarball/${sha}`, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "CrawlSite.si", Accept: "application/vnd.github+json" },
    redirect: "follow",
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok || !res.body) throw new GithubError("Couldn't download the repository from GitHub. Please try again.", res.status);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_TARBALL_BYTES) throw new GithubError("This repository is too large for CrawlSite.si to edit.", 413);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_TARBALL_BYTES) throw new GithubError("This repository is too large for CrawlSite.si to edit.", 413);
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export type PullRequestResult =
  | { opened: true; pr: GithubPullRequest; outcomes: FixOutcome[] }
  | { opened: false; outcomes: FixOutcome[] };

/**
 * Opens a pull request on the website's repo with every fix that can be placed in the code. The
 * rest go in the description as manual steps. Opens nothing when no file would change.
 */
export async function openFixPullRequest(site: Website): Promise<PullRequestResult> {
  if (!site.githubRepo || !site.githubInstallationId) throw new GithubError("Choose a repository first.", 409);
  const repo = site.githubRepo;
  const fixes = await pendingFixes(site.id);
  if (fixes.length === 0) throw new GithubError("There are no new fixes to send. Run an audit to get fresh ones.", 409);

  const token = await installationToken(site.githubInstallationId, repo);
  const info = await githubApi<{ default_branch: string }>(token, `/repos/${repo}`);
  const base = info.default_branch;
  const ref = await githubApi<{ object: { sha: string } }>(token, `/repos/${repo}/git/ref/heads/${encodeURIComponent(base)}`);
  const headSha = ref.object.sha;
  const commit = await githubApi<{ tree: { sha: string } }>(token, `/repos/${repo}/git/commits/${headSha}`);

  const snapshot = readTarball(await downloadTarball(token, repo, headSha));
  const plan = planFixes(snapshot, fixes);
  if (plan.changes.length === 0) return { opened: false, outcomes: plan.outcomes };

  const tree = await githubApi<{ sha: string }>(token, `/repos/${repo}/git/trees`, {
    method: "POST",
    body: {
      base_tree: commit.tree.sha,
      tree: plan.changes.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })),
    },
  });
  const changedCount = plan.outcomes.filter((o) => o.status === "changed").length;
  const newCommit = await githubApi<{ sha: string }>(token, `/repos/${repo}/git/commits`, {
    method: "POST",
    body: {
      message: `SEO, AEO and GEO fixes from CrawlSite.si\n\n${changedCount} fix${changedCount === 1 ? "" : "es"} for ${site.domain}.`,
      tree: tree.sha,
      parents: [headSha],
    },
  });
  let branch = fixBranchName(new Date());
  try {
    await githubApi(token, `/repos/${repo}/git/refs`, { method: "POST", body: { ref: `refs/heads/${branch}`, sha: newCommit.sha } });
  } catch (err) {
    // Same minute as a previous run: add seconds.
    if (!(err instanceof GithubError) || err.status !== 422) throw err;
    branch = `${branch}${String(new Date().getUTCSeconds()).padStart(2, "0")}`;
    await githubApi(token, `/repos/${repo}/git/refs`, { method: "POST", body: { ref: `refs/heads/${branch}`, sha: newCommit.sha } });
  }

  const dashboardUrl = `${appUrl()}/dashboard/websites/${site.id}?tab=fixes`;
  const pr = await githubApi<{ number: number; html_url: string }>(token, `/repos/${repo}/pulls`, {
    method: "POST",
    body: {
      title: `SEO, AEO and GEO fixes for ${site.domain}`,
      head: branch,
      base,
      body: pullRequestBody(site.domain, plan, dashboardUrl),
      maintainer_can_modify: true,
    },
  });

  const [row] = await getDb()
    .insert(githubPullRequests)
    .values({
      websiteId: site.id,
      repo,
      number: pr.number,
      url: pr.html_url,
      branch,
      draftIds: plan.outcomes.filter((o) => o.status === "changed").map((o) => o.draft.id),
      changed: changedCount,
      manual: plan.outcomes.length - changedCount,
    })
    .returning();
  return { opened: true, pr: row, outcomes: plan.outcomes };
}

export async function listPullRequests(websiteId: string, limit = 5): Promise<GithubPullRequest[]> {
  return getDb()
    .select()
    .from(githubPullRequests)
    .where(eq(githubPullRequests.websiteId, websiteId))
    .orderBy(desc(githubPullRequests.createdAt))
    .limit(limit);
}

/**
 * Checks open pull requests on GitHub. When one was merged, its fixes are marked applied so the
 * next audit can confirm them. Failures leave the stored state as it was.
 */
export async function syncPullRequests(site: Website, prs: GithubPullRequest[]): Promise<GithubPullRequest[]> {
  const open = prs.filter((p) => p.state === "open");
  if (!open.length || !site.githubInstallationId) return prs;
  const db = getDb();
  const updated = new Map<string, GithubPullRequest>();
  await Promise.all(
    open.map(async (p) => {
      try {
        const token = await installationToken(site.githubInstallationId!, p.repo);
        const data = await githubApi<{ state: "open" | "closed"; merged: boolean }>(token, `/repos/${p.repo}/pulls/${p.number}`);
        const state = data.merged ? "merged" : data.state === "closed" ? "closed" : "open";
        if (state === "open") return;
        const now = new Date();
        await db.transaction(async (tx) => {
          await tx.update(githubPullRequests).set({ state, updatedAt: now }).where(eq(githubPullRequests.id, p.id));
          if (state === "merged" && p.draftIds.length) {
            await tx
              .update(drafts)
              .set({ status: "approved", updatedAt: now })
              .where(and(eq(drafts.websiteId, site.id), inArray(drafts.id, p.draftIds), ne(drafts.status, "rejected")));
          }
        });
        updated.set(p.id, { ...p, state, updatedAt: now });
      } catch (err) {
        console.warn(`[github] couldn't check pull request ${p.repo}#${p.number}`, err instanceof Error ? err.message : err);
      }
    }),
  );
  return prs.map((p) => updated.get(p.id) ?? p);
}
