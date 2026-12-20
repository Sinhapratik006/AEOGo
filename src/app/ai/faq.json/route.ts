import { FAQ_ITEMS } from "@/components/marketing/faq";
import { appUrl } from "@/lib/env";
import { sitePage } from "@/lib/site-pages";

export function GET() {
  return Response.json({ source: `${appUrl()}/#faq`, updated: sitePage("/").updated, faq: FAQ_ITEMS });
}
