import { appUrl } from "../src/lib/env";
import { SITE_PAGES } from "../src/lib/site-pages";
import { loadEnv } from "./load-env";

// Public by design: search engines verify it against public/<key>.txt.
const KEY = "8527a86006d583a4f9209863ea7c9e29";

/** Tells Bing, Yandex and other IndexNow engines that the public pages changed. Run after a deploy. */
async function main() {
  loadEnv();
  const base = appUrl();
  if (!base.startsWith("https://")) throw new Error(`APP_URL must be the public https:// URL (got ${base})`);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(base).host,
      key: KEY,
      keyLocation: `${base}/${KEY}.txt`,
      urlList: SITE_PAGES.map((p) => `${base}${p.path}`),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`IndexNow returned ${res.status}: ${await res.text()}`);
  console.log(`[indexnow] submitted ${SITE_PAGES.length} URLs (${res.status})`);
}

main().catch((err) => {
  console.error("[indexnow] failed:", err);
  process.exit(1);
});
