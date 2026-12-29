import "server-only";
import { APIError as DodoAPIError } from "dodopayments";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { checkoutSessions, websites } from "@/db/schema";
import type { BillingInterval, PlanId } from "@/lib/constants";
import { getDodo, productEnvName, productIdForPlan } from "@/lib/dodo";
import { appUrl, ConfigError } from "@/lib/env";
import { HttpError } from "./api";
import type { SessionUser } from "./session";

/**
 * Throws unless the plan can be bought with this billing interval. A missing yearly product is
 * a plain "not available yet" for the customer; a missing monthly one is a server setup error.
 */
export function assertProductAvailable(plan: PlanId, interval: BillingInterval): void {
  if (productIdForPlan(plan, interval)) return;
  if (interval === "yearly") {
    throw new HttpError(503, "YEARLY_UNAVAILABLE", "Yearly billing isn't available for this plan yet. Choose monthly billing instead.", {
      field: "interval",
    });
  }
  throw new ConfigError(`${productEnvName(plan, interval)} is not set`);
}

type CheckoutParams = Omit<Parameters<ReturnType<typeof getDodo>["checkoutSessions"]["create"]>[0], "customer">;

/** Creates a Dodo hosted checkout for the user. */
export async function createDodoSession(user: SessionUser, params: CheckoutParams): Promise<{ id: string; url: string }> {
  const dodo = getDodo();
  const newCustomer = { email: user.email, name: user.name };
  let session;
  try {
    session = await dodo.checkoutSessions.create({
      ...params,
      customer: user.dodoCustomerId ? { customer_id: user.dodoCustomerId } : newCustomer,
    });
  } catch (err) {
    // A stored customer id can be invalid after switching between test and live mode.
    const customerRejected = err instanceof DodoAPIError && (err.status === 404 || err.status === 422 || err.status === 400);
    if (!user.dodoCustomerId || !customerRejected) throw err;
    console.warn("[checkout] stored Dodo customer id was rejected, retrying with email", { userId: user.id });
    session = await dodo.checkoutSessions.create({ ...params, customer: newCustomer });
  }
  if (!session.checkout_url) throw new Error("Dodo Payments did not return a checkout URL");
  return { id: session.session_id, url: session.checkout_url };
}

/**
 * Creates a Dodo hosted checkout for one website subscription and records the
 * session so the resulting payment can always be traced back to the website.
 */
export async function createCheckoutForWebsite(
  user: SessionUser,
  website: { id: string; domain: string; url: string },
  plan: PlanId,
  interval: BillingInterval = "monthly",
): Promise<string> {
  assertProductAvailable(plan, interval);
  const productId = productIdForPlan(plan, interval)!;

  const base = appUrl();
  const session = await createDodoSession(user, {
    product_cart: [{ product_id: productId, quantity: 1 }],
    // No query string here: Dodo appends ?subscription_id=...&status=... to this URL.
    return_url: `${base}/dashboard/checkout/${website.id}`,
    cancel_url: `${base}/dashboard/websites/${website.id}?checkout=cancelled`,
    // Set server-side and not editable by the customer, so webhooks can trust it.
    metadata: {
      website_id: website.id,
      user_id: user.id,
      plan,
      billing_interval: interval,
      website_domain: website.domain,
      website_url: website.url,
    },
    feature_flags: { redirect_immediately: true },
  });

  await getDb().transaction(async (tx) => {
    await tx.insert(checkoutSessions).values({
      id: session.id,
      websiteId: website.id,
      userId: user.id,
      plan,
      productId,
    });
    await tx
      .update(websites)
      .set({ checkoutSessionId: session.id, updatedAt: new Date() })
      .where(eq(websites.id, website.id));
  });
  return session.url;
}
