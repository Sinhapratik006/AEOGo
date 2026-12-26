import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { githubConnections } from "@/db/schema";
import { appUrl, isHttpsApp } from "@/lib/env";
import {
  exchangeCode,
  GITHUB_STATE_COOKIE,
  GithubError,
  installUrl,
  safeGithubReturn,
  userInstallations,
  withParam,
} from "@/lib/server/github-app";
import { getSessionUser } from "@/lib/server/session";

const COOKIE_OPTS = { httpOnly: true, secure: isHttpsApp(), sameSite: "lax" as const, path: "/" } as const;

function sameString(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * GitHub sends the user here after signing in, and after installing the app (the app asks for user
 * authorization during installation). Records which installations the user can access, then goes
 * back to the website's fixes, or on to installing the app if they have none yet.
 */
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const store = await cookies();
  let saved: { nonce?: string; back?: string; userId?: string } = {};
  try {
    saved = JSON.parse(store.get(GITHUB_STATE_COOKIE)?.value ?? "{}");
  } catch {
    saved = {};
  }
  const back = safeGithubReturn(saved.back);
  const fail = (code: string) => {
    store.set(GITHUB_STATE_COOKIE, "", { ...COOKIE_OPTS, maxAge: 0 });
    return NextResponse.redirect(new URL(withParam(back, `github_error=${code}`), appUrl()), 302);
  };

  const user = await getSessionUser();
  const state = params.get("state") ?? "";
  const stateOk = Boolean(user && saved.nonce && state && sameString(state, saved.nonce) && saved.userId === user.id);
  if (!stateOk && user && params.get("setup_action")) {
    // Back from installing (or changing) the app without a usable state, e.g. it was installed from
    // GitHub's own pages. Start a fresh sign-in: GitHub skips the prompt for an app the user has
    // already authorized, so this just records the new installation. Sign-in redirects never carry
    // setup_action, so this can't loop.
    const website = back.match(/[?&]site=([0-9a-f-]{36})/i)?.[1];
    return NextResponse.redirect(new URL(`/api/github/connect${website ? `?website=${website}` : ""}`, appUrl()), 302);
  }
  if (!stateOk || !user) return fail("state");
  if (params.get("error")) return fail("denied");
  const code = params.get("code");
  if (!code) {
    // Installed without the sign-in step: sign in now to confirm access.
    const website = back.match(/[?&]site=([0-9a-f-]{36})/i)?.[1];
    return NextResponse.redirect(new URL(`/api/github/connect${website ? `?website=${website}` : ""}`, appUrl()), 302);
  }

  try {
    const token = await exchangeCode(code, `${appUrl()}/api/github/callback`);
    const { login, installationIds } = await userInstallations(token);
    const now = new Date();
    await getDb()
      .insert(githubConnections)
      .values({ userId: user.id, githubLogin: login, installationIds, updatedAt: now })
      .onConflictDoUpdate({ target: githubConnections.userId, set: { githubLogin: login, installationIds, updatedAt: now } });
    // No installation yet: install the app, which comes back here signed in. Keep the state cookie.
    if (installationIds.length === 0) return NextResponse.redirect(installUrl(saved.nonce!), 302);
  } catch (err) {
    console.warn("[github] callback failed", err instanceof Error ? err.message : err);
    return fail(err instanceof GithubError && err.status === 400 ? "signin" : "github");
  }
  store.set(GITHUB_STATE_COOKIE, "", { ...COOKIE_OPTS, maxAge: 0 });
  return NextResponse.redirect(new URL(withParam(back, "github=connected"), appUrl()), 302);
}
