import type { InsertEdit } from "../github-fixes";
import { ask } from "./visibility";

/*
 * AI writes new page content (answer summaries, FAQ sections) into the page's own source file. It
 * may only insert: the caller rejects any edit that changes or removes existing code.
 */

/** Files larger than this aren't sent: too big to edit reliably. */
export const MAX_PLACEMENT_FILE_CHARS = 60_000;

/** Fix types AI writes into a page's source file. */
export const PLACEABLE_FIELDS = ["answer_summary", "faq", "keyword_section"] as const;
export type PlaceableField = (typeof PLACEABLE_FIELDS)[number];

export function isPlaceableField(field: string): field is PlaceableField {
  return (PLACEABLE_FIELDS as readonly string[]).includes(field);
}

const BLOCK_TYPE: Record<PlaceableField, string> = {
  answer_summary: "Answer-first summary",
  faq: "FAQ section",
  keyword_section: "Keyword section",
};

export interface ContentToPlace {
  id: string;
  field: PlaceableField;
  proposed: string;
}

const PROMPT = `You add new content to a web page's source file in a code repository. You get the page URL, the file path, the file's full contents, and one or more content blocks to add.

Return insert-only edits. Each edit has:
- "find": an exact substring of the current file, copied character for character including whitespace and indentation. Keep it short (one to three whole lines) and make sure it appears only once in the file.
- "replace": the same text as "find", with the new content added before or after it.
- "fix": the id of the content block the edit adds (use the id of the main block for an import edit).
Never change or remove existing code. Every "replace" must contain its "find" unchanged.

How to write the content:
- Use the file's own language and conventions: JSX in React files (className, apostrophes as &apos;, quotes as &quot;, braces escaped), the template syntax in Vue, Svelte or Astro files, Markdown in .md/.mdx files, plain HTML in HTML files.
- Keep the wording of every heading, question and answer exactly as given. You may change only the markup.
- Match the surrounding indentation. Reuse the heading and paragraph elements, components and class names the file already uses for similar content, instead of the classes in the given HTML.
- FAQ structured data (the <script type="application/ld+json"> part): in React files, if the file already imports a JSON-LD component use it; otherwise render <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA) }} /> with DATA as a JavaScript object literal. In Vue, Svelte and Astro use their usual way to output raw HTML. In HTML files keep the script tag as given. In Markdown files leave the structured data out.
- Only add an import if the new content truly needs it, as a separate edit right after the existing imports.

Where to put it:
- Answer-first summary (answer_summary): directly after the page's main heading (h1). If the heading comes from a layout or a component prop, make it the first content inside the page's main body.
- FAQ section (faq): near the end of the main content, before any closing call to action, contact block or footer.
- Keyword section (keyword_section): inside the main content, after the opening content (and after any answer-first summary), before any FAQ section, closing call to action, contact block or footer.

If this file doesn't render the page, or you can't place a block safely, return no edits for it and say why in "note".`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    edits: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { find: { type: "string" }, replace: { type: "string" }, fix: { type: "string" } },
        required: ["find", "replace", "fix"],
      },
    },
    note: { type: "string" },
  },
  required: ["edits", "note"],
};

export interface PlacementResult {
  /** Edits grouped by the content block they add. */
  edits: Map<string, InsertEdit[]>;
  note: string;
}

export async function placeContentInFile(input: {
  url: string;
  path: string;
  content: string;
  blocks: ContentToPlace[];
}): Promise<PlacementResult> {
  const blocks = input.blocks
    .map((b) => `<block id="${b.id}" type="${BLOCK_TYPE[b.field]}">\n${b.proposed}\n</block>`)
    .join("\n\n");
  const res = await ask({
    system: PROMPT,
    user: `Page URL: ${input.url}\nFile: ${input.path}\n\n<file>\n${input.content}\n</file>\n\nContent to add:\n\n${blocks}`,
    maxTokens: 16000,
    effort: "medium",
    schema: { name: "content_placement", schema: SCHEMA },
  });
  const data = JSON.parse(res.text) as { edits?: Array<{ find?: unknown; replace?: unknown; fix?: unknown }>; note?: unknown };
  const edits = new Map<string, InsertEdit[]>();
  for (const e of data.edits ?? []) {
    if (typeof e.find !== "string" || typeof e.replace !== "string" || typeof e.fix !== "string") continue;
    if (!input.blocks.some((b) => b.id === e.fix)) continue;
    edits.set(e.fix, [...(edits.get(e.fix) ?? []), { find: e.find, replace: e.replace }]);
  }
  return { edits, note: typeof data.note === "string" ? data.note.slice(0, 500) : "" };
}
