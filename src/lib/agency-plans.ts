import type { AgencyTierId, AuditSchedule } from "./constants";

/** Agency plans: one subscription covers many client websites, and work is paid for in credits. */
export interface AgencyTier {
  id: AgencyTierId;
  name: string;
  /** Display price in USD. The amount actually charged comes from the Dodo product. */
  priceMonthly: number;
  /** Client websites the agency can manage. Null: unlimited. */
  maxSites: number | null;
  monthlyCredits: number;
  /** The agency's own logo and domain on client reports. */
  whiteLabel: boolean;
}

export const AGENCY_TIERS: Record<AgencyTierId, AgencyTier> = {
  agency_starter: { id: "agency_starter", name: "Agency Starter", priceMonthly: 49, maxSites: 5, monthlyCredits: 40, whiteLabel: false },
  agency_growth: { id: "agency_growth", name: "Agency Growth", priceMonthly: 197, maxSites: 20, monthlyCredits: 160, whiteLabel: false },
  agency_scale: { id: "agency_scale", name: "Agency Scale", priceMonthly: 497, maxSites: null, monthlyCredits: 500, whiteLabel: true },
};

/**
 * Client websites are stored with this plan, so every agency audit has the same depth and one
 * credit always buys the same thing. Credits replace the plan's audit and pull request allowances.
 */
export const AGENCY_SITE_PLAN = "growth";

/** Client websites an agency may have now. A smaller plan that starts at the next renewal already counts. */
export function maxClientSites(agency: { tier: AgencyTierId; pendingTier: AgencyTierId | null }): number | null {
  const limits = [agency.tier, agency.pendingTier ?? agency.tier].map((id) => AGENCY_TIERS[id].maxSites ?? Infinity);
  const limit = Math.min(...limits);
  return limit === Infinity ? null : limit;
}

/** What each action costs. Work written during an audit is included in the audit. */
export const CREDIT_COSTS = { audit: 1, pull_request: 3, page_fix: 1 } as const;
export type CreditAction = keyof typeof CREDIT_COSTS;

/** One-time top-ups. They cost more per credit than any plan, so upgrading is always the better deal. */
export const CREDIT_PACKS = {
  credits_25: { credits: 25, price: 39 },
  credits_100: { credits: 100, price: 139 },
} as const;
export type CreditPackId = keyof typeof CREDIT_PACKS;

export const AUDIT_SCHEDULES: Record<AuditSchedule, string> = { weekly: "Weekly", monthly: "Monthly", off: "Manual only" };

export function isAuditSchedule(value: unknown): value is AuditSchedule {
  return typeof value === "string" && Object.hasOwn(AUDIT_SCHEDULES, value);
}

const SCHEDULE_DAYS = { weekly: 7, monthly: 30 } as const;

/** When a client website's next scheduled audit is due. Null: never. */
export function nextAgencyAuditAt(schedule: AuditSchedule, from: Date): Date | null {
  return schedule === "off" ? null : new Date(from.getTime() + SCHEDULE_DAYS[schedule] * 86_400_000);
}

/** Splits a cost over the two balances: monthly credits first, because they expire. Null when there aren't enough. */
export function splitCost(cost: number, monthly: number, topup: number): { monthly: number; topup: number } | null {
  if (cost > monthly + topup) return null;
  const fromMonthly = Math.min(cost, monthly);
  return { monthly: fromMonthly, topup: cost - fromMonthly };
}
