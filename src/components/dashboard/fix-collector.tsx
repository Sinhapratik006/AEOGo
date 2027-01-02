"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { fixesToCsv, type FixExportRow } from "@/lib/aeo/fix-export";
import { buttonClasses, Card } from "../ui";

/** Collects the AI fixes written on the SEO analytics page so they can be downloaded as one CSV. */
interface Collector {
  put: (key: string, row: FixExportRow) => void;
  rows: FixExportRow[];
}

const FixCollectorContext = createContext<Collector | null>(null);

export function FixCollectorProvider({ children }: { children: ReactNode }) {
  // Keyed so "Rewrite again" replaces a page's earlier fix instead of adding a duplicate row.
  const [byKey, setByKey] = useState<Record<string, FixExportRow>>({});
  const put = useCallback((key: string, row: FixExportRow) => setByKey((m) => ({ ...m, [key]: row })), []);
  const value = useMemo(() => {
    const rows = Object.values(byKey).sort((a, b) => (a.type === b.type ? b.impressions - a.impressions : a.type === "Page fix" ? -1 : 1));
    return { put, rows };
  }, [byKey, put]);
  return <FixCollectorContext.Provider value={value}>{children}</FixCollectorContext.Provider>;
}

/** Null outside the SEO analytics page, so components work without a provider too. */
export function useFixCollector(): Collector | null {
  return useContext(FixCollectorContext);
}

export function ExportFixesBar({ domain }: { domain: string }) {
  const collector = useFixCollector();
  const rows = collector?.rows ?? [];
  const pagesFixed = rows.filter((r) => r.type === "Page fix").length;
  const answers = rows.length - pagesFixed;

  function download() {
    const blob = new Blob([fixesToCsv(rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `seo-fixes-${domain}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="text-sm">
        <p className="font-semibold text-ink-900">AI fixes ready to export</p>
        <p className="text-ink-600" role="status">
          {rows.length === 0
            ? "Click Fix with AI on a page, or Draft answer on a question. Every fix lands in one CSV for your client or developer."
            : `${pagesFixed} ${pagesFixed === 1 ? "page" : "pages"} rewritten · ${answers} ${answers === 1 ? "answer" : "answers"} drafted. Fixes are kept until you leave this page.`}
        </p>
      </div>
      <button type="button" onClick={download} disabled={rows.length === 0} className={buttonClasses("primary", "sm")}>
        Export fixes (CSV){rows.length > 0 && ` · ${rows.length}`}
      </button>
    </Card>
  );
}
