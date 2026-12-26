import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appUrl, isHttpsApp } from "@/lib/env";
import { authorizeUrl, GITHUB_SECTION, GITHUB_STATE_COOKIE, githubAppConfig, installUrl, withParam } from "@/lib/server/github-app";
import { getSessionUser } from "@/lib/server/session";

const COOKIE_OPTS = { httpOnly: true, secure: isHttpsApp(), sameSite: "lax" as const, path: "/", maxAge: 900 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Starts connecting GitHub (`website` to come back with that website picked): sign in with GitHub (to prove which installations the user
 * can access), or with `install=1` go straight to installing the app on more repositories.
 */
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const websiteId = params.get("website") ?? "";
  // Back to the GitHub section, with the website picked if there was one.
  const back = UUID.test(websiteId) ? `${GITHUB_SECTION}?site=${websiteId}` : GITHUB_SECTION;
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, appUrl()), 302);
  if (!githubAppConfig()) return NextResponse.redirect(new URL(withParam(back, "github_error=not_configured"), appUrl()), 302);

  const nonce = randomBytes(24).toString("base64url");
  (await cookies()).set(GITHUB_STATE_COOKIE, JSON.stringify({ nonce, back, userId: user.id }), COOKIE_OPTS);
  const target = params.get("install") === "1" ? installUrl(nonce) : authorizeUrl(nonce, `${appUrl()}/api/github/callback`);
  return NextResponse.redirect(target, 302);
}
