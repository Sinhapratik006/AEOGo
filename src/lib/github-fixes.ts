import { gunzipSync } from "node:zlib";
import type { DraftField } from "./constants";

/*
 * Turns a website's fixes into file changes in its repository. Pure: works on the repo's files in memory,
 * so the GitHub calls live elsewhere. Every change is an exact, verifiable text replacement or a new
 * file; anything that can't be placed safely is returned as a manual step for the developer instead.
 */

export interface RepoSnapshot {
  /** Every file path in the repo, relative to its root. */
  paths: string[];
  /** Contents of the text files we may edit, by path. */
  text: Map<string, string>;
}

export interface FixInput {
  id: string;
  field: DraftField;
  url: string;
  currentValue: string | null;
  proposed: string;
}

export interface FileChange {
  path: string;
  content: string;
  created: boolean;
}

export type FixOutcome =
  | { draft: FixInput; status: "changed"; path: string; summary: string; ai?: boolean }
  | { draft: FixInput; status: "manual"; reason: string };

export interface FixPlan {
  changes: FileChange[];
  outcomes: FixOutcome[];
}

const SKIP_DIRS = /(^|\/)(node_modules|\.git|\.next|\.nuxt|\.svelte-kit|\.astro|\.vercel|\.output|dist|build|out|coverage|vendor|bower_components|\.cache|tmp)\//;
const TEXT_EXT =
  /\.(html?|php|liquid|njk|hbs|handlebars|erb|ejs|pug|twig|jinja2?|j2|astro|vue|svelte|jsx?|tsx?|mjs|cjs|mdx?|json|ya?ml|toml|txt|xml)$/i;
const MAX_FILE_BYTES = 512 * 1024;

/** Whether a repo file is one we read and may edit. */
export function isEditablePath(path: string): boolean {
  if (SKIP_DIRS.test(path) || !TEXT_EXT.test(path)) return false;
  if (/\.min\.(js|css)$/i.test(path) || /(^|\/)(package-lock|yarn\.lock|pnpm-lock)/i.test(path)) return false;
  return true;
}

function octal(buf: Buffer, start: number, length: number): number {
  const raw = buf.subarray(start, start + length).toString("ascii").replace(/\0.*$/, "").trim();
  return raw ? parseInt(raw, 8) : 0;
}

function cString(buf: Buffer, start: number, length: number): string {
  const slice = buf.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? slice.length : end).toString("utf8");
}

/** Reads `path=` from a pax extended header. */
function paxPath(data: Buffer): string | null {
  const text = data.toString("utf8");
  let i = 0;
  while (i < text.length) {
    const space = text.indexOf(" ", i);
    if (space === -1) break;
    const length = parseInt(text.slice(i, space), 10);
    if (!length) break;
    const record = text.slice(space + 1, i + length - 1);
    if (record.startsWith("path=")) return record.slice(5);
    i += length;
  }
  return null;
}

/**
 * Reads a GitHub tarball (gzip'd tar with one top-level folder) into a snapshot. Only small UTF-8
 * files with editable extensions are kept as text; every path is listed.
 */
export function readTarball(gz: Buffer, maxUncompressed = 400 * 1024 * 1024): RepoSnapshot {
  const tar = gunzipSync(gz, { maxOutputLength: maxUncompressed });
  const paths: string[] = [];
  const text = new Map<string, string>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let offset = 0;
  let longName: string | null = null;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const size = octal(header, 124, 12);
    const type = String.fromCharCode(header[156] || 48);
    const dataStart = offset + 512;
    const data = tar.subarray(dataStart, dataStart + size);
    offset = dataStart + Math.ceil(size / 512) * 512;

    if (type === "x") {
      longName = paxPath(data);
      continue;
    }
    if (type === "L") {
      longName = data.toString("utf8").replace(/\0+$/, "");
      continue;
    }
    if (type === "g") continue;

    const prefix = cString(header, 345, 155);
    const name = longName ?? (prefix ? `${prefix}/${cString(header, 0, 100)}` : cString(header, 0, 100));
    longName = null;
    if (type !== "0" && type !== "7") continue;
    // Drop GitHub's "owner-repo-sha/" folder.
    const path = name.split("/").slice(1).join("/");
    if (!path || path.split("/").includes("..")) continue;
    paths.push(path);
    if (size > MAX_FILE_BYTES || !isEditablePath(path)) continue;
    try {
      text.set(path, decoder.decode(data));
    } catch {
      // Not UTF-8: leave it alone.
    }
  }
  return { paths, text };
}

/* ---------- escaping ---------- */

const HTML_LIKE = /\.(html?|php|liquid|njk|hbs|handlebars|erb|ejs|twig|jinja2?|j2|xml)$/i;

function htmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function htmlTextEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Ways a plain string may be written in source code, with the matching way to write the replacement. */
interface Encoding {
  open: string;
  close: string;
  encode: (s: string) => string | null;
}

function encodingsFor(path: string): Encoding[] {
  if (/\.(mdx?|ya?ml)$/i.test(path)) {
    // Front matter: `title: About us` (unquoted) as well as quoted values. Anything YAML would
    // read differently unquoted is left to the quoted forms.
    const plain = (s: string) => (/^[\s"'`>|&*!%@#[\]{},?-]|: | #|\s$/.test(s) ? null : s);
    return [
      { open: '"', close: '"', encode: (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') },
      { open: "'", close: "'", encode: (s) => s.replace(/'/g, "''") },
      { open: ": ", close: "\n", encode: plain },
      { open: ": ", close: "\r\n", encode: plain },
      { open: ">", close: "<", encode: (s) => (/[{}]/.test(s) ? null : htmlTextEscape(s)) },
    ];
  }
  if (HTML_LIKE.test(path)) {
    return [
      { open: '"', close: '"', encode: (s) => htmlEscape(s) },
      { open: "'", close: "'", encode: (s) => htmlEscape(s).replace(/'/g, "&#39;") },
      { open: ">", close: "<", encode: (s) => htmlTextEscape(s) },
    ];
  }
  return [
    { open: '"', close: '"', encode: (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') },
    { open: "'", close: "'", encode: (s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'") },
    { open: "`", close: "`", encode: (s) => s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${") },
    // JSX or markup text: braces would start an expression, so refuse those.
    { open: ">", close: "<", encode: (s) => (/[{}]/.test(s) ? null : htmlTextEscape(s)) },
  ];
}

/** Alternative spellings of the same text: apostrophes written as entities, for example. */
function spellings(path: string, value: string, encoding: Encoding): string[] {
  const base = encoding.encode(value);
  if (base === null) return [];
  const out = new Set([base]);
  if (encoding.open === ">" || HTML_LIKE.test(path)) {
    out.add(base.replace(/'/g, "&#39;"));
    out.add(base.replace(/'/g, "&apos;"));
    out.add(base.replace(/'/g, "&rsquo;"));
    out.add(base.replace(/'/g, "\u2019"));
    out.add(base.replace(/&amp;/g, "&"));
  }
  return [...out];
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    n++;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return n;
}

interface Hit {
  path: string;
  needle: string;
  replacement: string;
  count: number;
}

function findHits(files: Map<string, string>, from: string, to: string): Hit[] {
  const hits: Hit[] = [];
  for (const [path, content] of files) {
    for (const encoding of encodingsFor(path)) {
      const replacementBody = encoding.encode(to);
      if (replacementBody === null) continue;
      for (const spelling of spellings(path, from, encoding)) {
        const needle = `${encoding.open}${spelling}${encoding.close}`;
        const count = countOccurrences(content, needle);
        if (count) hits.push({ path, needle, replacement: `${encoding.open}${replacementBody}${encoding.close}`, count });
      }
    }
  }
  return hits;
}

const SEPARATORS = [" | ", " · ", " - ", " – ", " — ", " :: ", " : "];

/**
 * When the title comes from a template ("About · Brand"), the source holds only the page part.
 * Returns the page parts of the current and proposed text if both share the same brand part.
 */
export function titleCores(current: string, proposed: string): { from: string; to: string } | null {
  for (const sep of SEPARATORS) {
    const i = current.lastIndexOf(sep);
    if (i > 0) {
      const suffix = current.slice(i);
      if (proposed.endsWith(suffix) && proposed.length > suffix.length) {
        return { from: current.slice(0, i), to: proposed.slice(0, proposed.length - suffix.length) };
      }
    }
    const j = current.indexOf(sep);
    if (j > 0) {
      const prefix = current.slice(0, j + sep.length);
      if (proposed.startsWith(prefix) && proposed.length > prefix.length) {
        return { from: current.slice(j + sep.length), to: proposed.slice(prefix.length) };
      }
    }
  }
  return null;
}

function pagePath(url: string): string {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return url;
  }
}

/* ---------- planner ---------- */

const ROBOTS_GENERATORS = [
  /(^|\/)app\/robots\.(t|j)sx?$/,
  /(^|\/)app\/robots\.txt\/route\.(t|j)sx?$/,
  /(^|\/)pages\/robots\.txt\.(t|j)sx?$/,
  /(^|\/)pages\/api\/robots/,
  /(^|\/)src\/pages\/robots\.txt\.(t|j)s$/,
];
const LLMS_GENERATORS = [
  /(^|\/)app\/llms\.txt\/route\.(t|j)sx?$/,
  /(^|\/)pages\/llms\.txt\.(t|j)sx?$/,
  /(^|\/)src\/pages\/llms\.txt\.(t|j)s$/,
];

function depth(path: string): number {
  return path.split("/").length;
}

/** Where the site's static files are served from, if we can tell. */
function publicDir(paths: string[]): string | null {
  const visible = paths.filter((p) => !SKIP_DIRS.test(p));
  if (visible.some((p) => p.startsWith("public/"))) return "public/";
  if (visible.some((p) => p.startsWith("static/"))) return "static/";
  if (visible.includes("index.html")) return "";
  return null;
}

function rootFile(snapshot: RepoSnapshot, name: "robots.txt" | "llms.txt", generators: RegExp[]) {
  const generator = snapshot.paths.find((p) => !SKIP_DIRS.test(p) && generators.some((g) => g.test(p)));
  if (generator) return { generator } as const;
  const existing = snapshot.paths
    .filter((p) => !SKIP_DIRS.test(p) && (p === name || p.endsWith(`/${name}`)))
    .filter((p) => depth(p) <= 3)
    .sort((a, b) => depth(a) - depth(b));
  if (existing[0]) return { path: existing[0], created: false } as const;
  const dir = publicDir(snapshot.paths);
  return dir === null ? ({ unknown: true } as const) : ({ path: `${dir}${name}`, created: true } as const);
}

const HOMEPAGE_HTML = ["index.html", "public/index.html", "src/index.html", "static/index.html", "docs/index.html"];

/** Works out the file changes for a set of fixes. Later fixes see earlier changes. */
export function planFixes(snapshot: RepoSnapshot, fixes: FixInput[]): FixPlan {
  const files = new Map(snapshot.text);
  const touched = new Map<string, boolean>(); // path -> created
  const outcomes: FixOutcome[] = [];
  const write = (path: string, content: string, created: boolean) => {
    files.set(path, content);
    if (!touched.has(path)) touched.set(path, created);
  };

  // Text shared by several pages (a site-wide default) can't take a per-page value.
  const sharedCurrent = new Map<string, number>();
  for (const f of fixes) {
    if ((f.field === "title" || f.field === "description") && f.currentValue?.trim()) {
      const key = `${f.field}\n${f.currentValue.trim()}`;
      sharedCurrent.set(key, (sharedCurrent.get(key) ?? 0) + 1);
    }
  }

  for (const fix of fixes) {
    const where = pagePath(fix.url);
    if (fix.field === "title" || fix.field === "description") {
      const label = fix.field === "title" ? "title" : "meta description";
      const current = fix.currentValue?.trim() ?? "";
      const proposed = fix.proposed.trim();
      if (!current) {
        outcomes.push({ draft: fix, status: "manual", reason: `${where} has no ${label} yet, so there's nothing to replace. Add this one.` });
        continue;
      }
      if ((sharedCurrent.get(`${fix.field}\n${current}`) ?? 0) > 1) {
        outcomes.push({
          draft: fix,
          status: "manual",
          reason: `Several pages share the same ${label}, so it's probably a site-wide default. Give ${where} its own ${label}.`,
        });
        continue;
      }
      const attempts: Array<{ from: string; to: string; single: boolean }> = [{ from: current, to: proposed, single: false }];
      if (fix.field === "title") {
        const cores = titleCores(current, proposed);
        // A short page part could also be a menu label, so only accept a single occurrence.
        if (cores && cores.from.length >= 4) attempts.push({ ...cores, single: true });
      }
      let done = false;
      let reason = `Couldn't find the current ${label} of ${where} in the code. It may come from a CMS, a database or a template.`;
      for (const attempt of attempts) {
        const hits = findHits(files, attempt.from, attempt.to);
        if (hits.length === 0) continue;
        const paths = [...new Set(hits.map((h) => h.path))];
        const total = hits.reduce((n, h) => n + h.count, 0);
        if (paths.length > 1 || (attempt.single && total > 1)) {
          reason = `The current ${label} of ${where} appears in more than one place (${paths.slice(0, 3).join(", ")}), so we didn't guess which to change.`;
          break;
        }
        const path = paths[0];
        let content = files.get(path)!;
        for (const hit of hits) content = content.split(hit.needle).join(hit.replacement);
        write(path, content, false);
        outcomes.push({ draft: fix, status: "changed", path, summary: `${label[0].toUpperCase()}${label.slice(1)} of ${where}` });
        done = true;
        break;
      }
      if (!done) outcomes.push({ draft: fix, status: "manual", reason });
      continue;
    }

    if (fix.field === "robots_txt" || fix.field === "llms_txt") {
      const name = fix.field === "robots_txt" ? "robots.txt" : "llms.txt";
      const target = rootFile(snapshot, name, fix.field === "robots_txt" ? ROBOTS_GENERATORS : LLMS_GENERATORS);
      if ("generator" in target) {
        outcomes.push({ draft: fix, status: "manual", reason: `Your ${name} is generated by ${target.generator}. Update it there so it serves this content.` });
      } else if ("unknown" in target) {
        outcomes.push({ draft: fix, status: "manual", reason: `Couldn't tell which folder your site serves from, so add this as /${name} at the root of your site.` });
      } else {
        const content = fix.proposed.endsWith("\n") ? fix.proposed : `${fix.proposed}\n`;
        write(target.path, content, target.created);
        outcomes.push({ draft: fix, status: "changed", path: target.path, summary: target.created ? `New ${name}` : `Updated ${name}` });
      }
      continue;
    }

    if (fix.field === "jsonld") {
      const path = HOMEPAGE_HTML.find((p) => files.has(p));
      const html = path ? files.get(path)! : "";
      if (!path || !/<\/head>/i.test(html)) {
        outcomes.push({ draft: fix, status: "manual", reason: "Couldn't find a homepage HTML file with a <head>. Add this to the <head> of your homepage." });
        continue;
      }
      if (/application\/ld\+json/i.test(html)) {
        outcomes.push({ draft: fix, status: "manual", reason: `${path} already has JSON-LD. Merge this into it by hand rather than adding a second block.` });
        continue;
      }
      const block = /<script/i.test(fix.proposed) ? fix.proposed.trim() : `<script type="application/ld+json">\n${fix.proposed.trim()}\n</script>`;
      const indented = block.split("\n").map((line) => `    ${line}`).join("\n");
      write(path, html.replace(/<\/head>/i, `${indented}\n  </head>`), false);
      outcomes.push({ draft: fix, status: "changed", path, summary: "Organization schema (JSON-LD) on the homepage" });
      continue;
    }

    outcomes.push({
      draft: fix,
      status: "manual",
      reason:
        fix.field === "faq"
          ? `Add this FAQ section near the end of ${where}. The FAQ schema must match the visible text.`
          : fix.field === "keyword_section"
            ? `Add this keyword section to the main content of ${where}, after the opening content and before any FAQ or closing call to action.`
            : `Add this short answer right under the main heading of ${where}.`,
    });
  }

  const changes = [...touched.entries()].map(([path, created]) => ({ path, content: files.get(path)!, created }));
  return { changes, outcomes };
}

/* ---------- pull request text ---------- */

const BODY_LIMIT = 60_000;

function fence(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  const ticks = "`".repeat(longest + 1);
  return `${ticks}\n${text}\n${ticks}`;
}

export function pullRequestBody(domain: string, plan: FixPlan, dashboardUrl: string, opts: { automatic?: boolean } = {}): string {
  const changed = plan.outcomes.filter((o) => o.status === "changed");
  const manual = plan.outcomes.filter((o) => o.status === "manual");
  const lines = [
    `This pull request was opened by [CrawlSite.si](${dashboardUrl}) with fixes from the latest SEO, AEO and GEO audit of **${domain}**.`,
    "",
    "Please review the changes before merging. Nothing goes live until this is merged and deployed. Once it's merged, CrawlSite.si marks these fixes as applied and the next audit checks them.",
    "",
    ...(opts.automatic
      ? [
          `It was opened automatically after the audit finished. You can turn automatic pull requests off in the [GitHub section](${dashboardUrl}) of CrawlSite.si.`,
          "",
        ]
      : []),
  ];
  if (changed.length) {
    lines.push(`### Changed (${changed.length})`, "");
    if (changed.some((o) => o.ai)) {
      lines.push(
        "> [!NOTE]",
        "> Changes marked **placed by AI** add new content to your page files. AI was only allowed to insert, never to change existing code, but please check where the content sits, how it looks, and that the site still builds.",
        "",
      );
    }
    for (const o of changed) {
      lines.push(`- **${o.summary}** in \`${o.path}\``);
      if (o.draft.field === "title" || o.draft.field === "description") {
        lines.push(`  - Before: ${o.draft.currentValue ?? ""}`, `  - After: ${o.draft.proposed}`);
      }
    }
    lines.push("");
  }
  if (manual.length) {
    lines.push(`### To do by hand (${manual.length})`, "", "These couldn't be placed in the code safely, so here's what to change:", "");
    for (const o of manual) {
      lines.push(`<details><summary>${FIELD_SUMMARY[o.draft.field]} · ${pagePath(o.draft.url)}</summary>`, "", o.reason, "", fence(o.draft.proposed), "", "</details>", "");
    }
  }
  const body = lines.join("\n");
  return body.length > BODY_LIMIT ? `${body.slice(0, BODY_LIMIT)}\n\n…(cut short: see the full list in your CrawlSite.si dashboard)` : body;
}

const FIELD_SUMMARY: Record<DraftField, string> = {
  title: "Title",
  description: "Meta description",
  llms_txt: "llms.txt",
  robots_txt: "robots.txt",
  jsonld: "Schema markup",
  answer_summary: "Answer-first summary",
  faq: "FAQ section",
  keyword_section: "Keyword section",
};

/** A branch name unique to the minute, e.g. crawlsite/fixes-2026-12-26-1405. */
export function fixBranchName(now: Date): string {
  const iso = now.toISOString();
  return `crawlsite/fixes-${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}`;
}

/* ---------- AI content placement helpers ---------- */

const PAGE_EXT = "(tsx|jsx|ts|js|mdx|md|vue|svelte|astro|html?|php|liquid|njk|erb)";

/** Repo path with framework noise removed: src/, route groups and locale segments. */
function routeKey(path: string): string {
  return path
    .replace(/^src\//, "")
    .replace(/\([^/]+\)\//g, "")
    .replace(/\[(lang|locale|locales)\]\//g, "")
    .toLowerCase();
}

/** Source files that conventionally render a URL path, most likely first. */
export function pageFileCandidates(paths: string[], url: string): string[] {
  const route = pagePath(url).replace(/\/+$/, "").replace(/^\//, "").toLowerCase();
  const r = route ? `${route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}` : "";
  const patterns = route
    ? [
        new RegExp(`^app/${r}/page\\.${PAGE_EXT}$`),
        new RegExp(`^pages/${r}(/index)?\\.${PAGE_EXT}$`),
        new RegExp(`^routes/${r}/\\+page\\.svelte$`),
        new RegExp(`^(public/|static/|docs/)?${r}(\\.html?|/index\\.html?)$`),
        new RegExp(`^(content/|_pages/)?${r}(/_?index)?\\.mdx?$`),
      ]
    : [
        new RegExp(`^app/page\\.${PAGE_EXT}$`),
        new RegExp(`^pages/index\\.${PAGE_EXT}$`),
        /^routes\/\+page\.svelte$/,
        /^(public\/|static\/|docs\/)?index\.html?$/,
        /^(content\/)?_?index\.mdx?$/,
      ];
  const visible = paths.filter((p) => !SKIP_DIRS.test(p));
  const out: string[] = [];
  for (const pattern of patterns) {
    for (const p of visible) if (pattern.test(routeKey(p)) && !out.includes(p)) out.push(p);
  }
  return out;
}

function plainText(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/\{\s*["'`]\s*["'`]\s*\}/g, " ")
    .replace(/&(apos|#39|rsquo|lsquo);/g, "'")
    .replace(/&(quot|ldquo|rdquo);/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * The file that renders a page: by framework convention first, else the source file that contains
 * the most sentences of the page's visible text.
 */
export function findPageFile(paths: string[], files: Map<string, string>, url: string, pageText: string | null): string | null {
  const byRoute = pageFileCandidates(paths, url).find((p) => files.has(p));
  if (byRoute) return byRoute;
  if (!pageText) return null;
  const sentences = pageText
    .split(/(?<=[.!?])\s+/)
    .map(plainText)
    .filter((s) => s.length >= 30 && s.length <= 160)
    .slice(0, 12);
  if (!sentences.length) return null;
  let best: { path: string; hits: number } | null = null;
  for (const [path, content] of files) {
    if (!new RegExp(`\\.${PAGE_EXT}$`, "i").test(path)) continue;
    const text = plainText(content);
    const hits = sentences.filter((s) => text.includes(s)).length;
    if (hits && (!best || hits > best.hits)) best = { path, hits };
  }
  return best && (best.hits >= 2 || sentences.length === 1) ? best.path : null;
}

export interface InsertEdit {
  find: string;
  replace: string;
}

/**
 * Applies insert-only edits: each `find` must appear exactly once and its `replace` must keep it,
 * so existing code can never be removed or changed. Returns the new content, or why it was refused.
 */
export function applyInsertEdits(content: string, edits: InsertEdit[]): { content: string } | { error: string } {
  if (!edits.length) return { error: "no edits" };
  let next = content;
  for (const edit of edits) {
    if (!edit.find || edit.find.length < 3) return { error: "an edit had nothing to anchor to" };
    if (!edit.replace.includes(edit.find)) return { error: "an edit would have removed existing code" };
    if (edit.replace.length === edit.find.length) return { error: "an edit added nothing" };
    const count = countOccurrences(next, edit.find);
    if (count !== 1) return { error: count === 0 ? "an edit's anchor wasn't found in the file" : "an edit's anchor wasn't unique" };
    next = next.replace(edit.find, () => edit.replace);
  }
  return { content: next };
}

/** Whether the new file shows the fix's visible text (its first words), so the content really went in. */
export function containsFixText(content: string, proposed: string): boolean {
  const html = proposed.replace(/<script[\s\S]*?<\/script>/gi, "");
  const words = plainText(html).replace(/^frequently asked questions\s*/, "").split(" ").slice(0, 8).join(" ");
  return words.length > 0 && plainText(content).includes(words);
}

/** Turns manual outcomes into AI-placed changes, after the AI's edits were applied to `path`. */
export function markPlaced(plan: FixPlan, path: string, content: string, draftIds: string[], created = false): FixPlan {
  const changes = plan.changes.some((c) => c.path === path)
    ? plan.changes.map((c) => (c.path === path ? { ...c, content } : c))
    : [...plan.changes, { path, content, created }];
  const outcomes = plan.outcomes.map((o): FixOutcome => {
    if (o.status !== "manual" || !draftIds.includes(o.draft.id)) return o;
    const label = FIELD_SUMMARY[o.draft.field];
    return { draft: o.draft, status: "changed", path, summary: `${label} on ${pagePath(o.draft.url)} (placed by AI)`, ai: true };
  });
  return { changes, outcomes };
}
