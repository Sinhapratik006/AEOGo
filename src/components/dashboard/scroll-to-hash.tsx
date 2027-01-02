"use client";

import { useEffect } from "react";

/** Report sections stream in after the page, when the browser has already looked for the #address. Scroll to it once they're here. */
export function ScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
