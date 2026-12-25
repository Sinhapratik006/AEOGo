import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appUrl, isHttpsApp } from "@/lib/env";
import { newCodeVerifier } from "@/lib/server/google";
import { SEARCH_CONSOLE_COOKIE, searchConsoleAuthUrl } from "@/lib/server/search-console";
import { getSessionUser } from "@/lib/server/session";
import { searchConsoleReturnPath } from "@/lib/search-console-return";

const COOKIE_OPTS = { httpOnly: true, secure: isHttpsApp(), sameSite: "lax" as const, path: "/", maxAge: 600 } as const;

/**
 * Starts the read-only Search Console OAuth flow. `return` is the dashboard page to come back to
 * (Settings, a website's Search questions tab or the admin Search Console page).
 */
export async function GET(req: Request): Promise<Response> {
  const back = searchConsoleReturnPath(new URL(req.url).searchParams.get("return")) ?? "/dashboard/seo-analytics";
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, appUrl()), 302);
  }
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_CONFIGURED", message: "Google is not configured on this server." } },
      { status: 503 },
    );
  }

  const state = randomBytes(32).toString("base64url");
  const codeVerifier = newCodeVerifier();
  const store = await cookies();
  store.set("google_oauth_state", state, COOKIE_OPTS);
  store.set("google_oauth_code_verifier", codeVerifier, COOKIE_OPTS);
  store.set(SEARCH_CONSOLE_COOKIE, back, COOKIE_OPTS);
  // Leftovers from an abandoned sign-in round trip must not change how the callback behaves.
  store.set("google_oauth_connect", "", { ...COOKIE_OPTS, maxAge: 0 });
  store.set("google_oauth_next", "", { ...COOKIE_OPTS, maxAge: 0 });

  return NextResponse.redirect(searchConsoleAuthUrl({ state, codeVerifier }).toString(), 302);
}
