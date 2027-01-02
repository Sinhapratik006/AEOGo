"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { buttonClasses, cn } from "../ui";
import { Icon } from "./icons";

/** Less common actions behind a "more" button. Closes on Escape and on clicks elsewhere. */
export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !ref.current?.open) return;
      ref.current.open = false;
      ref.current.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={label}
        title={label}
        className={cn(buttonClasses("secondary", "sm"), "cursor-pointer list-none px-1.5 [&::-webkit-details-marker]:hidden")}
      >
        <Icon name="more" />
      </summary>
      <div className="absolute right-0 z-20 mt-1.5 flex w-max min-w-40 flex-col items-stretch gap-1 rounded-lg border border-ink-300 bg-surface p-1.5 [&_:is(a,button)]:w-full [&_:is(a,button)]:justify-start [&_:is(a,button)]:bg-transparent [&_:is(a,button)]:ring-0 [&_:is(a,button)]:hover:bg-ink-200 [&>span]:w-full">
        {children}
      </div>
    </details>
  );
}
