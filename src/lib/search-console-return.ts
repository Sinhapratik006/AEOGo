import { safeNextPath } from "./url";

/** Where to send the user after connecting Search Console: a dashboard page only, or null. */
export function searchConsoleReturnPath(value: unknown): string | null {
  const path = safeNextPath(value);
  return path && (path === "/dashboard" || path.startsWith("/dashboard/") || path.startsWith("/dashboard?")) ? path : null;
}
