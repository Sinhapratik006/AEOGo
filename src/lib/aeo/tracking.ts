import type { Plan } from "../plans";
import { normalizeWebsiteUrl } from "../url";

/*
 * What a customer chose to track: their own questions and the competitors to compare against.
 * Both are limited by the plan, when saved and again when an audit runs (the plan may have changed).
 */

export const MIN_QUESTION_LENGTH = 8;
export const MAX_QUESTION_LENGTH = 200;

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

function strings(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length > 100 || !input.every((v) => typeof v === "string")) return null;
  return input.map((v: string) => v.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** Cleaned questions, or null when the list is empty: the AI picks the questions then. */
export function parseQuestions(input: unknown, max: number): Validated<string[] | null> {
  const list = strings(input);
  if (!list) return { ok: false, error: "Questions must be a list of text." };
  const seen = new Set<string>();
  const questions = list.filter((q) => !seen.has(q.toLowerCase()) && seen.add(q.toLowerCase()));
  const bad = questions.find((q) => q.length < MIN_QUESTION_LENGTH || q.length > MAX_QUESTION_LENGTH);
  if (bad) {
    return {
      ok: false,
      error: `Questions must be ${MIN_QUESTION_LENGTH} to ${MAX_QUESTION_LENGTH} characters long: "${bad.slice(0, 60)}"`,
    };
  }
  if (questions.length > max) return { ok: false, error: `Your plan includes ${max} questions.` };
  return { ok: true, value: questions.length ? questions : null };
}

/** Competitor domains without "www.", e.g. ["rival.com"]. */
export function parseCompetitors(input: unknown, max: number, ownDomain: string): Validated<string[]> {
  const list = strings(input);
  if (!list) return { ok: false, error: "Competitors must be a list of website addresses." };
  const own = ownDomain.toLowerCase().replace(/^www\./, "");
  const domains = new Set<string>();
  for (const entry of list) {
    const result = normalizeWebsiteUrl(entry);
    if (!result.ok) return { ok: false, error: `"${entry.slice(0, 60)}": ${result.error}` };
    const domain = result.domain.replace(/^www\./, "");
    if (domain === own) return { ok: false, error: "That's your own website. Add a competitor's address instead." };
    domains.add(domain);
  }
  if (domains.size > max) return { ok: false, error: `Your plan includes ${max} competitors.` };
  return { ok: true, value: [...domains] };
}

/** The saved choices an audit may use on this plan. */
export function trackingForPlan(
  site: { trackedQuestions: string[] | null; competitors: string[] },
  plan: Plan,
): { questions: string[] | null; competitors: string[] } {
  const questions = plan.customQuestions ? (site.trackedQuestions ?? []).slice(0, plan.visibilityQuestions) : [];
  return { questions: questions.length ? questions : null, competitors: site.competitors.slice(0, plan.maxCompetitors) };
}
