import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies } from "@/db/schema";
import { CHECKOUT_ALLOWED_STATUSES, isAgencyTierId } from "@/lib/constants";
import { productIdForTier } from "@/lib/dodo";
import { rateLimit } from "@/lib/rate-limit";
import { assertSitesFit, createAgencyCheckout, findAgency, requireProduct } from "@/lib/server/agency";
import { assertSameOrigin, HttpError, ok, readJsonBody, requireApiUser, str, tooManyRequests, withApi } from "@/lib/server/api";

/** Creates the user's agency (or restarts an ended one) and starts a checkout for its plan. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const body = await readJsonBody(req);
  const name = str(body.name, 100);
  const tier = body.tier;
  if (!name) throw new HttpError(400, "VALIDATION_ERROR", "Enter your agency's name.", { field: "name" });
  if (!isAgencyTierId(tier)) throw new HttpError(400, "VALIDATION_ERROR", "Choose a plan.", { field: "tier" });
  requireProduct(productIdForTier(tier));

  const existing = await findAgency(user.id);
  if (existing && !CHECKOUT_ALLOWED_STATUSES.includes(existing.status)) {
    throw new HttpError(409, "ALREADY_SUBSCRIBED", "Your agency already has a plan. Change it instead.");
  }
  if (existing) await assertSitesFit(existing.id, tier);
  const limit = await rateLimit(`checkout:user:${user.id}`, 20, 60 * 60);
  if (!limit.ok) throw tooManyRequests(limit.retryAfterSeconds);

  const db = getDb();
  // The tier only takes effect once it's paid for; until then nothing can be used.
  const [agency] = existing
    ? await db.update(agencies).set({ name, updatedAt: new Date() }).where(eq(agencies.id, existing.id)).returning()
    : await db
        .insert(agencies)
        .values({ ownerUserId: user.id, name, tier })
        .onConflictDoUpdate({ target: agencies.ownerUserId, set: { name, updatedAt: new Date() } })
        .returning();
  return ok({ checkoutUrl: await createAgencyCheckout(user, agency, { tier }) }, 201);
});
