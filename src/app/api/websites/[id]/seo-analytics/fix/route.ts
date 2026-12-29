import { aiEnabled, AiAuthError, AI_KEY_HINT } from "@/lib/aeo/ai-provider";
import { draftPageSeoFix } from "@/lib/aeo/search-answers";
import { CreditError, withPageFixCharge } from "@/lib/credits";
import { canUseSeoAnalytics, PLANS, SEO_ANALYTICS_PLAN_MESSAGE } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, tooManyRequests, withApi } from "@/lib/server/api";
import { pageContext } from "@/lib/server/page-context";
import { fetchPageQueries, SearchConsoleError } from "@/lib/server/search-console";
import { getOwnedWebsite } from "@/lib/server/websites";

function onSite(url: string, domain: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    const bare = domain.toLowerCase().replace(/^www\./, "");
    return host === bare || host.endsWith(`.${bare}`);
  } catch {
    return false;
  }
}

/** AI fix for one page from its Search Console data: a new title, meta description and sections to add. */
export const POST = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/seo-analytics/fix">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  if (!canUseSeoAnalytics(site.plan, user.isAdmin)) throw new HttpError(403, "PLAN_REQUIRED", SEO_ANALYTICS_PLAN_MESSAGE);
  const page = str((await readJsonBody(req)).page, 2000);
  if (!page || !onSite(page, site.domain)) throw new HttpError(400, "VALIDATION_ERROR", "The page must be on this website.", { field: "page" });
  if (!site.searchConsoleProperty) throw new HttpError(409, "SEARCH_CONSOLE", "Connect Search Console and choose this website's property first.");
  if (!aiEnabled()) throw new HttpError(503, "AI_NOT_CONFIGURED", `AI is not configured on this server. ${AI_KEY_HINT}.`);

  // Shares the daily AI allowance with the Search questions actions.
  const limit = user.isAdmin ? 300 : PLANS[site.plan].searchAnswersPerDay;
  const rl = await rateLimit(`search-answers:${site.id}`, limit, 86_400);
  if (!rl.ok) throw tooManyRequests(rl.retryAfterSeconds, `Your plan includes ${limit} AI fixes a day for this website. Try again later.`);

  let queries;
  try {
    queries = (await fetchPageQueries(user.id, site.searchConsoleProperty, [page])).get(page) ?? [];
  } catch (err) {
    if (err instanceof SearchConsoleError) throw new HttpError(409, "SEARCH_CONSOLE", err.message, { reconnect: err.reconnect });
    throw err;
  }
  const context = await pageContext(site.id, page);
  try {
    const fix = await withPageFixCharge(site.id, () => draftPageSeoFix(context, queries));
    return ok({ fix, current: { title: context.title, description: context.description }, queries: queries.slice(0, 8), remaining: rl.remaining });
  } catch (err) {
    if (err instanceof CreditError) throw err;
    if (err instanceof AiAuthError) throw new HttpError(503, "AI_NOT_CONFIGURED", "The AI provider rejected the server's API key.");
    console.error("[seo-fix] failed", err instanceof Error ? err.message : err);
    throw new HttpError(502, "AI_ERROR", "The AI couldn't write a fix right now. Please try again in a moment.");
  }
});
