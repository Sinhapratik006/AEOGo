import { generateLlmsTxt } from "@/lib/aeo/free-tools";
import { HttpError, ok, withApi } from "@/lib/server/api";
import { readToolRequest } from "@/lib/server/free-tools";

export const maxDuration = 60;

/** Free llms.txt generator for the public tool page. */
export const POST = withApi(async (req: Request) => {
  const url = await readToolRequest(req, "llms", { perIp: 5, perSite: 10, global: 100 });
  const outcome = await generateLlmsTxt(url);
  if (!outcome.ok) throw new HttpError(422, "GENERATION_FAILED", outcome.error);
  return ok({ result: outcome.result });
});
