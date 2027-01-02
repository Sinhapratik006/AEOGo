import type { ReactNode } from "react";
import { cn } from "../ui";

/* Dashboard icons: one 20px grid and one 1.5px stroke, like the rest of the app's inline SVGs. */

const PATHS = {
  websites: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M3 10h14M10 3c2 2 3 4.3 3 7s-1 5-3 7c-2-2-3-4.3-3-7s1-5 3-7Z" />
    </>
  ),
  agency: <path d="M4 17V4.5A1.5 1.5 0 0 1 5.5 3h5A1.5 1.5 0 0 1 12 4.5V17M12 8h2.5A1.5 1.5 0 0 1 16 9.5V17M2.5 17h15M7 6.5h2M7 10h2M7 13.5h2" />,
  analytics: <path d="M3 3v14h14M6.5 13l3-4 2.5 2L16 6" />,
  github: (
    <>
      <circle cx="5.5" cy="4.5" r="1.75" />
      <circle cx="5.5" cy="15.5" r="1.75" />
      <circle cx="14.5" cy="6.5" r="1.75" />
      <path d="M5.5 6.25v7.5M14.5 8.25c0 3-3.5 3-6 3.5-1.5.3-3 .8-3 2" />
    </>
  ),
  messages: <path d="M3.5 5h13v10h-13zM3.5 5.5 10 11l6.5-5.5" />,
  billing: <path d="M2.5 5h15v10h-15zM2.5 8.5h15M5.5 12h3" />,
  settings: (
    <>
      <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="8" cy="14" r="2" />
    </>
  ),
  plans: <path d="M10 3 3.5 6.5 10 10l6.5-3.5zM3.5 10 10 13.5l6.5-3.5M3.5 13.5 10 17l6.5-3.5" />,
  more: (
    <>
      <circle cx="4.5" cy="10" r=".75" />
      <circle cx="10" cy="10" r=".75" />
      <circle cx="15.5" cy="10" r=".75" />
    </>
  ),
  chevron: <path d="m8 5 5 5-5 5" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("h-5 w-5 shrink-0", className)}
    >
      {PATHS[name]}
    </svg>
  );
}
