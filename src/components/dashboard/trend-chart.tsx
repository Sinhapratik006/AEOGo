"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDate } from "@/lib/format";

/** Dates as timestamps, so the points can be passed from Server Components. */
export interface ChartPoint {
  at: number;
  value: number;
}

const W = 320;
const H = 96;
const PAD = 6;

/** Places the points by date, on a fixed 0 to 100 scale so charts can be compared. */
function place(points: ChartPoint[], width: number, height: number, pad: number) {
  const start = points[0].at;
  const span = points[points.length - 1].at - start;
  return points.map((p) => ({
    x: span ? pad + ((p.at - start) / span) * (width - 2 * pad) : width / 2,
    y: height - pad - (p.value / 100) * (height - 2 * pad),
  }));
}

const line = (spots: Array<{ x: number; y: number }>) => spots.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(" ");

/** A score's course in a table row. The numbers are next to it, so it's hidden from screen readers. */
export function Sparkline({ points }: { points: ChartPoint[] }) {
  if (points.length < 2) return null;
  const spots = place(points, 72, 24, 4);
  const end = spots[spots.length - 1];
  return (
    <svg width={72} height={24} viewBox="0 0 72 24" aria-hidden="true" className="shrink-0">
      <polyline points={line(spots)} fill="none" className="stroke-ink-500" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={end.x} cy={end.y} r={3} className="fill-aurora-600" />
    </svg>
  );
}

/** One score over time. Point at it, or focus it and use the arrow keys, to read each audit. */
export function TrendChart({ label, points }: { label: string; points: ChartPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;
  const spots = place(points, W, H, PAD);
  const last = points.length - 1;
  const shown = active ?? last;

  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    setActive(spots.reduce((best, s, i) => (Math.abs(s.x - x) < Math.abs(spots[best].x - x) ? i : best), 0));
  }
  function key(e: KeyboardEvent) {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, shown + step)));
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${label} by audit`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={points[shown].value}
      aria-valuetext={`${points[shown].value} on ${formatDate(new Date(points[shown].at))}`}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={key}
      className="relative ml-8 cursor-crosshair rounded-md focus-visible:ring-2 focus-visible:ring-aurora-600 focus-visible:outline-none"
    >
      {[0, 50, 100].map((v) => (
        <span
          key={v}
          aria-hidden="true"
          className="absolute right-full mr-2 -translate-y-1/2 text-xs text-ink-500 tabular-nums"
          style={{ top: `${((H - PAD - (v / 100) * (H - 2 * PAD)) / H) * 100}%` }}
        >
          {v}
        </span>
      ))}
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
        {[0, 50, 100].map((v) => {
          const y = H - PAD - (v / 100) * (H - 2 * PAD);
          return <line key={v} x1={0} x2={W} y1={y} y2={y} className="stroke-ink-200" strokeWidth={1} vectorEffect="non-scaling-stroke" />;
        })}
        {active !== null && (
          <line x1={spots[active].x} x2={spots[active].x} y1={0} y2={H} className="stroke-ink-400" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        )}
        <polyline
          points={line(spots)}
          fill="none"
          className="stroke-aurora-600"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={spots[shown].x} cy={spots[shown].y} r={4} className="fill-aurora-600 stroke-surface" strokeWidth={2} />
      </svg>
      {active !== null && (
        <div
          className="pointer-events-none absolute top-full z-10 -mt-1 -translate-x-1/2 rounded-md bg-ink-100 px-2 py-1 text-xs whitespace-nowrap text-ink-600 ring-1 ring-ink-300"
          style={{ left: `clamp(3.5rem, ${(spots[active].x / W) * 100}%, calc(100% - 3.5rem))` }}
        >
          <strong className="text-ink-900">{points[active].value}</strong> · {formatDate(new Date(points[active].at))}
        </div>
      )}
    </div>
  );
}
