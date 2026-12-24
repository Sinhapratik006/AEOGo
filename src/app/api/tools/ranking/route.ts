import { diagnoseRanking } from "@/lib/aeo/ranking";
import { HttpError, ok, withApi } from "@/lib/server/api";
import { readToolRequest } from "@/lib/server/free-tools";

export const maxDuration = 60;

/** Free "why isn't my site ranking?" diagnosis, for the public tool page. */
export const POST = withApi(async (req: Request) => {
  const url = await readToolRequest(req, "ranking", { perIp: 10, perSite: 20, global: 300 });
  const outcome = await diagnoseRanking(url);
  if (!outcome.ok) throw new HttpError(422, "CHECK_FAILED", outcome.error);
  return ok({ result: outcome.result });
});
