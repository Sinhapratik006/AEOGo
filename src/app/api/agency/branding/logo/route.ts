import { findAgency } from "@/lib/server/agency";
import { requireApiUser, withApi } from "@/lib/server/api";
import { logoResponse } from "@/lib/server/reports";

/** The signed-in agency's own logo, for the branding form. */
export const GET = withApi(async () => {
  const user = await requireApiUser();
  return logoResponse(await findAgency(user.id));
});
