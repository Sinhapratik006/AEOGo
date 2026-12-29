import DodoPayments from "dodopayments";
import { CREDIT_PACKS, type CreditPackId } from "./agency-plans";
import { AGENCY_TIER_IDS, AUTOMATION_STATUSES, BILLING_INTERVALS, PLAN_IDS, type AgencyTierId, type BillingInterval, type PlanId, type WebsiteStatus } from "./constants";
import { ConfigError } from "./env";
import { hasYearly, isPlanForSale, PLANS } from "./plans";

let client: DodoPayments | null = null;

export function dodoEnvironment(): "test_mode" | "live_mode" {
  // Defaults to test mode so a missing variable can never charge real cards.
  return process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "live_mode" : "test_mode";
}

export function getDodo(): DodoPayments {
  if (!client) {
    const bearerToken = process.env.DODO_PAYMENTS_API_KEY;
    if (!bearerToken) {
      throw new ConfigError("DODO_PAYMENTS_API_KEY is not set. See .env.example.");
    }
    client = new DodoPayments({
      bearerToken,
      webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY || null,
      environment: dodoEnvironment(),
      timeout: 20_000,
      maxRetries: 2,
    });
  }
  return client;
}

/** "DODO_PRODUCT_ID_GROWTH" for monthly, "DODO_PRODUCT_ID_GROWTH_YEARLY" for yearly. */
export function productEnvName(plan: PlanId, interval: BillingInterval = "monthly"): string {
  return `DODO_PRODUCT_ID_${plan.toUpperCase()}${interval === "yearly" ? "_YEARLY" : ""}`;
}

/**
 * Dodo product id for a plan and billing interval, from DODO_PRODUCT_ID_STARTER / _GROWTH /
 * _PRO / _AGENCY (monthly) and the same names ending in _YEARLY. Free never goes through
 * Dodo's checkout. DODO_PRODUCT_ID_FREE is only read to recognise Free subscriptions created
 * before that changed.
 */
export function productIdForPlan(plan: PlanId, interval: BillingInterval = "monthly"): string | null {
  if (interval === "yearly" && !hasYearly(PLANS[plan])) return null;
  return process.env[productEnvName(plan, interval)]?.trim() || null;
}

/** The plan and billing interval a Dodo product sells, or null for a product we don't know. */
export function productInfo(productId: string | null | undefined): { plan: PlanId; interval: BillingInterval } | null {
  if (!productId) return null;
  // Paid plans first, so a product id pasted into two variables never turns a paid plan into Free.
  for (const plan of [...PLAN_IDS].reverse()) {
    for (const interval of BILLING_INTERVALS) {
      if (productIdForPlan(plan, interval) === productId) return { plan, interval };
    }
  }
  return null;
}

export function planForProductId(productId: string | null | undefined): PlanId | null {
  return productInfo(productId)?.plan ?? null;
}

/** Dodo product id of an agency plan, from DODO_PRODUCT_ID_AGENCY_STARTER / _GROWTH / _SCALE. */
export function productIdForTier(tier: AgencyTierId): string | null {
  return process.env[`DODO_PRODUCT_ID_${tier.toUpperCase()}`]?.trim() || null;
}

/** Whether agencies can subscribe: every tier has its product. */
export function agencyPlansOnSale(): boolean {
  return AGENCY_TIER_IDS.every((tier) => productIdForTier(tier));
}

export function tierForProductId(productId: string | null | undefined): AgencyTierId | null {
  return (productId && AGENCY_TIER_IDS.find((tier) => productIdForTier(tier) === productId)) || null;
}

/** Dodo product id of a one-time credit top-up, from DODO_PRODUCT_ID_CREDITS_25 / _100. */
export function productIdForPack(pack: CreditPackId): string | null {
  return process.env[`DODO_PRODUCT_ID_${pack.toUpperCase()}`]?.trim() || null;
}

export function isCreditPackId(value: unknown): value is CreditPackId {
  return typeof value === "string" && Object.hasOwn(CREDIT_PACKS, value);
}

const ENDED = ["cancelled", "expired", "failed"];

/**
 * A website running on the Free plan: either without a live subscription, or on the
 * Free product's. Nothing is being paid for it, so the customer can check out to upgrade.
 */
export function isFreeWebsite(site: {
  plan: PlanId;
  status: WebsiteStatus;
  subscriptionStatus: string | null;
  productId: string | null;
}): boolean {
  return (
    site.plan === "free" &&
    AUTOMATION_STATUSES.includes(site.status) &&
    (site.subscriptionStatus === null ||
      ENDED.includes(site.subscriptionStatus) ||
      planForProductId(site.productId) === "free")
  );
}

export function missingBillingConfig(): string[] {
  const missing: string[] = [];
  if (!process.env.DODO_PAYMENTS_API_KEY) missing.push("DODO_PAYMENTS_API_KEY");
  if (!process.env.DODO_PAYMENTS_WEBHOOK_KEY) missing.push("DODO_PAYMENTS_WEBHOOK_KEY");
  for (const plan of PLAN_IDS) {
    // Optional: without a product, Free needs no checkout.
    if (plan === "free" || !isPlanForSale(plan)) continue;
    for (const interval of BILLING_INTERVALS) {
      if (interval === "yearly" && !hasYearly(PLANS[plan])) continue;
      if (!productIdForPlan(plan, interval)) missing.push(productEnvName(plan, interval));
    }
  }
  return missing;
}
