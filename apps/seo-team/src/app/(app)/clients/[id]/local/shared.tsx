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


/** A step's circle: ring when yours, dashed when it checks itself or waits, green tick when done. */
export function Circle({ state }: { state: StepView["state"] }) {
  const done = state === "done";
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden>
      <circle cx="13" cy="13" r="11.5" fill={done ? "#30d158" : "transparent"} stroke={done ? "#30d158" : "#8e8e93"} strokeWidth="2" strokeDasharray={done || state === "open" ? undefined : "3.5 3.72"} />
      <path d="M8 13.4l3.4 3.4 6.8-7.2" stroke={done ? "#1c1c1e" : "transparent"} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

