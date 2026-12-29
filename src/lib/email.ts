import { countChanges, type IssueChange, type ProgressReport, type ScoreChange } from "./aeo/progress";
import { appUrl } from "./env";
import { formatDate } from "./format";

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Client-safe email format validation. The server-side `isValidEmail` in
 * `src/lib/server/api.ts` is re-exported from here, so there is one source of truth.
 */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_FORMAT_RE.test(email);
}

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends an email through Resend when RESEND_API_KEY and EMAIL_FROM are set.
 * Otherwise the message is printed to the server log (useful in development).
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.info(
      `[email] RESEND_API_KEY/EMAIL_FROM not set, printing instead of sending.\n` +
        `  To: ${message.to}\n  Subject: ${message.subject}\n\n${message.text}\n`,
    );
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
      reply_to: message.replyTo,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${(await res.text()).slice(0, 500)}`);
  }
}

/** Sends an email but never throws: email problems must not break the main flow. */
export async function sendEmailSafely(message: EmailMessage): Promise<void> {
  try {
    await sendEmail(message);
  } catch (err) {
    console.error("[email] failed to send", { to: message.to, subject: message.subject, err });
  }
}

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }, footer = ""): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.6">${p}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${escapeHtml(cta.url)}" style="background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px;color:#4f46e5">CrawlSite.si</p>
<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>${body}${button}
</div>
<p style="font-size:12px;color:#64748b;margin-top:24px">You're receiving this because you have a CrawlSite.si account.${footer}</p>
</div></body></html>`;
}

/** A message from the public contact form. Replying goes to the visitor. */
export function contactEmail(to: string, name: string, email: string, message: string): EmailMessage {
  return {
    to,
    replyTo: email,
    subject: `Contact form: ${name}`,
    text: `From: ${name} <${email}>\n\n${message}`,
    html: `<p>From: ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`,
  };
}

export function passwordResetEmail(to: string, name: string, resetUrl: string): EmailMessage {
  return {
    to,
    subject: "Reset your CrawlSite.si password",
    text: `Hi ${name},\n\nUse the link below to reset your CrawlSite.si password. It expires in 1 hour.\n\n${resetUrl}\n\nIf you didn't request this, you can ignore this email.`,
    html: layout(
      "Reset your password",
      [
        `Hi ${escapeHtml(name)},`,
        "Click the button below to choose a new password. This link expires in 1 hour.",
        "If you didn't request a password reset, you can safely ignore this email.",
      ],
      { label: "Reset password", url: resetUrl },
    ),
  };
}

export function automationStartedEmail(to: string, name: string, domain: string, websiteId: string): EmailMessage {
  const url = `${appUrl()}/dashboard/websites/${websiteId}`;
  return {
    to,
    subject: `AEO automation started for ${domain}`,
    text: `Hi ${name},\n\nThanks for subscribing! We've started auditing ${domain}. Your first AEO report will be ready in a few minutes:\n\n${url}`,
    html: layout(
      `We're optimizing ${domain}`,
      [
        `Hi ${escapeHtml(name)},`,
        `Thanks for subscribing! Our crawler has started auditing <strong>${escapeHtml(domain)}</strong> for AI answer engines like ChatGPT, Perplexity and Google AI Overviews.`,
        "Your first report, including AI-written fixes, will be ready in a few minutes.",
      ],
      { label: "View progress", url },
    ),
  };
}

export function auditReadyEmail(
  to: string,
  name: string,
  domain: string,
  websiteId: string,
  score: number,
  pages: number,
  issueCount: number,
): EmailMessage {
  const url = `${appUrl()}/dashboard/websites/${websiteId}`;
  return {
    to,
    subject: `Your AEO report for ${domain} is ready (score ${score}/100)`,
    text: `Hi ${name},\n\nYour AEO audit for ${domain} is complete.\n\nScore: ${score}/100\nPages crawled: ${pages}\nIssues found: ${issueCount}\n\nSee your fixes: ${url}`,
    html: layout(
      `Your AEO report for ${domain} is ready`,
      [
        `Hi ${escapeHtml(name)},`,
        `We crawled <strong>${pages}</strong> pages and found <strong>${issueCount}</strong> issues. Your AEO score is <strong>${score}/100</strong>.`,
        "Open your dashboard to review the AI-written fixes we prepared for you.",
      ],
      { label: "View report", url },
    ),
  };
}

/** An agency's scheduled client audits are waiting because its credits are used up. */
export function creditsUsedUpEmail(to: string, name: string): EmailMessage {
  const url = `${appUrl()}/dashboard/agency`;
  return {
    to,
    subject: "You're out of CrawlSite.si credits",
    text: `Hi ${name},\n\nYour agency has used all its credits, so scheduled client audits are waiting. They'll start again when you top up or your monthly credits renew. Existing reports stay available.\n\n${url}`,
    html: layout(
      "You're out of credits",
      [
        `Hi ${escapeHtml(name)},`,
        "Your agency has used all its credits, so scheduled client audits are waiting.",
        "They'll start again when you top up or your monthly credits renew. Existing reports stay available.",
      ],
      { label: "View credits", url },
    ),
  };
}

const MAX_REPORT_ITEMS = 5;

/** What changed since the last report. Losses and new problems are included: customers have to be able to trust it. */
export function progressReportEmail(
  to: string,
  name: string,
  domain: string,
  websiteId: string,
  report: ProgressReport,
): EmailMessage {
  const url = `${appUrl()}/dashboard/websites/${websiteId}?tab=progress`;
  const fixed = report.fixed ?? [];
  const regressed = report.regressed ?? [];
  const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
  const issueLine = (c: IssueChange) => `${c.title}${c.urls.length ? ` (${count(c.urls.length, "page", "pages")})` : ""}`;
  const scoreLine = (s: ScoreChange) => {
    const delta = s.before === null || s.after === null ? null : s.after - s.before;
    const change = delta === null ? "" : delta === 0 ? " (no change)" : ` (${delta > 0 ? "+" : ""}${delta})`;
    return `${s.label}: ${s.after}/100${change}`;
  };

  const sections = [
    { heading: "Your scores", items: report.scores.filter((s) => s.after !== null).map(scoreLine) },
    { heading: "AI answers you won", items: report.questionsWon.map((q) => q.question) },
    { heading: "AI answers you lost", items: report.questionsLost.map((q) => q.question) },
    {
      heading: "You vs. your competitors",
      // The customer's own row goes first so a long list never cuts it off.
      items: [...report.standings].sort((a, b) => Number(a.domain !== null) - Number(b.domain !== null)).map((s) => `${s.domain ?? "You"}: cited in ${s.cited} of ${s.runs} AI answers`),
    },
    { heading: "Problems fixed", items: fixed.map(issueLine) },
    { heading: "New problems", items: regressed.map(issueLine) },
    { heading: "Do this next", items: report.nextAction ? [report.nextAction.title] : [] },
  ]
    .filter((s) => s.items.length > 0)
    .map(({ heading, items }) => ({
      heading,
      items:
        items.length > MAX_REPORT_ITEMS
          ? [...items.slice(0, MAX_REPORT_ITEMS), `and ${items.length - MAX_REPORT_ITEMS} more`]
          : items,
    }));

  const highlights = [
    count(report.questionsWon.length, "AI answer won", "AI answers won"),
    count(report.questionsLost.length, "AI answer lost", "AI answers lost"),
    count(countChanges(fixed), "fix confirmed", "fixes confirmed"),
    count(countChanges(regressed), "new problem", "new problems"),
  ].filter(Boolean);
  const intro = `Here's what changed on ${domain} since ${report.since ? formatDate(report.since) : "your last report"}.`;

  return {
    to,
    subject: `${domain}: ${highlights.length ? highlights.join(", ") : "your progress report"}`,
    text: [
      `Hi ${name},`,
      intro,
      ...sections.map((s) => `${s.heading}\n${s.items.map((i) => `- ${i}`).join("\n")}`),
      `See the full report, or turn these emails off: ${url}`,
    ].join("\n\n"),
    html: layout(
      `Progress report for ${domain}`,
      [
        `Hi ${escapeHtml(name)},`,
        escapeHtml(intro),
        ...sections.map(
          (s) => `<strong>${escapeHtml(s.heading)}</strong><br>${s.items.map((i) => `&bull; ${escapeHtml(i)}`).join("<br>")}`,
        ),
      ],
      { label: "See the full report", url },
      ` <a href="${escapeHtml(url)}" style="color:#64748b">Turn off progress emails</a>`,
    ),
  };
}

export function paymentIssueEmail(to: string, name: string, domain: string): EmailMessage {
  const url = `${appUrl()}/dashboard/billing`;
  return {
    to,
    subject: `Action needed: payment issue for ${domain}`,
    text: `Hi ${name},\n\nWe couldn't process the latest payment for your ${domain} plan, so automation is paused. Update your payment method to resume:\n\n${url}`,
    html: layout(
      "We couldn't process your payment",
      [
        `Hi ${escapeHtml(name)},`,
        `The latest payment for <strong>${escapeHtml(domain)}</strong> failed, so AEO automation is paused.`,
        "Update your payment method to resume monitoring and fixes.",
      ],
      { label: "Update payment method", url },
    ),
  };
}
