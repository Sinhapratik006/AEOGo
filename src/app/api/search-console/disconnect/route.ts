import { assertSameOrigin, ok, requireApiUser, withApi } from "@/lib/server/api";
import { disconnectSearchConsole } from "@/lib/server/search-console";

/** Removes the user's Search Console connection and revokes it at Google. */
export const POST = withApi(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireApiUser();
  await disconnectSearchConsole(user.id);
  return ok();
});
