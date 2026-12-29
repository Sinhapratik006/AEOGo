import { LOGO_MAX_BYTES } from "@/lib/branding";
import { requireAgency } from "@/lib/server/agency";
import { assertSameOrigin, ok, readJsonBody, requireApiUser, str, withApi } from "@/lib/server/api";
import { saveBranding } from "@/lib/server/reports";

/** Saves how the agency's client reports look. The logo is sent as base64, a third larger than the file. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  const agency = await requireAgency(user.id);
  const body = await readJsonBody(req, Math.ceil(LOGO_MAX_BYTES * 1.4));
  await saveBranding(agency, {
    displayName: str(body.displayName, 100),
    accentColor: str(body.accentColor, 7),
    logo: body.logo === null || typeof body.logo === "string" ? body.logo : undefined,
  });
  return ok();
});
