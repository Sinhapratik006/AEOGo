import { nextAgencyAuditAt } from "./agency-plans";
import type { AuditSchedule } from "./constants";
import { TREND_METRICS, trendOf, type TrendAudit, type TrendMetric } from "./aeo/trend";

/* What the agency's client overview shows. Pure: the page, the browser and the tests use it. */

const DAY_MS = 86_400_000;

export const PERIODS = { last: "Since the last audit", "30": "Last 30 days", "90": "Last 90 days" } as const;
export type Period = keyof typeof PERIODS;

/** Dates as timestamps, so points can be passed to the browser. */
export interface Point {
  at: number;
  value: number;
}

/**
 * How a score moved in a period: from the last audit before it started, or the first one in it.
 * Null without two comparable audits, or when no audit finished in the period.
 */
export function changeIn(points: Point[], period: Period, now: number): { change: number; since: number } | null {
  if (points.length < 2) return null;
  const latest = points[points.length - 1];
  const start = period === "last" ? points[points.length - 2] : (points.findLast((p) => p.at <= now - Number(period) * DAY_MS) ?? points[0]);
  return start === latest ? null : { change: latest.value - start.value, since: start.at };
}

/** How many scheduled audits come due until a date. Audits that are already due count once. */
export function scheduledAudits(clients: Array<{ schedule: AuditSchedule; nextAuditAt: Date | null }>, now: Date, until: Date): number {
  let total = 0;
  for (const { schedule, nextAuditAt } of clients) {
    let at: Date | null = schedule === "off" ? null : nextAuditAt && nextAuditAt > now ? nextAuditAt : now;
    while (at && at < until) {
      total++;
      at = nextAgencyAuditAt(schedule, at);
    }
  }
  return total;
}

/** A drop smaller than this is normal: AI answers vary between audits. */
export const NOTABLE_DROP = 5;

/** Why a client needs a look, most urgent first. Empty: all fine. */
export function attentionReasons(client: { audits: TrendAudit[]; lastFailed: boolean; waitingForCredit: boolean }): string[] {
  const reasons: string[] = [];
  if (client.lastFailed) reasons.push("The last audit failed");
  if (client.waitingForCredit) reasons.push("An audit is waiting for a credit");
  const newest = client.audits.at(-1);
  for (const { id, label } of TREND_METRICS) {
    // Only the newest audit's own scores: an older drop was already shown.
    if (!newest || newest[id] === null) continue;
    const drop = changeIn(toPoints(client.audits, id), "last", 0);
    if (drop && drop.change <= -NOTABLE_DROP) reasons.push(`${label} fell ${-drop.change} points since the previous audit`);
  }
  return reasons;
}

export function toPoints(audits: TrendAudit[], metric: TrendMetric): Point[] {
  return trendOf(audits, metric).points.map((p) => ({ at: p.at.getTime(), value: p.value }));
}
