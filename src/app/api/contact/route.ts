import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { CONTACT_MESSAGE_MAX } from "@/lib/constants";
import { contactEmail, sendEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  clientIp,
  HttpError,
  isValidEmail,
  ok,
  readJsonBody,
  str,
  tooManyRequests,
  withApi,
} from "@/lib/server/api";

/** CONTACT_EMAIL if set, otherwise every admin account. */
async function contactRecipients(): Promise<string[]> {
  const configured = process.env.CONTACT_EMAIL?.trim();
  if (configured) return [configured];
  const admins = await getDb().select({ email: users.email }).from(users).where(eq(users.isAdmin, true));
  return admins.map((a) => a.email);
}

/** Public contact form. Unlike other emails, a failure is reported so messages never disappear silently. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const body = await readJsonBody(req, 32_768);
  const name = str(body.name, 100).replace(/\s+/g, " ");
  const email = str(body.email, 254);
  const message = str(body.message, CONTACT_MESSAGE_MAX);
  if (!name) throw new HttpError(400, "VALIDATION_ERROR", "Please enter your name.");
  if (!isValidEmail(email)) throw new HttpError(400, "VALIDATION_ERROR", "Please enter a valid email address.");
  if (!message) throw new HttpError(400, "VALIDATION_ERROR", "Please enter a message.");

  const byIp = await rateLimit(`contact:ip:${clientIp(req) ?? "unknown"}`, 5, 60 * 60);
  if (!byIp.ok) throw tooManyRequests(byIp.retryAfterSeconds);
  const global = await rateLimit("contact:global", 100, 60 * 60);
  if (!global.ok) throw tooManyRequests(global.retryAfterSeconds);

  const canSend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const recipients = await contactRecipients();
  if (recipients.length === 0 || (!canSend && process.env.NODE_ENV === "production")) {
    console.error("[contact] not configured: set RESEND_API_KEY, EMAIL_FROM and CONTACT_EMAIL (or create an admin user)");
    throw new HttpError(503, "NOT_CONFIGURED", "We can't receive messages right now. Please try again later.");
  }

  // One email per recipient, so admins don't see each other's addresses.
  const results = await Promise.allSettled(recipients.map((to) => sendEmail(contactEmail(to, name, email, message))));
  for (const r of results) if (r.status === "rejected") console.error("[contact] failed to send", r.reason);
  if (results.every((r) => r.status === "rejected")) {
    throw new HttpError(502, "EMAIL_FAILED", "We couldn't send your message. Please try again in a moment.");
  }
  return ok();
});
