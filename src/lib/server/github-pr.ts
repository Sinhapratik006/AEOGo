// No "server-only" import: the worker runs pull request jobs as crawlsite-si[bot].
import { and, asc, desc, eq, gt, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { drafts, githubPullRequests, users, websites, type GithubPullRequest, type Website } from "@/db/schema";
import { chargeWebsite, CreditError } from "../credits";
import { canUseGithubPullRequests, githubLimits } from "../plans";
import { appUrl } from "../env";
import { aiEnabled } from "../aeo/ai-provider";
import { isPlaceableField, MAX_PLACEMENT_FILE_CHARS, placeContentInFile, type PlaceableField } from "../aeo/code-placement";
import {
  applyInsertEdits,
  containsFixText,
  findPageFile,
  fixBranchName,
  markPlaced,
  planFixes,
  pullRequestBody,
  readTarball,
  type FixInput,
  type FixOutcome,
  type FixPlan,
  type RepoSnapshot,
} from "../github-fixes";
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
  | { opened: true; number: number; url: string; branch: string; outcomes: FixOutcome[] }
  | { opened: false; outcomes: FixOutcome[] };

/**
 * Opens a pull request on the website's repo with every fix that can be placed in the code. The
 * rest go in the description as manual steps. Opens nothing when no file would change.
 */
export async function openFixPullRequest(site: Website, opts: { aiPages: number; automatic?: boolean }): Promise<PullRequestResult> {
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
  let plan = planFixes(snapshot, fixes);
  if (aiEnabled() && opts.aiPages > 0) plan = await placeContentWithAi(plan, snapshot, opts.aiPages);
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
      body: pullRequestBody(site.domain, plan, dashboardUrl, { automatic: opts.automatic }),
      maintainer_can_modify: true,
    },
  });

  return { opened: true, number: pr.number, url: pr.html_url, branch, outcomes: plan.outcomes };
}

const manualItemsOf = (outcomes: FixOutcome[]) =>
  outcomes.flatMap((o) => (o.status === "manual" ? [{ field: o.draft.field, url: o.draft.url, reason: o.reason }] : []));

export const PULL_REQUEST_WINDOW_DAYS = 30;

/**
 * Pull requests counted against the monthly allowance: those opened in the last 30 days, plus any
 * being prepared. Failed and empty runs don't count. `nextAt` is when the oldest one stops counting.
 */
export async function pullRequestUsage(websiteId: string): Promise<{ used: number; nextAt: Date | null }> {
  const since = new Date(Date.now() - PULL_REQUEST_WINDOW_DAYS * 86_400_000);
  const rows = await getDb()
    .select({ createdAt: githubPullRequests.createdAt, number: githubPullRequests.number })
    .from(githubPullRequests)
    .where(
      and(
        eq(githubPullRequests.websiteId, websiteId),
        or(
          and(isNotNull(githubPullRequests.number), gt(githubPullRequests.createdAt, since)),
          inArray(githubPullRequests.state, ["queued", "running"]),
        ),
      ),
    )
    .orderBy(asc(githubPullRequests.createdAt));
  const oldestOpened = rows.find((r) => r.number !== null);
  return {
    used: rows.length,
    nextAt: oldestOpened ? new Date(oldestOpened.createdAt.getTime() + PULL_REQUEST_WINDOW_DAYS * 86_400_000) : null,
  };
}

/** Queues a pull request for the worker to prepare and open. Costs an agency credits; throws CreditError without enough. */
export async function queuePullRequest(site: Website): Promise<GithubPullRequest> {
  if (!site.githubRepo) throw new GithubError("Choose a repository first.", 409);
  const repo = site.githubRepo;
  return getDb().transaction(async (tx) => {
    const [row] = await tx.insert(githubPullRequests).values({ websiteId: site.id, repo, state: "queued" }).returning();
    await chargeWebsite(tx, site.id, "pull_request", row.id);
    return row;
  });
}

export type AutoPullRequestResult =
  | "queued"
  | "off"
  | "not_allowed"
  | "not_connected"
  | "busy"
  | "open"
  | "no_fixes"
  | "nothing_new"
  | "limit"
  | "no_credits";

/** Whether an automatic pull request should be queued now, and if not, why not. Pure, for testing. */
export function autoPullRequestDecision(input: {
  autoOn: boolean;
  allowed: boolean;
  connected: boolean;
  states: string[];
  pendingFixes: number;
  used: number;
  perMonth: number;
  /**
   * The latest run, when it ended without changes being merged: "empty" or "failed", or "closed"
   * (a person closed the pull request unmerged). `at` is when the run started.
   */
  lastEnded?: { state: string; at: Date } | null;
  /** When the newest waiting fix was written. */
  newestFixAt?: Date | null;
  now?: Date;
}): AutoPullRequestResult | null {
  if (!input.autoOn) return "off";
  if (!input.allowed) return "not_allowed";
  if (!input.connected) return "not_connected";
  if (input.states.some((s) => s === "queued" || s === "running")) return "busy";
  // One open pull request at a time: new fixes wait until it's merged or closed.
  if (input.states.includes("open")) return "open";
  if (input.pendingFixes === 0) return "no_fixes";
  // Don't repeat a run on the very same fixes. A failure (often a passing GitHub or AI outage) is
  // retried after a day; an empty run, or a pull request someone closed, only once new fixes arrive.
  const last = input.lastEnded;
  if (last && input.newestFixAt && input.newestFixAt <= last.at) {
    const age = (input.now ?? new Date()).getTime() - last.at.getTime();
    if (last.state !== "failed" || age < 86_400_000) return "nothing_new";
  }
  if (input.used >= input.perMonth) return "limit";
  return null;
}

/**
 * After an audit: queues a pull request with the website's new fixes, opened by crawlsite-si[bot]
 * with no click needed. Same rules as the button (plan, repo, one at a time, monthly allowance).
 * The insert only happens while no other job is queued, running or open, so two never stack up.
 * Never throws: an audit must not fail because of GitHub.
 */
export async function autoQueuePullRequest(websiteId: string): Promise<AutoPullRequestResult> {
  try {
    const db = getDb();
    const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
    if (!site) return "not_connected";
    const [owner] = await db.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, site.userId));
    const isAdmin = owner?.isAdmin ?? false;
    const connected = Boolean(site.githubRepo && site.githubInstallationId);
    const prs = connected ? await syncPullRequests(site, await listPullRequests(site.id)).catch(() => listPullRequests(site.id)) : [];
    const [newest] = connected
      ? await db
          .select({ at: drafts.createdAt })
          .from(drafts)
          .where(and(eq(drafts.websiteId, site.id), eq(drafts.status, "draft")))
          .orderBy(desc(drafts.createdAt))
          .limit(1)
      : [];
    const latest = prs[0];
    const decision = autoPullRequestDecision({
      lastEnded:
        latest && (latest.state === "empty" || latest.state === "failed" || latest.state === "closed")
          ? { state: latest.state, at: latest.createdAt }
          : null,
      newestFixAt: newest?.at ?? null,
      autoOn: site.githubAutoPullRequests,
      allowed: canUseGithubPullRequests(site.plan, isAdmin),
      connected,
      states: prs.map((p) => p.state),
      pendingFixes: connected ? (await pendingFixes(site.id)).length : 0,
      used: connected ? (await pullRequestUsage(site.id)).used : 0,
      // Credits, not a monthly allowance, limit an agency's client websites.
      perMonth: site.agencyId ? Infinity : githubLimits(site.plan, isAdmin).perMonth,
    });
    if (decision) return decision;

    return await db.transaction(async (tx) => {
      const inserted = await tx.execute<{ id: string }>(sql`
        insert into ${githubPullRequests} (website_id, repo, state, automatic)
        select ${site.id}, ${site.githubRepo}, 'queued', true
        where not exists (
          select 1 from ${githubPullRequests}
          where website_id = ${site.id} and state in ('queued', 'running', 'open')
        )
        returning id
      `);
      const job = inserted.rows[0];
      if (!job) return "busy";
      await chargeWebsite(tx, site.id, "pull_request", job.id);
      return "queued";
    });
  } catch (err) {
    if (err instanceof CreditError) return "no_credits";
    console.error("[github] automatic pull request failed to queue", { websiteId }, err instanceof Error ? err.message : err);
    return "not_connected";
  }
}

/**
 * Runs one queued job (called by the worker once it has claimed it): prepares the changes and opens
 * the pull request, then records the outcome on the job's row.
 */
export async function runPullRequestJob(jobId: string): Promise<void> {
  const db = getDb();
  const [job] = await db.select().from(githubPullRequests).where(eq(githubPullRequests.id, jobId));
  if (!job) return;
  const [site] = await db.select().from(websites).where(eq(websites.id, job.websiteId));
  const finish = (values: Partial<typeof githubPullRequests.$inferInsert>) =>
    db.update(githubPullRequests).set({ ...values, updatedAt: new Date() }).where(eq(githubPullRequests.id, jobId));
  try {
    if (!site) throw new GithubError("This website no longer exists.", 404);
    const [owner] = await db.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, site.userId));
    const result = await openFixPullRequest(site, { aiPages: githubLimits(site.plan, owner?.isAdmin).aiPages, automatic: job.automatic });
    const manualItems = manualItemsOf(result.outcomes);
    const changedIds = result.outcomes.filter((o) => o.status === "changed").map((o) => o.draft.id);
    if (!result.opened) {
      await finish({ state: "empty", manual: manualItems.length, manualItems });
      return;
    }
    await finish({
      state: "open",
      repo: site.githubRepo ?? job.repo,
      number: result.number,
      url: result.url,
      branch: result.branch,
      draftIds: changedIds,
      changed: changedIds.length,
      manual: manualItems.length,
      manualItems,
      error: null,
    });
  } catch (err) {
    const message = err instanceof GithubError ? err.message : "Something went wrong while preparing the pull request. Please try again.";
    if (!(err instanceof GithubError)) console.error(`[github] pull request job ${jobId} crashed`, err);
    await finish({ state: "failed", error: message });
  }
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
  const open = prs.filter((p) => p.state === "open" && p.number !== null);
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


/**
 * Has AI write answer summaries and FAQ sections into each page's source file. Each block is kept
 * only if its edits are insert-only, anchor uniquely and leave the block's text in the file;
 * otherwise it stays a manual step with the reason.
 */
export async function placeContentWithAi(plan: FixPlan, snapshot: RepoSnapshot, maxFiles: number): Promise<FixPlan> {
  const files = new Map(snapshot.text);
  for (const change of plan.changes) files.set(change.path, change.content);
  const reasons = new Map<string, string>();
  const byFile = new Map<string, FixInput[]>();
  for (const o of plan.outcomes) {
    if (o.status !== "manual" || !isPlaceableField(o.draft.field)) continue;
    const path = findPageFile(snapshot.paths, files, o.draft.url, o.draft.currentValue);
    if (!path) {
      reasons.set(o.draft.id, `${o.reason} (We couldn't find the file that renders this page.)`);
      continue;
    }
    byFile.set(path, [...(byFile.get(path) ?? []), o.draft]);
  }

  // The plan's page allowance per pull request; the rest wait for the next one.
  const all = [...byFile.entries()];
  const groups = all.slice(0, maxFiles);
  for (const [, drafts] of all.slice(maxFiles)) {
    for (const d of drafts) {
      reasons.set(d.id, `Your plan lets AI add content to ${maxFiles} page${maxFiles === 1 ? "" : "s"} per pull request, so this one waits for the next pull request.`);
    }
  }
  const results = await Promise.all(
    groups.map(async ([path, drafts]) => {
      let content = files.get(path)!;
      if (content.length > MAX_PLACEMENT_FILE_CHARS) {
        for (const d of drafts) reasons.set(d.id, `${path} is too large for AI to edit safely. Add this by hand.`);
        return null;
      }
      try {
        const input = {
          url: drafts[0].url,
          path,
          content,
          blocks: drafts.map((d) => ({ id: d.id, field: d.field as PlaceableField, proposed: d.proposed })),
        };
        // One retry: model calls occasionally fail or return cut-off output.
        const result = await placeContentInFile(input).catch((err) => {
          console.warn(`[github] AI placement for ${path} failed once, retrying`, err instanceof Error ? err.message : err);
          return placeContentInFile(input);
        });
        const placed: string[] = [];
        for (const d of drafts) {
          const edits = result.edits.get(d.id) ?? [];
          const applied = applyInsertEdits(content, edits);
          if ("error" in applied) {
            reasons.set(d.id, `AI couldn't place this in ${path} safely (${edits.length ? applied.error : result.note || "no edits"}). Add it by hand.`);
            continue;
          }
          if (!containsFixText(applied.content, d.proposed)) {
            reasons.set(d.id, `AI's change to ${path} didn't include this text as written, so it was left out. Add it by hand.`);
            continue;
          }
          content = applied.content;
          placed.push(d.id);
        }
        return placed.length ? { path, content, placed } : null;
      } catch (err) {
        console.warn(`[github] AI placement failed for ${path}`, err instanceof Error ? err.message : err);
        const detail = err instanceof Error ? err.message.split("\n")[0].slice(0, 160) : "unknown error";
        for (const d of drafts) reasons.set(d.id, `AI couldn't edit ${path} (${detail}). Add this by hand, or try again later.`);
        return null;
      }
    }),
  );

  let next = plan;
  for (const r of results) if (r) next = markPlaced(next, r.path, r.content, r.placed);
  return {
    changes: next.changes,
    outcomes: next.outcomes.map((o) => (o.status === "manual" && reasons.has(o.draft.id) ? { ...o, reason: reasons.get(o.draft.id)! } : o)),
  };
}
