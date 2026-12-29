import { NextResponse, type NextRequest } from "next/server";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { REPORT_PATH, SESSION_COOKIE } from "@/lib/constants";
import { appUrl } from "@/lib/env";
import { findReportHost, hostnameOf } from "@/lib/report-host";

/** An agency's own domain serves its client reports and nothing else of ours. Null: not an agency's domain. */
async function reportDomainResponse(request: NextRequest): Promise<NextResponse | null> {
  const headers = { "Cache-Control": "no-store" };
  let host;
  try {
    host = await findReportHost(hostnameOf(request.headers.get("host")));
  } catch (err) {
    // Showing our own website on an agency's domain would be worse.
    console.error("[proxy] couldn't look up the domain", err);
    return new NextResponse("Please try again in a moment.", { status: 503, headers });
  }
  if (!host) return null;
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith(REPORT_PATH)) {
    return new NextResponse("There's nothing here. To see a report, open the full link you were sent.", { status: 404, headers });
  }
  // After moving to a plan without white label, links that clients already have keep working.
  if (!AGENCY_TIERS[host.tier].whiteLabel) return NextResponse.redirect(new URL(pathname, appUrl()));
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  const response = await reportDomainResponse(request);
  if (response) return response;
  /*
   * Optimistic check only: sends visitors without a session cookie to /login.
   * Real authorization happens in the data layer (requireUser / requireApiUser).
   */
  if (!/^\/dashboard(\/|$)/.test(request.nextUrl.pathname) || request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const loginUrl = new URL("/login", appUrl());
  loginUrl.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    // Agencies' report domains. Our own address is left out, so its cached pages stay fast.
    // This must be a constant, so it can't come from APP_URL.
    {
      source: "/((?!_next/static/|_vercel/).*)",
      missing: [{ type: "host", value: "(?:www\\.)?crawlsite\\.si" }],
    },
  ],
};
