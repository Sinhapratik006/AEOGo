import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
// Relative imports only: drizzle-kit loads this file without tsconfig path aliases.
import type { BrandVision, VisionCheck } from "../lib/aeo/brand-vision";
import type { FixList } from "../lib/aeo/fix-list";
import type { GrowthPlan } from "../lib/aeo/growth-plan";
import type { KeywordPlan } from "../lib/aeo/keyword-plan";
import type { Scoring } from "../lib/aeo/scoring";
import type { VisibilityReport } from "../lib/aeo/visibility";
import type {
  AgencyTierId,
  AuditSchedule,
  AuditStatus,
  AuditTrigger,
  DraftField,
  DraftStatus,
  PlanId,
  Severity,
  WebsiteStatus,
} from "../lib/constants";

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    // Staff flag: admin users can access all plans / admin areas.
    isAdmin: boolean("is_admin").notNull().default(false),
    // Nullable: accounts signed up with Google only have no password hash.
    passwordHash: text("password_hash"),
    // Nullable: links a Google account (email + password accounts have no Google id).
    googleId: text("google_id"),
    // Nullable: scrypt hash of the answer to "your pet's name", asked on the password reset
    // page in addition to the emailed link. Accounts without one reset with the link alone.
    petNameHash: text("pet_name_hash"),
    // Lifetime free-trial claim flag: one free trial per registered user.
    // Deleting a website never clears it.
    freeTrialUsed: boolean("free_trial_used").notNull().default(false),
    // Set once the automatic admin message for the user's first free audit has been sent.
    freeAuditMessageSentAt: tstz("free_audit_message_sent_at"),
    dodoCustomerId: text("dodo_customer_id"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_key").on(t.email),
    // Multiple NULLs are allowed (Postgres treats NULL as distinct), so users
    // without a Google account don't collide.
    uniqueIndex("users_google_id_key").on(t.googleId),
  ],
);

/** Contacts (name + email) that should receive audit reports. */
export const auditRecipients = pgTable(
  "audit_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("audit_recipients_email_key").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 of the session token. The raw token only lives in the user's cookie.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: tstz("expires_at").notNull(),
    createdAt: tstz("created_at").notNull().defaultNow(),
    userAgent: text("user_agent"),
    ip: text("ip"),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    // SHA-256 of the reset token.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: tstz("expires_at").notNull(),
    usedAt: tstz("used_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [index("password_reset_tokens_user_id_idx").on(t.userId)],
);

/** An agency account: one subscription and one credit balance for all its client websites. */
export const agencies = pgTable(
  "agencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tier: text("tier").$type<AgencyTierId>().notNull(),
    /** Follows the subscription, with the same meaning as a website's status. */
    status: text("status").$type<WebsiteStatus>().notNull().default("pending_payment"),
    subscriptionId: text("subscription_id"),
    /** The smaller tier the subscription moves to at the next renewal. */
    pendingTier: text("pending_tier").$type<AgencyTierId>(),
    /** The billing period the current monthly credits belong to. Null until the first payment. */
    periodStart: tstz("period_start"),
    periodEnd: tstz("period_end"),
    /** Monthly credits granted this period, so an upgrade adds only the difference. */
    periodCreditsGranted: integer("period_credits_granted").notNull().default(0),
    /** Expire when the next period starts. Only change these through src/lib/credits.ts. */
    monthlyCredits: integer("monthly_credits").notNull().default(0),
    /** Bought separately; they don't expire. */
    topupCredits: integer("topup_credits").notNull().default(0),
    /** When the owner was told scheduled audits are waiting for credits. Cleared when credits are added. */
    creditsOutNotifiedAt: tstz("credits_out_notified_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("agencies_owner_key").on(t.ownerUserId),
    uniqueIndex("agencies_subscription_key").on(t.subscriptionId),
    check("agencies_credits_not_negative", sql`${t.monthlyCredits} >= 0 and ${t.topupCredits} >= 0`),
  ],
);

/**
 * One row per website a customer optimizes. A subscription covers up to its
 * plan's `maxWebsites`: the website it was bought for (subscriptions.website_id)
 * plus extra websites that share the same subscription_id.
 */
export const websites = pgTable(
  "websites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /**
     * The agency managing this client website. Null for websites with their own plan. An agency
     * can't be deleted while it has websites: they'd be left active with nobody paying.
     */
    agencyId: uuid("agency_id").references(() => agencies.id),
    /** The agency's name for the client. */
    clientName: text("client_name"),
    /** Automatic audits for an agency's client website. Other websites follow their plan. */
    auditSchedule: text("audit_schedule").$type<AuditSchedule>().notNull().default("weekly"),
    /** Normalized origin, e.g. https://www.example.com */
    url: text("url").notNull(),
    domain: text("domain").notNull(),
    plan: text("plan").$type<PlanId>().notNull(),
    status: text("status").$type<WebsiteStatus>().notNull().default("pending_payment"),
    checkoutSessionId: text("checkout_session_id"),
    subscriptionId: text("subscription_id"),
    subscriptionStatus: text("subscription_status"),
    productId: text("product_id"),
    nextBillingDate: tstz("next_billing_date"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    latestScore: integer("latest_score"),
    lastAuditAt: tstz("last_audit_at"),
    nextAuditAt: tstz("next_audit_at"),
    activatedAt: tstz("activated_at"),
    /** How the customer wants AI to describe them. Null until they write it. */
    brandVision: jsonb("brand_vision").$type<BrandVision>(),
    /** Signs this website's GitHub webhook. Null: no repo connected. */
    repoSecret: text("repo_secret"),
    /** The connected repo ("owner/name"), known once GitHub has called the webhook. */
    repoName: text("repo_name"),
    /** Minutes the website takes to deploy after a push. */
    repoDeployMinutes: integer("repo_deploy_minutes").notNull().default(5),
    /** The repo CrawlSite.si opens fix pull requests on ("owner/name"), through the GitHub App. */
    githubRepo: text("github_repo"),
    /** The GitHub App installation that can write to `githubRepo`. */
    githubInstallationId: text("github_installation_id"),
    /** crawlsite-si[bot] opens a pull request with the new fixes after each audit. */
    githubAutoPullRequests: boolean("github_auto_pull_requests").notNull().default(true),
    /** Customer-chosen questions to ask AI search. Null: the AI picks them. */
    trackedQuestions: jsonb("tracked_questions").$type<string[]>(),
    /** Competitor domains to compare citations with. */
    competitors: jsonb("competitors").$type<string[]>().notNull().default([]),
    /** Whether the owner gets progress emails for this website. */
    reportEmails: boolean("report_emails").notNull().default(true),
    /** When the last report was emailed, and the audit it covered: the next report's baseline. */
    lastReportAt: tstz("last_report_at"),
    lastReportAuditId: uuid("last_report_audit_id"),
    /** Google Search Console property ("sc-domain:x.com" or "https://x.com/") to read queries from. */
    searchConsoleProperty: text("search_console_property"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("websites_user_url_key").on(t.userId, t.url),
    index("websites_subscription_id_idx").on(t.subscriptionId),
    index("websites_agency_id_idx").on(t.agencyId),
    index("websites_due_idx").on(t.status, t.nextAuditAt),
  ],
);

/**
 * A user's Google Search Console connection (read-only). The Google account may differ from the
 * user's own, so an agency can connect the account that has access to its clients' properties.
 */
export const searchConsoleConnections = pgTable("search_console_connections", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  googleEmail: text("google_email").notNull(),
  /** AES-256-GCM encrypted OAuth refresh token. */
  refreshToken: text("refresh_token").notNull(),
  createdAt: tstz("created_at").notNull().defaultNow(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

/** Contact people (name + email) for a website. A website can have several. */
export const websiteContacts = pgTable(
  "website_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("website_contacts_website_email_key").on(t.websiteId, sql`lower(${t.email})`)],
);

/** Every Dodo checkout session we create, so payments can always be traced to a website. */
export const checkoutSessions = pgTable(
  "checkout_sessions",
  {
    id: text("id").primaryKey(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    plan: text("plan").$type<PlanId>().notNull(),
    productId: text("product_id").notNull(),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [index("checkout_sessions_website_id_idx").on(t.websiteId, t.createdAt)],
);

/** Mirror of Dodo subscriptions, kept in sync by webhooks. */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    /** Set instead of websiteId when the subscription is an agency plan. */
    agencyId: uuid("agency_id").references(() => agencies.id, { onDelete: "set null" }),
    customerId: text("customer_id"),
    productId: text("product_id"),
    status: text("status").notNull(),
    recurringAmount: integer("recurring_amount"),
    currency: text("currency"),
    nextBillingDate: tstz("next_billing_date"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    /** True when this subscription was paid for a website that already had a live subscription. */
    isDuplicate: boolean("is_duplicate").notNull().default(false),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("subscriptions_user_id_idx").on(t.userId),
    index("subscriptions_website_id_idx").on(t.websiteId),
  ],
);

export type CreditLedgerKind =
  | "monthly_grant"
  | "monthly_expiry"
  | "topup"
  | "topup_reversal"
  | "audit"
  | "pull_request"
  | "page_fix"
  | "refund";

/** Every change to an agency's credits. Rows are only ever added. */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    agencyId: uuid("agency_id")
      .notNull()
      .references(() => agencies.id, { onDelete: "cascade" }),
    kind: text("kind").$type<CreditLedgerKind>().notNull(),
    /** Negative when credits are spent. */
    monthlyDelta: integer("monthly_delta").notNull().default(0),
    topupDelta: integer("topup_delta").notNull().default(0),
    /** Monthly and top-up credits together, after this change. */
    balanceAfter: integer("balance_after").notNull(),
    /** Names the event, e.g. "audit:<id>" or "topup:<payment id>", so it can't be recorded twice. */
    idempotencyKey: text("idempotency_key").notNull(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    /** The job paid for. Not foreign keys: the history outlives removed websites. */
    auditId: uuid("audit_id"),
    pullRequestId: uuid("pull_request_id"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("credit_ledger_idempotency_key").on(t.idempotencyKey),
    index("credit_ledger_agency_idx").on(t.agencyId, t.createdAt),
    index("credit_ledger_created_idx").on(t.createdAt),
  ],
);

/** Dodo checkout sessions for agency plans and credit top-ups. */
export const agencyCheckouts = pgTable(
  "agency_checkouts",
  {
    id: text("id").primaryKey(),
    agencyId: uuid("agency_id")
      .notNull()
      .references(() => agencies.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"plan" | "topup">().notNull(),
    productId: text("product_id").notNull(),
    /** Credits a top-up buys. Null for plans. */
    credits: integer("credits"),
    /** When the payment was applied: the plan activated or the credits added. */
    completedAt: tstz("completed_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [index("agency_checkouts_agency_idx").on(t.agencyId, t.createdAt)],
);

/** How an agency's client reports look (white-label tiers). */
export const agencyBranding = pgTable("agency_branding", {
  agencyId: uuid("agency_id")
    .primaryKey()
    .references(() => agencies.id, { onDelete: "cascade" }),
  displayName: text("display_name"),
  logo: bytea("logo"),
  logoType: text("logo_type").$type<"image/png" | "image/jpeg" | "image/webp">(),
  accentColor: text("accent_color"),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

/** A DNS record the agency adds at its DNS provider. `name` is the full hostname. */
export interface DnsRecord {
  type: "CNAME" | "TXT";
  name: string;
  value: string;
}

/** The domain that serves an agency's client reports, e.g. reports.agency.com. */
export const agencyDomains = pgTable(
  "agency_domains",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agencyId: uuid("agency_id")
      .notNull()
      .references(() => agencies.id, { onDelete: "cascade" }),
    /** Lowercase hostname. */
    domain: text("domain").notNull(),
    /** Value of the TXT record that proves the agency controls the domain. */
    proof: text("proof").notNull(),
    /** Everything the agency has to set in its DNS. */
    records: jsonb("records").$type<DnsRecord[]>().notNull(),
    /** Control was proven, so the domain belongs to this agency and is added to our hosting. */
    attached: boolean("attached").notNull().default(false),
    /** "verified": reports open on the domain, so report links use it. */
    status: text("status").$type<"pending" | "verified">().notNull().default("pending"),
    verifiedAt: tstz("verified_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("agency_domains_agency_key").on(t.agencyId),
    // Anyone can type any domain, so only a proven one is exclusive.
    uniqueIndex("agency_domains_attached_key").on(t.domain).where(sql`attached`),
  ],
);

/** Private links to a website's read-only client report. A website has at most one that works. */
export const reportLinks = pgTable(
  "report_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    /** The random part of the address. Kept readable, so the agency can copy its link again. */
    token: text("token").notNull(),
    revokedAt: tstz("revoked_at"),
    lastViewedAt: tstz("last_viewed_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("report_links_token_key").on(t.token),
    uniqueIndex("report_links_active_key").on(t.websiteId).where(sql`revoked_at is null`),
    index("report_links_website_idx").on(t.websiteId),
  ],
);

/** Audit runs. Doubles as the worker's job queue. */
export const audits = pgTable(
  "audits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    status: text("status").$type<AuditStatus>().notNull().default("queued"),
    trigger: text("trigger").$type<AuditTrigger>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    workerId: text("worker_id"),
    progress: text("progress"),
    pagesCrawled: integer("pages_crawled").notNull().default(0),
    issuesHigh: integer("issues_high").notNull().default(0),
    issuesMedium: integer("issues_medium").notNull().default(0),
    issuesLow: integer("issues_low").notNull().default(0),
    draftsCreated: integer("drafts_created").notNull().default(0),
    score: integer("score"),
    /** Classic search engine score (SEO tab). Null for audits from before it existed. */
    seoScore: integer("seo_score"),
    /** Generative engine score (GEO tab). Null for audits from before it existed. */
    geoScore: integer("geo_score"),
    /** How the three scores were reached, with the AI review. Null for audits from before it existed. */
    scoring: jsonb("scoring").$type<Scoring>(),
    /** Competitors, marketing platforms and content ideas. Null when none has been written yet. */
    growth: jsonb("growth").$type<GrowthPlan>(),
    /** AI keyword generator results (paid plans). */
    keywords: jsonb("keywords").$type<KeywordPlan>(),
    /** How AI describes the business compared with its vision. Null when no vision was set. */
    visionCheck: jsonb("vision_check").$type<VisionCheck>(),
    /** The fixes needed at the time, for the timeline. Null for audits from before it existed. */
    fixList: jsonb("fix_list").$type<FixList>(),
    /** Real AI/search visibility, measured by asking AI search customer questions. */
    visibilityScore: integer("visibility_score"),
    visibility: jsonb("visibility").$type<VisibilityReport>(),
    error: text("error"),
    queuedAt: tstz("queued_at").notNull().defaultNow(),
    startedAt: tstz("started_at"),
    heartbeatAt: tstz("heartbeat_at"),
    finishedAt: tstz("finished_at"),
  },
  (t) => [
    index("audits_website_id_idx").on(t.websiteId, t.queuedAt),
    index("audits_status_idx").on(t.status, t.queuedAt),
    // At most one queued/running audit per website, enforced by the database.
    uniqueIndex("audits_one_open_per_website")
      .on(t.websiteId)
      .where(sql`status in ('queued', 'running')`),
  ],
);

/** Commits pushed to a connected repo, and the audit that checked them. */
export const repoCommits = pgTable(
  "repo_commits",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    sha: text("sha").notNull(),
    message: text("message").notNull(),
    author: text("author").notNull(),
    url: text("url"),
    /** Null while waiting for the website to deploy. */
    auditId: uuid("audit_id").references(() => audits.id, { onDelete: "set null" }),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("repo_commits_website_sha_key").on(t.websiteId, t.sha),
    index("repo_commits_website_id_idx").on(t.websiteId, t.createdAt),
    index("repo_commits_waiting_idx").on(t.websiteId).where(sql`audit_id is null`),
  ],
);

export const pages = pgTable(
  "pages",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    auditId: uuid("audit_id")
      .notNull()
      .references(() => audits.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    statusCode: integer("status_code"),
    title: text("title"),
    description: text("description"),
    h1Count: integer("h1_count"),
    words: integer("words"),
    schemaTypes: text("schema_types"),
    issueCount: integer("issue_count").notNull().default(0),
    score: integer("score"),
    textExcerpt: text("text_excerpt"),
  },
  (t) => [index("pages_audit_id_idx").on(t.auditId)],
);

export const issues = pgTable(
  "issues",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    auditId: uuid("audit_id")
      .notNull()
      .references(() => audits.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    code: text("code").notNull(),
    severity: text("severity").$type<Severity>().notNull(),
    detail: text("detail"),
  },
  (t) => [index("issues_audit_id_idx").on(t.auditId, t.severity)],
);

/** AI-written and generated fixes. Never published automatically. */
export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    auditId: uuid("audit_id").references(() => audits.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    field: text("field").$type<DraftField>().notNull(),
    currentValue: text("current_value"),
    proposed: text("proposed").notNull(),
    rationale: text("rationale"),
    needsReview: boolean("needs_review").notNull().default(false),
    status: text("status").$type<DraftStatus>().notNull().default("draft"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("drafts_website_id_idx").on(t.websiteId, t.status),
    index("drafts_website_url_field_idx").on(t.websiteId, t.url, t.field),
  ],
);

/** Processed Dodo webhook deliveries, keyed by the `webhook-id` header (idempotency). */
export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: jsonb("payload"),
  receivedAt: tstz("received_at").notNull().defaultNow(),
  processedAt: tstz("processed_at"),
  error: text("error"),
});

/**
 * Admin-to-user messages. One row per recipient so each user has their own
 * read state; every row from a single send (one user or a broadcast) shares a
 * `batchId` so the admin's sent list can show it once.
 */
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    batchId: uuid("batch_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Kept nullable so messages survive if the sending admin's account is deleted.
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    readAt: tstz("read_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("messages_user_id_idx").on(t.userId, t.createdAt),
    index("messages_batch_id_idx").on(t.batchId),
  ],
);

/** queued/running: the worker's job. open/merged/closed: the pull request. failed/empty: nothing opened. */
export type GithubPullRequestState = "queued" | "running" | "open" | "merged" | "closed" | "failed" | "empty";

/** GitHub App installations each user has proved they can access (checked with their GitHub login). */
export const githubConnections = pgTable("github_connections", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  githubLogin: text("github_login").notNull(),
  installationIds: jsonb("installation_ids").$type<string[]>().notNull().default([]),
  createdAt: tstz("created_at").notNull().defaultNow(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

/**
 * Pull request jobs: queued from the dashboard, run by the worker (as crawlsite-si[bot]), and the
 * pull request they opened. Number, URL and branch are set once it's open.
 */
export const githubPullRequests = pgTable(
  "github_pull_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    repo: text("repo").notNull(),
    number: integer("number"),
    url: text("url"),
    branch: text("branch"),
    /** Fixes the pull request changes; marked applied once it's merged. */
    draftIds: jsonb("draft_ids").$type<string[]>().notNull().default([]),
    changed: integer("changed").notNull().default(0),
    manual: integer("manual").notNull().default(0),
    /** Fixes left for the developer, and why. */
    manualItems: jsonb("manual_items").$type<Array<{ field: string; url: string; reason: string }>>().notNull().default([]),
    state: text("state").$type<GithubPullRequestState>().notNull().default("queued"),
    /** Queued by the bot after an audit, not by a person. */
    automatic: boolean("automatic").notNull().default(false),
    error: text("error"),
    startedAt: tstz("started_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [index("github_pull_requests_website_idx").on(t.websiteId, t.createdAt)],
);

/** Site-wide settings that admins edit in the dashboard, keyed by name. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

/** Fixed-window rate limit counters shared by every app instance. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: tstz("window_start").notNull(),
});

export type User = typeof users.$inferSelect;
export type AuditRecipient = typeof auditRecipients.$inferSelect;
export type Agency = typeof agencies.$inferSelect;
export type CreditLedgerRow = typeof creditLedger.$inferSelect;
export type Website = typeof websites.$inferSelect;
export type WebsiteContact = typeof websiteContacts.$inferSelect;
export type Audit = typeof audits.$inferSelect;
export type RepoCommit = typeof repoCommits.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Issue = typeof issues.$inferSelect;
export type Draft = typeof drafts.$inferSelect;
export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type GithubPullRequest = typeof githubPullRequests.$inferSelect;
export type GithubConnection = typeof githubConnections.$inferSelect;
