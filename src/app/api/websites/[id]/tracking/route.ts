import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { parseCompetitors, parseQuestions } from "@/lib/aeo/tracking";
import { PLANS } from "@/lib/plans";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, withApi } from "@/lib/server/api";
import { getOwnedWebsite } from "@/lib/server/websites";

/** Saves the questions and competitors to track. They apply from the next audit. */
export const PATCH = withApi(async (req: Request, ctx: RouteContext<"/api/websites/[id]/tracking">) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const site = await getOwnedWebsite(user.id, id);
  const plan = PLANS[site.plan];
  if (!plan.customQuestions) {
    throw new HttpError(403, "PLAN_REQUIRED", "Choosing questions and competitors is included in paid plans.");
  }

  const body = await readJsonBody(req);
  const questions = parseQuestions(body.questions, plan.visibilityQuestions);
  if (!questions.ok) throw new HttpError(400, "VALIDATION_ERROR", questions.error, { field: "questions" });
  const competitors = parseCompetitors(body.competitors, plan.maxCompetitors, site.domain);
  if (!competitors.ok) throw new HttpError(400, "VALIDATION_ERROR", competitors.error, { field: "competitors" });

  await getDb()
    .update(websites)
    .set({ trackedQuestions: questions.value, competitors: competitors.value, updatedAt: new Date() })
    .where(eq(websites.id, site.id));
  return ok({ questions: questions.value, competitors: competitors.value });
});
