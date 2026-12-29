"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../ui";
import { ADMIN_LINKS, AGENCY_LINK, DASHBOARD_LINKS } from "./links";

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/dashboard/websites") || pathname.startsWith("/dashboard/checkout");
  }
  return pathname.startsWith(href);
}

export function NavLinks({
  unreadMessages = 0,
  isAdmin = false,
  showAgency = false,
  vertical = false,
}: {
  unreadMessages?: number;
  isAdmin?: boolean;
  showAgency?: boolean;
  /** Sidebar layout: one link per row, admin links in their own group. */
  vertical?: boolean;
}) {
  const pathname = usePathname();
  const main = showAgency ? DASHBOARD_LINKS.toSpliced(1, 0, AGENCY_LINK) : DASHBOARD_LINKS;
  if (vertical) {
    return (
      <>
        <LinkList links={main} pathname={pathname} unreadMessages={unreadMessages} vertical />
        {isAdmin && (
          <>
            <p className="mt-6 mb-1 px-3 text-xs font-semibold tracking-wide text-ink-500 uppercase">Admin</p>
            <LinkList links={ADMIN_LINKS} pathname={pathname} unreadMessages={unreadMessages} vertical />
          </>
        )}
      </>
    );
  }
  const links = isAdmin ? [...main, ...ADMIN_LINKS] : main;
  return <LinkList links={links} pathname={pathname} unreadMessages={unreadMessages} />;
}

function LinkList({
  links,
  pathname,
  unreadMessages,
  vertical = false,
}: {
  links: Array<{ href: string; label: string }>;
  pathname: string;
  unreadMessages: number;
  vertical?: boolean;
}) {
  return (
    <>
      {links.map((link) => {
        const active = isActive(pathname, link.href);
        const badge = link.href === "/dashboard/messages" && unreadMessages > 0 ? unreadMessages : null;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition",
              vertical && "w-full justify-between",
              active
                ? "bg-aurora-50 text-aurora-700 ring-1 ring-aurora-200 ring-inset"
                : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
            )}
          >
            {link.label}
            {badge !== null && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] leading-5 font-bold text-on-accent">
                {badge > 99 ? "99+" : badge}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Link>
        );
      })}
    </>
  );
}
