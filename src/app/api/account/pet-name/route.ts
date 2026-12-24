import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertSameOrigin,
  HttpError,
  ok,
  readJsonBody,
  requireApiUser,
  tooManyRequests,
  withApi,
} from "@/lib/server/api";
import { hashPetName, validatePetName, verifyPassword } from "@/lib/server/password";

/** Sets or changes the pet name asked on the password reset page. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const body = await readJsonBody(req);
  const petName = typeof body.petName === "string" ? body.petName.slice(0, 200) : "";
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword.slice(0, 1000) : "";

  const limit = await rateLimit(`pet-name-change:${user.id}`, 10, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  const problem = validatePetName(petName);
  if (problem) throw new HttpError(400, "VALIDATION_ERROR", problem, { field: "petName" });

  const db = getDb();
  const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id));
  // Accounts with a password confirm it, so someone using a signed-in device can't change the answer.
  if (row?.passwordHash && !(await verifyPassword(currentPassword, row.passwordHash))) {
    throw new HttpError(400, "INVALID_PASSWORD", "Your current password is incorrect.", { field: "currentPassword" });
  }

  await db.update(users).set({ petNameHash: await hashPetName(petName), updatedAt: new Date() }).where(eq(users.id, user.id));
  return ok();
});
