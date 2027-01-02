import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense } from "react";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { Icon } from "@/components/dashboard/icons";
import { navGroups } from "@/components/dashboard/links";
import { NavLinks } from "@/components/dashboard/nav-links";
import { Logo, Skeleton } from "@/components/ui";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { productIdForTier } from "@/lib/dodo";
import { findAgency } from "@/lib/server/agency";
import { requireUser } from "@/lib/server/auth";
import { unreadMessageCount } from "@/lib/server/messages";

// The nav renders twice (sidebar + small-screen strip); dedupe the queries within a request.
const getUnreadCount = cache(unreadMessageCount);
const showsAgency = cache(async (userId: string) => AGENCY_TIER_IDS.every(productIdForTier) || (await findAgency(userId)) !== null);

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · CrawlSite.si" },
  robots: { index: false, follow: false },
};

/** The same links in the same places as NavLinks, until the user's data has loaded. */
function StaticNavLinks({ vertical = false }: { vertical?: boolean }) {
  return navGroups().map((group) => {
    const links = group.links.map((link) => (
      <Link
        key={link.href}
        href={link.href}
        className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100"
      >
        <Icon name={link.icon} className="text-ink-500" />
        {link.label}
      </Link>
    ));
    if (!vertical) return links;
    return (
      <div key={group.label} className="space-y-0.5">
        <p aria-hidden="true" className="px-3 pb-1.5 text-xs font-medium text-ink-500">
          {group.label}
        </p>
        {links}
      </div>
    );
  });
}

/** Fetches per-user nav data (unread count, admin flag) so the nav can render badges. */
async function NavLinksWithCounts({ vertical = false }: { vertical?: boolean }) {
  const user = await requireUser();
  // The badge is non-essential: if the query fails (e.g. migrations not yet
  // applied), log it and render the nav without a count instead of erroring.
  const [unread, showAgency] = await Promise.all([
    getUnreadCount(user.id).catch((error: unknown) => {
      console.error("[dashboard] unread message count failed:", error);
      return 0;
    }),
    showsAgency(user.id).catch((error: unknown) => {
      console.error("[dashboard] agency lookup failed:", error);
      return false;
    }),
  ]);
  return <NavLinks unreadMessages={unread} isAdmin={user.isAdmin} showAgency={showAgency} vertical={vertical} />;
}

async function UserMenu() {
  const user = await requireUser();
  return (
    <div className="flex items-center gap-3">
      <span className="hidden max-w-48 truncate text-sm text-ink-600 sm:inline" title={user.email}>
        {user.email}
      </span>
      <LogoutButton />
    </div>
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-canvas">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
          <Logo href="/dashboard" />
          <Suspense fallback={<Skeleton className="h-8 w-40" />}>
            <UserMenu />
          </Suspense>
        </div>
        {/* Below lg there's no room for the sidebar: the menu becomes a scrollable row. */}
        <nav aria-label="Dashboard" className="relative flex gap-1 overflow-x-auto border-t border-ink-100 px-2 py-1.5 lg:hidden">
          <Suspense fallback={<StaticNavLinks />}>
            <NavLinksWithCounts />
          </Suspense>
        </nav>
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-ink-200/70 lg:block">
          <nav aria-label="Dashboard" className="sticky top-14 flex max-h-[calc(100vh-3.5rem)] flex-col gap-6 overflow-y-auto px-3 py-5">
            <Suspense fallback={<StaticNavLinks vertical />}>
              <NavLinksWithCounts vertical />
            </Suspense>
          </nav>
        </aside>
        <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
