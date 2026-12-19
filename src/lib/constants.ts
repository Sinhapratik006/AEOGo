// Shared, dependency-free constants. Safe to import from the DB schema, the
// proxy, client components and the worker.

export const PLAN_IDS = ["free", "starter", "growth", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const WEBSITE_STATUSES = [
  "pending_payment",
  "active",
  "past_due",
  "on_hold",
  "paused",
  "cancelled",
  "expired",
  "payment_failed",
] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

/** Website statuses for which the AEO automation keeps running. */
export const AUTOMATION_STATUSES: readonly WebsiteStatus[] = ["active", "past_due"];

/** Website statuses that represent a live (not ended) subscription. */
export const LIVE_SUBSCRIPTION_STATUSES: readonly WebsiteStatus[] = [
  "active",
  "past_due",
  "on_hold",
  "paused",
];

/** Website statuses from which the customer can start a (new) checkout. */
export const CHECKOUT_ALLOWED_STATUSES: readonly WebsiteStatus[] = [
  "pending_payment",
  "payment_failed",
  "cancelled",
  "expired",
];

export type AuditStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type AuditTrigger = "initial" | "scheduled" | "manual" | "commit";
export type Severity = "high" | "medium" | "low";
export type DraftField = "title" | "description" | "llms_txt" | "robots_txt" | "jsonld" | "answer_summary" | "faq";
export type DraftStatus = "draft" | "approved" | "rejected";

export const SESSION_COOKIE = "aeogo_session";
export const SESSION_TTL_DAYS = 30;

export function isAutomationStatus(status: WebsiteStatus): boolean {
  return AUTOMATION_STATUSES.includes(status);
}

/**
 * A website running on the Free plan without a live subscription. It is "active"
 * but nothing was paid for it, so the customer can still check out to upgrade.
 */
export function isFreeWebsite(site: { plan: PlanId; status: WebsiteStatus; subscriptionStatus: string | null }): boolean {
  return (
    site.plan === "free" &&
    AUTOMATION_STATUSES.includes(site.status) &&
    (site.subscriptionStatus === null || ["cancelled", "expired", "failed"].includes(site.subscriptionStatus))
  );
}

/** Choices for how long a website takes to deploy after a push. */
export const DEPLOY_MINUTES: readonly number[] = [2, 5, 10, 20, 30];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
