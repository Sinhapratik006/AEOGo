import { findReport, logoResponse } from "@/lib/server/reports";

/** The agency's logo for one of its client reports. */
export async function GET(_req: Request, ctx: RouteContext<"/r/[token]/logo">) {
  const { token } = await ctx.params;
  return logoResponse((await findReport(token))?.agency ?? null);
}
