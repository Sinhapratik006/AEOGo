import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { agencies, agencyCheckouts, type Agency } from "@/db/schema";
import { agencySiteCount } from "@/lib/agency-billing";
import { AGENCY_TIERS, CREDIT_PACKS, type CreditPackId } from "@/lib/agency-plans";
import type { AgencyTierId } from "@/lib/constants";
import { productIdForPack, productIdForTier } from "@/lib/dodo";
import { appUrl } from "@/lib/env";
import { HttpError } from "./api";
import { createDodoSession } from "./checkout";
import type { SessionUser } from "./session";

export async function findAgency(userId: string): Promise<Agency | null> {
  const [agency] = await getDb().select().from(agencies).where(eq(agencies.ownerUserId, userId));
  return agency ?? null;
}

export async function requireAgency(userId: string): Promise<Agency> {
  const agency = await findAgency(userId);
  if (!agency) throw new HttpError(404, "NOT_FOUND", "You don't have an agency plan yet.");
  return agency;
}

/** The product to sell, or a clear error while it hasn't been set up. */
export function requireProduct(productId: string | null): string {
  if (!productId) throw new HttpError(503, "NOT_AVAILABLE", "This isn't available yet. Please try again later.");
  return productId;
}

/** Throws when the agency has more client websites than the tier allows. */
export async function assertSitesFit(agencyId: string, tier: AgencyTierId): Promise<void> {
  const { maxSites, name } = AGENCY_TIERS[tier];
  if (maxSites === null) return;
  const sites = await agencySiteCount(agencyId);
  if (sites > maxSites) {
    throw new HttpError(409, "TOO_MANY_SITES", `${name} covers ${maxSites} client websites and you have ${sites}. Remove ${sites - maxSites} first.`);
  }
}

/** Starts a hosted checkout for an agency plan or a credit top-up and returns its address. */
export async function createAgencyCheckout(
  user: SessionUser,
  agency: Agency,
  item: { tier: AgencyTierId } | { pack: CreditPackId },
): Promise<string> {
  const isPlan = "tier" in item;
  const productId = requireProduct(isPlan ? productIdForTier(item.tier) : productIdForPack(item.pack));
  const session = await createDodoSession(user, {
    product_cart: [{ product_id: productId, quantity: 1 }],
    // No query string here: Dodo appends its own to this URL.
    return_url: `${appUrl()}/dashboard/agency/checkout`,
    cancel_url: `${appUrl()}/dashboard/agency`,
    // Set server-side and not editable by the customer, so webhooks can trust it.
    metadata: { agency_id: agency.id, user_id: user.id, ...(isPlan ? { agency_tier: item.tier } : { credit_pack: item.pack }) },
    feature_flags: { redirect_immediately: true },
  });
  await getDb()
    .insert(agencyCheckouts)
    .values({
      id: session.id,
      agencyId: agency.id,
      kind: isPlan ? "plan" : "topup",
      productId,
      credits: isPlan ? null : CREDIT_PACKS[item.pack].credits,
    });
  return session.url;
}
