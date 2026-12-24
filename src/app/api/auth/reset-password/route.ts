import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { passwordResetTokens, sessions, users } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  clientIp,
  HttpError,
  ok,
  readJsonBody,
  str,
  tooManyRequests,
  withApi,
} from "@/lib/server/api";
import { hashPassword, validatePasswordStrength, verifyPetName } from "@/lib/server/password";
import { createSession, hashToken } from "@/lib/server/session";

export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const body = await readJsonBody(req);
  const token = str(body.token, 200);
  const password = typeof body.password === "string" ? body.password : "";
  const petName = typeof body.petName === "string" ? body.petName : "";
  if (!token) throw new HttpError(400, "INVALID_TOKEN", "This reset link is invalid or has expired.");
  const passwordProblem = validatePasswordStrength(password);
  if (passwordProblem) throw new HttpError(400, "VALIDATION_ERROR", passwordProblem, { field: "password" });

  const ip = clientIp(req);
  const limit = await rateLimit(`reset:ip:${ip ?? "unknown"}`, 20, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  const tokenId = hashToken(token);
  const passwordHash = await hashPassword(password);
  const result = await getDb().transaction(async (tx): Promise<{ userId: string } | { error: HttpError } | null> => {
    const now = new Date();
    const [row] = await tx
      .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId, petNameHash: users.petNameHash })
      .from(passwordResetTokens)
      .innerJoin(users, eq(users.id, passwordResetTokens.userId))
      .where(
        and(
          eq(passwordResetTokens.id, tokenId),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .for("update", { of: passwordResetTokens });
    if (!row) return null;
    // The emailed link alone isn't enough when the account has a pet name set.
    if (row.petNameHash && !(await verifyPetName(petName, row.petNameHash))) {
      // A few tries per link, then the link stops working, so the answer can't be guessed.
      const tries = await rateLimit(`reset:pet:${tokenId}`, 5, 60 * 60);
      if (!tries.ok) {
        await tx.update(passwordResetTokens).set({ usedAt: now }).where(eq(passwordResetTokens.id, row.id));
        return { error: new HttpError(400, "INVALID_TOKEN", "Too many wrong answers. This reset link no longer works: request a new one.") };
      }
      return { error: new HttpError(400, "WRONG_PET_NAME", "That pet name doesn't match. Check the spelling and try again.", { field: "petName" }) };
    }
    await tx.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, row.userId));
    // Burn this and every other outstanding reset link, and sign out everywhere.
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, row.userId), isNull(passwordResetTokens.usedAt)));
    await tx.delete(sessions).where(eq(sessions.userId, row.userId));
    return { userId: row.userId };
  });
  if (!result) throw new HttpError(400, "INVALID_TOKEN", "This reset link is invalid or has expired. Request a new one.");
  if ("error" in result) throw result.error;
  const { userId } = result;

  await createSession(userId, { ip, userAgent: req.headers.get("user-agent") });
  return ok();
});
