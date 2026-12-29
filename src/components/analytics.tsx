"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { REPORT_PATH } from "@/lib/constants";

/** Page statistics, except for client reports: their address is what gives access to them. */
export function Analytics() {
  return <VercelAnalytics beforeSend={(event) => (new URL(event.url).pathname.startsWith(REPORT_PATH) ? null : event)} />;
}
