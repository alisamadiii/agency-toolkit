"use client";
import { useState } from "react";
import type { StepView } from "@/lib/local-seo";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthDay = (d: string) => `${MONTH_LONG[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;

/** Copies text, and says so on the button for two seconds. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, key: string) => {
    const done = (k: string) => { setCopied(k); setTimeout(() => setCopied(null), 2000); };
    if (!navigator.clipboard) return done("no");
    navigator.clipboard.writeText(text).then(() => done(key), () => done("no"));
  };
  const label = (key: string, normal: string) => (copied === key ? "✓ Copied" : copied === "no" ? "Copy is blocked" : normal);
  return { copy, label };
}


/**
 * A step's box (design spec 7b): 18, radius 6. Yours: solid muted border. Checks itself: dashed. Waiting for Google:
 * dashed and faded. Done: filled green with a check in the card color. `size` 22 for the dashboard grid.
 */
export function Circle({ state, size = 18 }: { state: StepView["state"]; size?: number }) {
  const done = state === "done";
  return (
    <span aria-hidden className={`grid flex-none place-items-center rounded-checkbox border-[1.5px] ${done ? "border-good bg-good text-card"
      : state === "open" ? "border-text-muted" : state === "auto" ? "border-dashed border-text-muted" : "border-dashed border-text-muted opacity-45"}`}
      style={{ width: size, height: size }}>
      {done && <svg viewBox="0 0 24 24" width={size - 6} height={size - 6} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
    </span>
  );
}
