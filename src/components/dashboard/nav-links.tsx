"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "../ui";
import { Icon } from "./icons";
import { navGroups, type NavLink } from "./links";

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
  /** Sidebar layout: one link per row, in labelled groups. */
  vertical?: boolean;
}) {
  const pathname = usePathname();
  const groups = navGroups({ showAgency, isAdmin });
  const item = (link: NavLink) => (
    <NavItem
      key={link.href}
      link={link}
      active={isActive(pathname, link.href)}
      badge={link.href === "/dashboard/messages" ? unreadMessages : 0}
      vertical={vertical}
    />
  );
  if (!vertical) return groups.flatMap((g) => g.links.map(item));
  return groups.map((g) => (
    <div key={g.label} role="group" aria-label={g.label} className="space-y-0.5">
      <p aria-hidden="true" className="px-3 pb-1.5 text-xs font-medium text-ink-500">
        {g.label}
      </p>
      {g.links.map(item)}
    </div>
  ));
}

function NavItem({ link, active, badge, vertical }: { link: NavLink; active: boolean; badge: number; vertical: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);

  // The small-screen menu scrolls sideways: bring the current page's link into view.
  useEffect(() => {
    const strip = ref.current?.parentElement;
    if (vertical || !active || !ref.current || !strip) return;
    strip.scrollLeft = ref.current.offsetLeft - (strip.clientWidth - ref.current.offsetWidth) / 2;
  }, [active, vertical]);

  return (
    <Link
      ref={ref}
      href={link.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aurora-600",
        active ? "bg-ink-200 text-ink-900" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
      )}
    >
      <Icon name={link.icon} className={active ? "text-aurora-600" : "text-ink-500"} />
      {link.label}
      {badge > 0 && (
        <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs leading-5 font-semibold text-on-accent tabular-nums">
          {badge > 99 ? "99+" : badge}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </Link>
  );
}
