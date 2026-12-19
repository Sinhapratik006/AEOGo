import type { AiProvider } from "./ai-provider";
import type { Validated } from "./tracking";

/* How a customer wants AI to describe them, and how it does. No AI or database imports. */

export const MAX_STATEMENT = 400;
export const MAX_POINTS = 5;
export const MAX_POINT = 100;

export interface BrandVision {
  /** "When someone asks AI about us, it should say..." */
  statement: string;
  /** The separate things AI should know them for. Each is checked on its own. */
  knownFor: string[];
}

export type Match = "yes" | "partly" | "no";

export interface PointCheck {
  point: string;
  /** Whether AI says it about the business, and whether the website itself says it. */
  ai: Match;
  site: Match;
  note: string;
}

export interface VisionFix {
  title: string;
  /** Page path or outside website to change. */
  where: string;
  why: string;
  /** Ready-to-edit text to publish. May be empty. */
  copy: string;
}

export interface VisionCheck {
  checkedAt: string;
  fingerprint: string;
  brand: string;
  /** The vision that was checked: the customer may have edited it since. */
  vision: BrandVision;
  /** What each AI assistant says when asked about the business. */
  descriptions: Array<{ engine: AiProvider; text: string }>;
  points: PointCheck[];
  /** Things AI says that contradict the website or the vision. */
  mistakes: Array<{ said: string; correct: string }>;
  fixes: VisionFix[];
}

const CREDIT: Record<Match, number> = { yes: 1, partly: 0.5, no: 0 };

/** 0-100: how much of the vision AI already says. */
export function visionMatch(points: PointCheck[]): number {
  if (!points.length) return 0;
  return Math.round((points.reduce((n, p) => n + CREDIT[p.ai], 0) / points.length) * 100);
}

export function sameVision(a: BrandVision, b: BrandVision): boolean {
  return a.statement === b.statement && a.knownFor.join("\n") === b.knownFor.join("\n");
}

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

export function parseVision(input: Record<string, unknown>): Validated<BrandVision> {
  const statement = typeof input.statement === "string" ? tidy(input.statement) : "";
  if (statement.length < 20) return { ok: false, error: "Describe your business in at least 20 characters." };
  if (statement.length > MAX_STATEMENT) return { ok: false, error: `Keep the description under ${MAX_STATEMENT} characters.` };

  if (!Array.isArray(input.knownFor) || input.knownFor.length > 50 || !input.knownFor.every((v) => typeof v === "string")) {
    return { ok: false, error: "The things you want to be known for must be a list of text." };
  }
  const knownFor = [...new Map(input.knownFor.map((v: string) => tidy(v)).filter(Boolean).map((v) => [v.toLowerCase(), v])).values()];
  if (!knownFor.length) return { ok: false, error: "Add at least one thing you want to be known for." };
  if (knownFor.length > MAX_POINTS) return { ok: false, error: `Choose up to ${MAX_POINTS} things to be known for.` };
  if (knownFor.some((v) => v.length > MAX_POINT)) return { ok: false, error: `Keep each one under ${MAX_POINT} characters.` };
  return { ok: true, value: { statement, knownFor } };
}
