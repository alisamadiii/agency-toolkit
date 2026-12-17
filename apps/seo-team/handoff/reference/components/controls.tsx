"use client";
import type { ReactNode, SelectHTMLAttributes, InputHTMLAttributes } from "react";

/** The client's own logo, or nothing. Never initials, an emoji or a placeholder tile. */
export function ClientLogo({ src, size, keepSpace }: { src: string | null; size: number; keepSpace?: boolean }) {
  if (src) return <img src={src} alt="" width={size} height={size} className="block flex-none rounded-[23%] object-cover" />;
  return keepSpace ? <span aria-hidden className="flex-none" style={{ width: size, height: size }} /> : null; // lists keep names lined up
}

/** Team and app emoji only. */
export function Emoji({ name, size }: { name: "sunny" | "scout" | "pulse" | "atlas" | "penny" | "fixer" | "local" | "dashboard" | "drafts" | "settings"; size: number }) {
  return <img src={`/emoji/${name}.svg`} alt="" width={size} height={size} className="flex-none" />;
}

/** The arrow sits 18px in from the right edge. The browser's own arrow is turned off. */
export function Select({ className = "", children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={`relative block max-w-full ${className}`}>
      <select {...rest} className="min-h-[46px] w-full appearance-none rounded-field border border-field-line bg-well py-0 pl-3.5 pr-[46px]">{children}</select>
      <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute right-[18px] top-1/2 -mt-2 size-4 fill-none stroke-text-soft stroke-[2.6]" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </span>
  );
}

export function Switch(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role">) {
  return (
    <input {...props} type="checkbox" role="switch"
      className="relative m-0 h-8 w-[52px] flex-none cursor-pointer appearance-none rounded-2xl bg-button-second transition-colors duration-200 after:absolute after:left-[3px] after:top-[3px] after:size-[26px] after:rounded-full after:bg-white after:transition-transform after:duration-[220ms] after:ease-brand checked:bg-green-switch checked:after:translate-x-5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue motion-reduce:transition-none motion-reduce:after:transition-none" />
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: ReactNode }[]; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-segment bg-segment-track p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={`press min-h-10 rounded-[9px] px-4 text-[0.9375rem] font-medium ${o.id === value ? "bg-segment-thumb" : ""}`}>{o.label}</button>
      ))}
    </div>
  );
}
