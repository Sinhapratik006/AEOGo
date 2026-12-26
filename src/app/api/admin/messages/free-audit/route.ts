import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { messages } from "@/db/schema";
import { fillPlaceholders, type FreeAuditMessage } from "@/lib/free-audit-message";
import { rateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiAdmin, str, tooManyRequests, withApi } from "@/lib/server/api";
import { saveFreeAuditMessage } from "@/lib/server/free-audit-message";
import { BODY_MAX, SUBJECT_MAX } from "@/lib/server/messages";

function readMessage(body: Record<string, unknown>): FreeAuditMessage {
  const subject = str(body.subject, SUBJECT_MAX + 1);
  const text = str(body.body, BODY_MAX + 1);
  if (!subject) throw new HttpError(400, "VALIDATION_ERROR", "Please enter a subject.", { field: "subject" });
  if (subject.length > SUBJECT_MAX)
    throw new HttpError(400, "VALIDATION_ERROR", `Subject must be at most ${SUBJECT_MAX} characters.`, { field: "subject" });
  if (!text) throw new HttpError(400, "VALIDATION_ERROR", "Please write a message.", { field: "body" });
  if (text.length > BODY_MAX)
    throw new HttpError(400, "VALIDATION_ERROR", `Message must be at most ${BODY_MAX} characters.`, { field: "body" });
  return { enabled: body.enabled !== false, subject, body: text };
}

/** Saves the automatic message sent after a user's first free audit. */
export const PATCH = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const admin = await requireApiAdmin();
  await saveFreeAuditMessage(admin.id, readMessage(await readJsonBody(req, 32_768)));
  return ok();
});

/** Sends the message as written (not yet saved) to the admin's own inbox, to preview it. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const admin = await requireApiAdmin();
  const limit = await rateLimit(`admin-message:${admin.id}`, 30, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds, "You've sent a lot of messages. Please wait before sending more.");
  const message = readMessage(await readJsonBody(req, 32_768));
  const values = { name: admin.name.trim().split(/\s+/)[0] || "there", domain: "example.com" };
  await getDb().insert(messages).values({
    batchId: randomUUID(),
    userId: admin.id,
    senderId: admin.id,
    subject: `[Test] ${fillPlaceholders(message.subject, values)}`.slice(0, SUBJECT_MAX),
    body: fillPlaceholders(message.body, values).slice(0, BODY_MAX),
  });
  return ok({}, 201);
});
