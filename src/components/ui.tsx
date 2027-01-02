import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import logo from "@/assets/logo.png";
import type { Severity, WebsiteStatus } from "@/lib/constants";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-accent text-on-accent shadow-sm ring-1 ring-inset ring-white/10 hover:bg-accent-hover",
    secondary: "bg-surface text-ink-900 ring-1 ring-inset ring-ink-300 hover:bg-ink-100 hover:ring-ink-400",
    ghost: "text-ink-700 hover:bg-ink-100 hover:text-ink-950",
    danger: "bg-surface text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 hover:ring-rose-300",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-sm",
    lg: "px-6 py-3 text-base",
  };
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors duration-150 ease-out active:scale-[0.98]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-600",
    "disabled:cursor-not-allowed disabled:opacity-60",
    variants[variant],
    sizes[size],
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link {...props} className={cn(buttonClasses(variant, size), className)} />;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-xl border border-ink-200 bg-surface shadow-sm", className)}>
      {children}
    </div>
  );
}

/**
 * Quiet hero backdrop: a single soft blue light at the top edge, with an
 * optional faint grid. Place inside a `relative overflow-hidden` container; it
 * sits behind content and ignores pointer events.
 */
export function AuroraBackdrop({ className, grid = false }: { className?: string; grid?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden", className)}>
      <div className="absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,color-mix(in_oklab,var(--color-aurora-600)_14%,transparent),transparent)]" />
      <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-aurora-600/40 to-transparent" />
      {grid && <div className="bg-grid absolute inset-0" />}
    </div>
  );
}

type Tone = "gray" | "green" | "active" | "amber" | "red" | "indigo" | "blue";
const TONES: Record<Tone, string> = {
  gray: "bg-ink-100 text-ink-700 ring-ink-200",
  active: "bg-green-50 text-green-700 ring-green-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  indigo: "bg-aurora-50 text-aurora-700 ring-aurora-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
};

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type StatusTone = "active" | "amber" | "red" | "gray";
const STATUS_TONES: Record<StatusTone, { dot: string; text: string }> = {
  active: { dot: "bg-green-700", text: "text-green-700" },
  amber: { dot: "bg-amber-600", text: "text-amber-700" },
  red: { dot: "bg-rose-500", text: "text-rose-700" },
  gray: { dot: "bg-ink-500", text: "text-ink-600" },
};

/** A status as a colored dot and its name. */
export function StatusText({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const { dot, text } = STATUS_TONES[tone];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2 text-sm font-medium whitespace-nowrap", text)}>
      <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", dot)} />
      {children}
    </span>
  );
}

const STATUS_LABELS: Record<WebsiteStatus, { label: string; tone: StatusTone }> = {
  pending_payment: { label: "Awaiting payment", tone: "amber" },
  active: { label: "Active", tone: "active" },
  past_due: { label: "Payment overdue", tone: "amber" },
  on_hold: { label: "On hold", tone: "red" },
  paused: { label: "Paused", tone: "gray" },
  cancelled: { label: "Cancelled", tone: "gray" },
  expired: { label: "Expired", tone: "gray" },
  payment_failed: { label: "Payment failed", tone: "red" },
};

export function StatusBadge({ status }: { status: WebsiteStatus }) {
  const { label, tone } = STATUS_LABELS[status] ?? { label: status, tone: "gray" as const };
  return <StatusText tone={tone}>{label}</StatusText>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const tone: Tone = severity === "high" ? "red" : severity === "medium" ? "amber" : "blue";
  return <Badge tone={tone}>{severity}</Badge>;
}

export function scoreColor(score: number): string {
  if (score >= 80) return "#3b82f6";
  if (score >= 50) return "#fbbf24";
  return "#f87171";
}

export function ScoreRing({ score, size = 64, label = "AEO score" }: { score: number | null; size?: number; label?: string }) {
  const stroke = Math.max(4, Math.round(size / 12));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = score ?? 0;
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" className="stroke-ink-200" strokeWidth={stroke} />
        {score !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={scoreColor(value)}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - value / 100)}
            className="animate-ring-fill"
            style={{ "--ring-circumference": circumference } as CSSProperties}
          />
        )}
      </svg>
      <span className="absolute font-semibold text-ink-900" style={{ fontSize: Math.round(size / 3.4) }}>
        {score ?? "-"}
      </span>
      <span className="sr-only">{score === null ? "No score yet" : `${label} ${score} out of 100`}</span>
    </div>
  );
}

/** "+4" in green, "-4" in red. */
export function ScoreChange({ change }: { change: number }) {
  return (
    <span className={cn("font-semibold", change > 0 ? "text-emerald-600" : change < 0 ? "text-rose-600" : "text-ink-500")}>
      {change > 0 ? `+${change}` : change}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-ink-600">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="px-6 py-14 text-center">
      <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-600">{description}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </Card>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-ink-200/70", className)} />;
}

export function Notice({
  tone = "indigo",
  title,
  children,
  action,
}: {
  tone?: "indigo" | "amber" | "red" | "green" | "gray";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    indigo: "border-aurora-200 bg-aurora-50 text-aurora-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-rose-200 bg-rose-50 text-rose-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
    gray: "border-ink-200 bg-ink-50 text-ink-800",
  };
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between", tones[tone])}>
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 opacity-90">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

/** Pass `lazy` when the logo is below the fold. */
export function Logo({ href = "/", lazy = false }: { href?: string; lazy?: boolean }) {
  return (
    <Link href={href} aria-label="CrawlSite.si home" className="flex items-center gap-2 font-bold tracking-tight text-ink-900">
      <Image src={logo} alt="CrawlSite.si logo" width={32} height={32} loading={lazy ? "lazy" : "eager"} className="h-8 w-8" />
      <span className="text-lg">
        CrawlSite<span className="text-aurora-600">.si</span>
      </span>
    </Link>
  );
}

export function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className={cn("h-5 w-5", className)}>
      <path
        fillRule="evenodd"
        d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // Escaping "<" prevents any string in the data from closing the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
