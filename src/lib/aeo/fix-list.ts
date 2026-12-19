import type { Severity } from "../constants";
import { INFORMATIONAL_CODES, issueCategory, SEVERITY_RANK } from "./issues";
import { compareIssues, type AuditDetail, type IssueChange } from "./progress";
import { PILLARS, type Pillar } from "./scoring";

/*
 * The fixes an audit asked for, saved with the audit. Page-level findings of old audits are
 * deleted, so this is what lets the timeline still show what was needed on a given date.
 */

export interface FixItem {
  code: string;
  severity: Severity;
  /** Pages affected. 0 for site-wide problems. */
  pages: number;
  /** A few of them. */
  examples: string[];
}

export interface FixList {
  required: Record<Pillar, FixItem[]>;
  /** Compared with the audit before. Null when there was nothing to compare with. */
  fixed: FixItem[] | null;
  broke: FixItem[] | null;
}

const MAX_EXAMPLES = 3;
/** Long enough for any real audit; keeps the saved list small. */
const MAX_CHANGES = 20;

const toItem = (c: IssueChange): FixItem => ({
  code: c.code,
  severity: c.severity,
  pages: c.urls.length,
  examples: c.urls.slice(0, MAX_EXAMPLES),
});

export function buildFixList(current: AuditDetail, previous: AuditDetail | null): FixList {
  const pageUrls = new Set(current.pages.map((p) => p.url));
  const byCode = new Map<string, { severity: Severity; urls: Set<string> }>();
  for (const issue of current.issues) {
    if (INFORMATIONAL_CODES.has(issue.code)) continue;
    const entry = byCode.get(issue.code) ?? { severity: issue.severity, urls: new Set<string>() };
    if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[entry.severity]) entry.severity = issue.severity;
    if (pageUrls.has(issue.url)) entry.urls.add(issue.url);
    byCode.set(issue.code, entry);
  }
  const items = [...byCode.entries()]
    .map(([code, e]): FixItem => ({ code, severity: e.severity, pages: e.urls.size, examples: [...e.urls].slice(0, MAX_EXAMPLES) }))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.pages - a.pages);
  const required = Object.fromEntries(
    PILLARS.map((p) => [p, items.filter((i) => issueCategory(i.code) === p.toUpperCase())]),
  ) as Record<Pillar, FixItem[]>;

  const diff = previous?.pages.length ? compareIssues(previous, current) : null;
  return {
    required,
    fixed: diff ? diff.fixed.slice(0, MAX_CHANGES).map(toItem) : null,
    broke: diff ? diff.regressed.slice(0, MAX_CHANGES).map(toItem) : null,
  };
}
