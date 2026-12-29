// Plain module (no "use client") so both Server and Client Components can import the data.
export const DASHBOARD_LINKS = [
  { href: "/dashboard", label: "Websites" },
  { href: "/dashboard/seo-analytics", label: "SEO analytics" },
  { href: "/dashboard/github", label: "GitHub" },
  { href: "/dashboard/messages", label: "Messages" },
  { href: "/dashboard/billing", label: "Billing" },
  { href: "/dashboard/settings", label: "Settings" },
];

/** Shown when agency plans are on sale, and to agencies. */
export const AGENCY_LINK = { href: "/dashboard/agency", label: "Agency" };

/** Shown only to admins. */
export const ADMIN_LINKS = [
  { href: "/dashboard/admin/messages", label: "Admin messages" },
  { href: "/dashboard/admin/plans", label: "Admin plans" },
];
