import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { audits, pages } from "@/db/schema";
import { aiEnabled, AiAuthError, AI_KEY_HINT } from "@/lib/aeo/ai-provider";
import { askAiSearch, draftDirectAnswer } from "@/lib/aeo/search-answers";
import { isLongQuery } from "@/lib/aeo/search-questions";
import { CreditError, withPageFixCharge } from "@/lib/credits";
import { canUseSeoAnalytics, PLANS, SEO_ANALYTICS_PLAN_MESSAGE } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, tooManyRequests, withApi } from "@/lib/server/api";
import { getOwnedWebsite } from "@/lib/server/websites";

const DAY = 86_400;

function sameSite(url: string, domain: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    const bare = domain.toLowerCase().replace(/^www\./, "");
    return host === bare || host.endsWith(`.${bare}`);
  } catch {
    return false;
  }
}

function urlVariants(url: string): string[] {
  const bare = url.replace(/\/+$/, "");
  return [...new Set([url, bare, `${bare}/`])];
}

/**
 * For one long search query: `mode: "draft"` writes the direct answer to add to the page that
 * ranks for it; `mode: "ai"` asks AI search engines the same question and shows their answers.
 */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/search-questions/answer">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseSeoAnalytics(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", SEO_ANALYTICS_PLAN_MESSAGE);

  const body = await readJsonBody(req);
  const mode = body.mode === "ai" ? "ai" : "draft";
  const query = str(body.query, 300).replace(/\s+/g, " ");
  const pageUrl = str(body.page, 2000);
  if (!isLongQuery(query)) throw new HttpError(400, "VALIDATION_ERROR", "Pick a query of 8 or more words.", { field: "query" });
  if (pageUrl && !sameSite(pageUrl, site.domain)) {
    throw new HttpError(400, "VALIDATION_ERROR", "The page must be on this website.", { field: "page" });
  }
  if (!aiEnabled()) throw new HttpError(503, "AI_NOT_CONFIGURED", `AI is not configured on this server. ${AI_KEY_HINT}.`);

  // Admins can try the feature on any plan without the plan's daily limit.
  const limit = user.isAdmin ? 300 : PLANS[site.plan].searchAnswersPerDay;
  const rl = await rateLimit(`search-answers:${site.id}`, limit, DAY);
  if (!rl.ok) {
    throw tooManyRequests(rl.retryAfterSeconds, `Your plan includes ${limit} AI answers a day for this website. Try again later.`);
  }

  const db = getDb();
  const [latest] = await db
    .select({ id: audits.id, visibility: audits.visibility })
    .from(audits)
    .where(and(eq(audits.websiteId, site.id), eq(audits.status, "completed")))
    .orderBy(desc(audits.queuedAt))
    .limit(1);

  try {
    if (mode === "ai") {
      const brand = latest?.visibility?.brand || site.domain.replace(/^www\./, "").split(".")[0];
      const answers = await askAiSearch(query, site.domain, brand);
      return ok({ answers, remaining: rl.remaining });
    }

    let page = null;
    if (pageUrl && latest) {
      const [row] = await db
        .select({ url: pages.url, title: pages.title, description: pages.description, text: pages.textExcerpt })
        .from(pages)
        // Search Console and the crawler can disagree on a trailing slash.
        .where(and(eq(pages.auditId, latest.id), inArray(pages.url, urlVariants(pageUrl))))
        .limit(1);
      page = row ?? { url: pageUrl, title: null, description: null, text: null };
    }
    const draft = await withPageFixCharge(site.id, () => draftDirectAnswer(query, page, site.domain));
    return ok({ draft, crawled: Boolean(page?.text), remaining: rl.remaining });
  } catch (err) {
    if (err instanceof CreditError) throw err;
    if (err instanceof AiAuthError) throw new HttpError(503, "AI_NOT_CONFIGURED", "The AI provider rejected the server's API key.");
    console.error("[search-answers] failed", err instanceof Error ? err.message : err);
    throw new HttpError(502, "AI_ERROR", "The AI couldn't answer right now. Please try again in a moment.");
  }
});
