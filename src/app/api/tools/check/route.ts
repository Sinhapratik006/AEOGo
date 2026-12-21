import { quickCheck } from "@/lib/aeo/free-tools";
import { HttpError, ok, withApi } from "@/lib/server/api";
import { readToolRequest } from "@/lib/server/free-tools";

export const maxDuration = 60;

/** Free AEO, SEO and GEO check of a website's homepage, for the public tool pages. */
export const POST = withApi(async (req: Request) => {
  const url = await readToolRequest(req, "check", { perIp: 10, perSite: 20, global: 300 });
  const outcome = await quickCheck(url);
  if (!outcome.ok) throw new HttpError(422, "CHECK_FAILED", outcome.error);
  return ok({ result: outcome.result });
});
