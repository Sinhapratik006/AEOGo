import "server-only";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeWebsiteUrl } from "@/lib/url";
import { assertSameOrigin, clientIp, HttpError, readJsonBody, str, tooManyRequests } from "./api";

interface ToolLimits {
  /** Requests per visitor per hour. */
  perIp: number;
  /** Requests for the same website per hour, so the tools can't be used to flood a site. */
  perSite: number;
  /** All requests per hour, to cap the server's total crawling. */
  global: number;
}

/** Validates a public tool request and applies its rate limits. Returns the normalized site URL. */
export async function readToolRequest(req: Request, tool: string, limits: ToolLimits): Promise<string> {
  assertSameOrigin(req);
  const body = await readJsonBody(req, 4096);
  const normalized = normalizeWebsiteUrl(str(body.url, 2048));
  if (!normalized.ok) throw new HttpError(400, "VALIDATION_ERROR", normalized.error);

  const hour = 60 * 60;
  const message = "You've reached the limit for free checks. Please try again later, or sign up for full audits.";
  const byIp = await rateLimit(`tool:${tool}:ip:${clientIp(req) ?? "unknown"}`, limits.perIp, hour);
  if (!byIp.ok) throw tooManyRequests(byIp.retryAfterSeconds, message);
  const bySite = await rateLimit(`tool:${tool}:site:${normalized.domain.replace(/^www\./, "")}`, limits.perSite, hour);
  if (!bySite.ok) throw tooManyRequests(bySite.retryAfterSeconds, "This website was checked many times in the last hour. Please try again later.");
  const global = await rateLimit(`tool:${tool}:global`, limits.global, hour);
  if (!global.ok) throw tooManyRequests(global.retryAfterSeconds, "Our free tools are busy right now. Please try again in a few minutes.");
  return normalized.url;
}
