import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { agencyCheckouts } from "@/db/schema";
import { syncAgencyFromDodo } from "@/lib/agency-billing";
import { ConfigError } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { requireAgency } from "@/lib/server/agency";
import { assertSameOrigin, ok, requireApiUser, withApi } from "@/lib/server/api";

/**
 * Called after a checkout or plan change. Verifies payments directly with Dodo, so they count even
 * if the webhook is slow or not configured yet. `done`: the latest checkout has been applied.
 */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const latest = async () =>
    (
      await getDb()
        .select({ completedAt: agencyCheckouts.completedAt })
        .from(agencyCheckouts)
        .where(eq(agencyCheckouts.agencyId, agency.id))
        .orderBy(desc(agencyCheckouts.createdAt))
        .limit(1)
    )[0];

  if ((await rateLimit(`agency-sync:${agency.id}`, 30, 60)).ok) {
    try {
      await syncAgencyFromDodo(agency);
    } catch (err) {
      if (err instanceof ConfigError) throw err;
      console.warn("[agency] could not verify payments with Dodo yet", (err as Error).message);
    }
  }
  return ok({ done: Boolean((await latest())?.completedAt) });
});
