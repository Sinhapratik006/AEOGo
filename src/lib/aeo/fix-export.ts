/*
 * One CSV of every AI fix written in SEO analytics: page rewrites (title, description, sections)
 * and answers to long questions. Built in the browser from what's on screen.
 */

export interface FixExportRow {
  type: "Page fix" | "Question answer";
  page: string;
  problem: string;
  impressions: number;
  clicks: number;
  /** 0 to 1. */
  ctr: number;
  position: number;
  currentTitle?: string | null;
  newTitle?: string;
  currentDescription?: string | null;
  newDescription?: string;
  addToPage?: string[];
  checkFirst?: string[];
  question?: string;
  answerHeading?: string;
  answer?: string;
  placement?: string;
}

/**
 * Quotes a CSV cell. Text starting with = + - @ (or a tab/CR) would run as a formula in Excel or
 * Sheets, and AI text or search queries can start that way, so it gets a leading apostrophe.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value ?? "";
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const HEADER = [
  "Type",
  "Page",
  "Problem",
  "Impressions",
  "Clicks",
  "CTR %",
  "Position",
  "Current title",
  "New title",
  "Current description",
  "New description",
  "Add to the page",
  "Check before publishing",
  "Question",
  "Answer heading",
  "Answer",
  "Where to put it",
];

export function fixesToCsv(rows: FixExportRow[]): string {
  const lines = rows.map((r) =>
    [
      csvCell(r.type),
      csvCell(r.page),
      csvCell(r.problem),
      csvCell(r.impressions),
      csvCell(r.clicks),
      csvCell(Math.round(r.ctr * 1000) / 10),
      csvCell(r.position),
      csvCell(r.currentTitle),
      csvCell(r.newTitle),
      csvCell(r.currentDescription),
      csvCell(r.newDescription),
      csvCell((r.addToPage ?? []).join("\n")),
      csvCell((r.checkFirst ?? []).join("\n")),
      csvCell(r.question),
      csvCell(r.answerHeading),
      csvCell(r.answer),
      csvCell(r.placement),
    ].join(","),
  );
  // Excel needs the byte-order mark to read UTF-8 (accents, non-Latin queries) correctly.
  return `\uFEFF${[HEADER.map(csvCell).join(","), ...lines].join("\r\n")}`;
}
