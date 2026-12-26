import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { githubConnections, websites } from "@/db/schema";
import { assertSameOrigin, ok, requireApiUser, withApi } from "@/lib/server/api";

/**
 * Forgets the user's GitHub connection and every website's repository choice. The app stays
 * installed on GitHub until they uninstall it there.
 */
export const DELETE = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  await getDb().transaction(async (tx) => {
    await tx.delete(githubConnections).where(eq(githubConnections.userId, user.id));
    await tx
      .update(websites)
      .set({ githubRepo: null, githubInstallationId: null, updatedAt: new Date() })
      .where(eq(websites.userId, user.id));
  });
  return ok();
});
