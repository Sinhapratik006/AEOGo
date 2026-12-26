import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appUrl, isHttpsApp } from "@/lib/env";
import { authorizeUrl, GITHUB_STATE_COOKIE, githubAppConfig, installUrl } from "@/lib/server/github-app";
import { getSessionUser } from "@/lib/server/session";

const COOKIE_OPTS = { httpOnly: true, secure: isHttpsApp(), sameSite: "lax" as const, path: "/", maxAge: 900 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Starts connecting GitHub for a website: sign in with GitHub (to prove which installations the user
 * can access), or with `install=1` go straight to installing the app on more repositories.
 */
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const websiteId = params.get("website") ?? "";
  const back = UUID.test(websiteId) ? `/dashboard/websites/${websiteId}?tab=fixes` : "/dashboard";
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, appUrl()), 302);
  if (!UUID.test(websiteId)) return NextResponse.redirect(new URL("/dashboard", appUrl()), 302);
  if (!githubAppConfig()) return NextResponse.redirect(new URL(`${back}&github_error=not_configured`, appUrl()), 302);

  const nonce = randomBytes(24).toString("base64url");
  (await cookies()).set(GITHUB_STATE_COOKIE, JSON.stringify({ nonce, websiteId, userId: user.id }), COOKIE_OPTS);
  const target = params.get("install") === "1" ? installUrl(nonce) : authorizeUrl(nonce, `${appUrl()}/api/github/callback`);
  return NextResponse.redirect(target, 302);
}
