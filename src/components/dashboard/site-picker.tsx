"use client";

import { useRouter } from "next/navigation";

/** Chooses the website a dashboard page is about. `query` is kept in the address. */
export function SitePicker({
  sites,
  current,
  basePath,
  query = "",
}: {
  sites: Array<{ id: string; domain: string }>;
  current: string;
  basePath: string;
  query?: string;
}) {
  const router = useRouter();
  if (sites.length < 2) return null;
  return (
    <label className="flex flex-col gap-1.5 text-sm text-ink-600 sm:flex-row sm:items-center sm:gap-3">
      Website
      <select
        value={current}
        onChange={(e) => router.push(`${basePath}?site=${e.target.value}${query}`)}
        className="w-full min-w-0 rounded-lg bg-surface px-3 py-2 text-sm font-medium text-ink-900 ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:outline-none sm:w-auto sm:max-w-md"
      >
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.domain}
          </option>
        ))}
      </select>
    </label>
  );
}
