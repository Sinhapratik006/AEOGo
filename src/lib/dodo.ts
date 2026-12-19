import DodoPayments from "dodopayments";
import { AUTOMATION_STATUSES, PLAN_IDS, type PlanId, type WebsiteStatus } from "./constants";
import { ConfigError } from "./env";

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

/**
 * Dodo product id for a plan, from DODO_PRODUCT_ID_STARTER / _GROWTH / _PRO. The Free
 * plan's DODO_PRODUCT_ID_FREE is optional: with it, Free goes through Dodo's checkout
 * like any other plan; without it, Free websites activate immediately.
 */
export function productIdForPlan(plan: PlanId): string | null {
  return process.env[`DODO_PRODUCT_ID_${plan.toUpperCase()}`]?.trim() || null;
}

export function planForProductId(productId: string | null | undefined): PlanId | null {
  if (!productId) return null;
  // Paid plans first, so a product id pasted into two variables never turns a paid plan into Free.
  for (const plan of [...PLAN_IDS].reverse()) {
    if (productIdForPlan(plan) === productId) return plan;
  }
  return null;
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
    if (plan === "free") continue;
    if (!productIdForPlan(plan)) missing.push(`DODO_PRODUCT_ID_${plan.toUpperCase()}`);
  }
  return missing;
}
