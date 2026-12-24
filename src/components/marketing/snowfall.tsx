"use client";

import { useSyncExternalStore } from "react";

/*
 * Seasonal snowfall for the marketing pages, shown in December only.
 *
 * The month is read in the browser (never during server render, which Cache
 * Components forbids), so the server always renders nothing and the flakes
 * appear after hydration. Pure CSS animation; it ignores pointer events, is
 * hidden from screen readers, and is turned off for prefers-reduced-motion.
 */

const FLAKE_COUNT = 40;

// Deterministic pseudo-random values so the layout is stable between renders.
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const FLAKES = Array.from({ length: FLAKE_COUNT }, (_, i) => ({
  left: `${(seeded(i, 1) * 100).toFixed(2)}%`,
  size: 3 + Math.round(seeded(i, 2) * 5),
  duration: `${(9 + seeded(i, 3) * 12).toFixed(1)}s`,
  delay: `-${(seeded(i, 4) * 20).toFixed(1)}s`,
  sway: `${(10 + seeded(i, 5) * 30).toFixed(0)}px`,
  opacity: (0.35 + seeded(i, 6) * 0.5).toFixed(2),
}));

const noop = () => () => {};
const isDecember = () => new Date().getMonth() === 11;
const onServer = () => false;

export function Snowfall() {
  const show = useSyncExternalStore(noop, isDecember, onServer);
  if (!show) return null;

  return (
    <div aria-hidden="true" className="snowfall pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake absolute -top-4 rounded-full bg-white"
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: f.duration,
              animationDelay: f.delay,
              "--sway": f.sway,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
