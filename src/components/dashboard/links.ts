import type { IconName } from "./icons";

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
}

export interface NavGroup {
  label: string;
  links: NavLink[];
}

// Plain module (no "use client") so both Server and Client Components can import the data.
const WORKSPACE: NavLink[] = [
  { href: "/dashboard", label: "Websites", icon: "websites" },
  { href: "/dashboard/seo-analytics", label: "SEO analytics", icon: "analytics" },
  { href: "/dashboard/github", label: "GitHub", icon: "github" },
];

const ACCOUNT: NavLink[] = [
  { href: "/dashboard/messages", label: "Messages", icon: "messages" },
  { href: "/dashboard/billing", label: "Billing", icon: "billing" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
];

/** Shown when agency plans are on sale, and to agencies. */
const AGENCY_LINK: NavLink = { href: "/dashboard/agency", label: "Agency", icon: "agency" };

/** Shown only to admins. */
const ADMIN: NavLink[] = [
  { href: "/dashboard/admin/messages", label: "Admin messages", icon: "messages" },
  { href: "/dashboard/admin/plans", label: "Admin plans", icon: "plans" },
];

export function navGroups({ showAgency = false, isAdmin = false }: { showAgency?: boolean; isAdmin?: boolean } = {}): NavGroup[] {
  return [
    { label: "Workspace", links: showAgency ? WORKSPACE.toSpliced(1, 0, AGENCY_LINK) : WORKSPACE },
    { label: "Account", links: ACCOUNT },
    ...(isAdmin ? [{ label: "Admin", links: ADMIN }] : []),
  ];
}
