"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../ui";

const TABS = [
  { href: "/dashboard/agency", label: "Clients" },
  { href: "/dashboard/agency/settings", label: "Plan and report settings" },
];

export function AgencyTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Agency" className="mb-6 flex gap-1 overflow-x-auto border-b border-ink-200">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={pathname === t.href ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap",
            pathname === t.href ? "border-aurora-600 text-aurora-700" : "border-transparent text-ink-500 hover:text-ink-800",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
