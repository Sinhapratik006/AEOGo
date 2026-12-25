import { and, eq, sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";

// Public MRR, shown on the founder's portfolio. Only the total in USD: no customers or plans.
// Every plan bills monthly, so MRR is the sum of active subscriptions' recurring amounts.
// Dodo stores amounts in cents. Duplicate subscriptions (a second one paid for the same
// website) are left out so a mistake is never counted as revenue.
const TTL_MS = 10 * 60_000;
let cache: { mrr: number; at: number } | null = null;

export async function GET() {
  await connection();
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      const [row] = await getDb()
        .select({ cents: sql<string | null>`sum(${subscriptions.recurringAmount})` })
        .from(subscriptions)
        .where(
          and(
            eq(subscriptions.status, "active"),
            eq(subscriptions.isDuplicate, false),
            sql`upper(coalesce(${subscriptions.currency}, 'USD')) = 'USD'`,
          ),
        );
      cache = { mrr: Math.round(Number(row?.cents ?? 0) / 100), at: Date.now() };
    }
    return Response.json(
      { mrr: cache.mrr, currency: "USD", updatedAt: new Date(cache.at).toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    console.error("[stats] MRR query failed", err);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
