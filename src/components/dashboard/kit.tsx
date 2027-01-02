import type { ReactNode } from "react";
import type { Severity } from "@/lib/constants";
import { Card, cn, scoreColor } from "../ui";

/* Layout pieces shared by the dashboard screens, so headings, tables and figures line up everywhere. */

/** A titled part of a page. */
export function Section({
  title,
  intro,
  aside,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  /** Shown at the end of the heading's line. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 max-w-3xl">
          <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
          {intro && <p className="mt-1 text-sm text-pretty text-ink-600">{intro}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export interface Column {
  label: ReactNode;
  /** For numbers: lines up with right-aligned cells. */
  right?: boolean;
  /** Only read by screen readers, for columns of buttons. */
  hidden?: boolean;
}

/** A table in a card. It scrolls sideways inside the card when it's wider than the screen. */
export function DataTable({
  columns,
  minWidth,
  bare = false,
  children,
}: {
  columns: Column[];
  minWidth: number;
  /** Without its own card, for tables that are part of one. */
  bare?: boolean;
  children: ReactNode;
}) {
  const table = (
    <table className="w-full text-left text-sm" style={{ minWidth }}>
      <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500">
        <tr>
          {columns.map((c, i) => (
            <th key={i} scope="col" className={cn("px-5 py-2.5 font-medium", c.right && "text-right")}>
              {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-ink-100">{children}</tbody>
    </table>
  );
  // `relative` keeps the hidden labels inside the scrolling box: without it they widen the page.
  return bare ? <div className="relative overflow-x-auto">{table}</div> : <Card className="relative overflow-x-auto">{table}</Card>;
}

const SEVERITY: Record<Severity, { label: string; dot: string; text: string }> = {
  high: { label: "High", dot: "bg-rose-500", text: "text-rose-700" },
  medium: { label: "Medium", dot: "bg-amber-600", text: "text-amber-700" },
  low: { label: "Low", dot: "bg-ink-500", text: "text-ink-600" },
};

/** An issue's priority. Fixed width, so the titles next to it line up in lists. */
export function SeverityLabel({ severity }: { severity: Severity }) {
  const { label, dot, text } = SEVERITY[severity];
  return (
    <span className={cn("inline-flex w-[4.5rem] shrink-0 items-center gap-2 text-xs font-medium", text)}>
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      {label}
      <span className="sr-only"> priority</span>
    </span>
  );
}

/** A 0 to 100 score as a bar. The number is always written next to it. */
export function ScoreBar({ score }: { score: number | null }) {
  return (
    <div aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-ink-200">
      {score !== null && <div className="h-full rounded-full" style={{ width: `${score}%`, backgroundColor: scoreColor(score) }} />}
    </div>
  );
}
