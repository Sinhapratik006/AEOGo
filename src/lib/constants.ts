// Shared, dependency-free constants. Safe to import from the DB schema, the
// proxy, client components and the worker.

/** Shown publicly on the site. Contact form messages go here too, unless the CONTACT_EMAIL setting names another inbox. */
export const CONTACT_EMAIL = "binaryfounders@gmail.com";

export const PLAN_IDS = ["free", "starter", "growth", "pro", "agency"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Agency plans: one subscription for many client websites. See agency-plans.ts. */
export const AGENCY_TIER_IDS = ["agency_starter", "agency_growth", "agency_scale"] as const;
export type AgencyTierId = (typeof AGENCY_TIER_IDS)[number];

export function isAgencyTierId(value: unknown): value is AgencyTierId {
  return typeof value === "string" && (AGENCY_TIER_IDS as readonly string[]).includes(value);
}

/** How often an agency's client website is audited automatically. */
export type AuditSchedule = "off" | "weekly" | "monthly";

/** How often a paid plan is billed. Each plan has one Dodo product per interval. */
export const BILLING_INTERVALS = ["monthly", "yearly"] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

export function isBillingInterval(value: unknown): value is BillingInterval {
  return typeof value === "string" && (BILLING_INTERVALS as readonly string[]).includes(value);
}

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
export type DraftField = "title" | "description" | "llms_txt" | "robots_txt" | "jsonld" | "answer_summary" | "faq" | "keyword_section";
export type DraftStatus = "draft" | "approved" | "rejected";

/** Full URLs of the brand's official social profiles, published as `sameAs` in the Organization schema. */
export const SOCIAL_PROFILES: readonly string[] = ["https://x.com/crawlsite"];

/** The brand's X (Twitter) handle, shown on link cards shared on X. */
export const X_HANDLE = "@crawlsite";

/** Longest message accepted by the public contact form. */
export const CONTACT_MESSAGE_MAX = 5000;

/** Client reports live at this path followed by their private token. */
export const REPORT_PATH = "/r/";

export const SESSION_COOKIE = "aeogo_session";
export const SESSION_TTL_DAYS = 30;

export function isAutomationStatus(status: WebsiteStatus): boolean {
  return AUTOMATION_STATUSES.includes(status);
}

/** Choices for how long a website takes to deploy after a push. */
export const DEPLOY_MINUTES: readonly number[] = [2, 5, 10, 20, 30];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
