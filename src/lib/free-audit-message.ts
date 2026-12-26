/** The automatic admin message a user gets when their free audit finishes. Pure helpers, safe on the client. */

export const FREE_AUDIT_MESSAGE_KEY = "free_audit_message";

export type FreeAuditMessage = { enabled: boolean; subject: string; body: string };

export const DEFAULT_FREE_AUDIT_MESSAGE: FreeAuditMessage = {
  enabled: true,
  subject: "Your free audit of {domain} is ready",
  body: `Hi {name},

Thanks for trying CrawlSite.si. Your free audit of {domain} has finished, and your report is ready in the dashboard. It shows your SEO, AEO and GEO scores, the issues we found ranked by impact, and AI-written fixes you can copy.

Start with the high-impact issues first: they usually make the biggest difference.

Your Free plan includes one on-demand audit a week. When you want more pages per audit, automatic audits, SEO analytics with Google Search Console and competitor tracking, you can upgrade any time from your website's page.

If you have questions, send us a note from the Contact page at crawlsite.si/contact.

The CrawlSite.si team`,
};

/** Reads a stored setting, falling back to the default for anything missing or malformed. */
export function parseFreeAuditMessage(value: unknown): FreeAuditMessage {
  const v = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof FreeAuditMessage, unknown>>;
  return {
    enabled: typeof v.enabled === "boolean" ? v.enabled : DEFAULT_FREE_AUDIT_MESSAGE.enabled,
    subject: typeof v.subject === "string" && v.subject.trim() ? v.subject : DEFAULT_FREE_AUDIT_MESSAGE.subject,
    body: typeof v.body === "string" && v.body.trim() ? v.body : DEFAULT_FREE_AUDIT_MESSAGE.body,
  };
}

/** Fills {name} and {domain}. Unknown placeholders are left as written. */
export function fillPlaceholders(text: string, values: { name: string; domain: string }): string {
  return text.replace(/\{(name|domain)\}/g, (_, key: "name" | "domain") => values[key]);
}
