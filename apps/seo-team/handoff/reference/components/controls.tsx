"use client";
import type { ReactNode, SelectHTMLAttributes, InputHTMLAttributes } from "react";

/** The client's own logo, or nothing. Never initials, an emoji or a placeholder tile. */
export function ClientLogo({ src, size, keepSpace }: { src: string | null; size: number; keepSpace?: boolean }) {
  if (src) return <img src={src} alt="" width={size} height={size} className="block flex-none rounded-[22%] object-cover ring-1 ring-line" />;
  return keepSpace ? <span aria-hidden className="flex-none" style={{ width: size, height: size }} /> : null; // lists keep names lined up
}

/** The arrow sits 9px in from the right edge. The browser's own arrow is turned off. */
export function Select({ className = "", children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={`relative block max-w-full ${className}`}>
      <select {...rest} className="h-8 w-full appearance-none rounded-control border border-line-strong bg-field py-0 transition-[background-color,border-color,box-shadow] duration-[120ms] focus:border-accent focus:bg-card focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_22%,transparent)] focus:outline-none motion-reduce:transition-none pl-2.5 pr-[30px] text-[13px] max-[760px]:h-9">{children}</select>
      <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute right-[9px] top-1/2 -mt-2 size-4 fill-none stroke-text-muted stroke-[1.75]" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </span>
  );
}

export function Switch(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role">) {
  return (
    <input {...props} type="checkbox" role="switch"
      className="relative m-0 h-5 w-[34px] flex-none cursor-pointer appearance-none rounded-full bg-line-strong transition-colors duration-[160ms] after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-[160ms] after:ease-brand checked:bg-accent checked:after:translate-x-3.5 motion-reduce:transition-none motion-reduce:after:transition-none" />
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: ReactNode }[]; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-segment bg-selected p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={`press h-[26px] whitespace-nowrap rounded-md px-[11px] text-[12.5px] font-medium ${o.id === value ? "bg-card text-text shadow-sm" : "text-text-muted"}`}>{o.label}</button>
      ))}
    </div>
  );
}
