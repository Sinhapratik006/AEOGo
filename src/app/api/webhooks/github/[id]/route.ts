import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { repoCommits, websites } from "@/db/schema";
import { isUuid } from "@/lib/constants";
import { parsePayload, pushedCommits, repositoryName, verifySignature } from "@/lib/github";
import { PLANS } from "@/lib/plans";

const MAX_BODY_BYTES = 5 * 1024 * 1024;

/** GitHub push webhook for one website. Saves the commits; the worker checks the site once they're deployed. */
export async function POST(req: Request, ctx: RouteContext<"/api/webhooks/github/[id]">): Promise<Response> {
  const { id } = await ctx.params;
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }
  const db = getDb();
  const [site] = isUuid(id)
    ? await db
        .select({ id: websites.id, plan: websites.plan, secret: websites.repoSecret, repoName: websites.repoName })
        .from(websites)
        .where(eq(websites.id, id))
        .limit(1)
    : [];
  const rawBody = await req.text();
  // The same answer for an unknown website and a bad signature, so neither can be probed.
  if (!site?.secret || !verifySignature(rawBody, req.headers.get("x-hub-signature-256"), site.secret)) {
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = parsePayload(rawBody, req.headers.get("content-type"));
  if (!payload) return Response.json({ error: "Invalid payload" }, { status: 400 });

  // GitHub sends a "ping" when the webhook is created, which confirms the connection.
  const repoName = repositoryName(payload);
  if (repoName && repoName !== site.repoName) {
    await db.update(websites).set({ repoName, updatedAt: new Date() }).where(eq(websites.id, site.id));
  }
  if (req.headers.get("x-github-event") !== "push" || PLANS[site.plan].commitAuditsPerDay === 0) {
    return Response.json({ received: true, commits: 0 });
  }

  const commits = pushedCommits(payload);
  if (commits.length) {
    // GitHub may deliver a push twice; each commit is saved once.
    await db
      .insert(repoCommits)
      .values(commits.map((c) => ({ websiteId: site.id, ...c })))
      .onConflictDoNothing();
  }
  return Response.json({ received: true, commits: commits.length });
}
