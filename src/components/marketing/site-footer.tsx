import Link from "next/link";
import { TOOL_LINKS } from "@/lib/tool-links";
import { Logo } from "../ui";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/bot", label: "Our crawler" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refund-policy", label: "Refunds" },
  { href: "/login", label: "Log in" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-ink-200 bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <Logo lazy />
          <p className="mt-3 max-w-xs text-sm text-ink-500">
            Automated AEO, SEO and GEO. Payments securely processed by Dodo Payments.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <nav aria-label="Free tools" className="flex flex-wrap gap-x-6 gap-y-2">
            <span className="text-sm font-semibold text-ink-900">Free tools:</span>
            {TOOL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="text-sm text-ink-600 hover:text-ink-900">
                {link.label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="text-sm text-ink-600 hover:text-ink-900">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
