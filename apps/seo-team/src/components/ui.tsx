import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

/** Card (design spec 2): `--card`, 1px `--line`, radius 10. Light gets a 1px soft shadow, dark none. */
export function Card({ title, note, action, children, className = "", label }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={`card min-w-0 overflow-hidden ${className}`}>
      {(title || note || action) && <CardHeader title={title} note={note} action={action} />}
      {children}
    </section>
  );
}

/** Header 48 min: a 14/600 title, an optional 12 muted note or an action on the right. */
export function CardHeader({ title, note, action }: { title?: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {note && <span className="text-xs text-text-muted">{note}</span>}
      {action}
    </div>
  );
}

export type ToneName = "bad" | "warn" | "good" | "muted" | "accent";
const TONE_VAR: Record<ToneName, string> = { bad: "var(--bad)", warn: "var(--warn)", good: "var(--good)", muted: "var(--text-muted)", accent: "var(--accent-text)" };
export const TONE_TEXT: Record<ToneName, string> = { bad: "text-bad", warn: "text-warn", good: "text-good", muted: "text-text-muted", accent: "text-accent-text" };

/** Pill: 22 high, 12/500, a 6 dot in the same color, the color at 11% behind it. */
export function Pill({ tone, children }: { tone: ToneName; children: ReactNode }) {
  const c = TONE_VAR[tone];
  return (
    <span className="inline-flex h-[22px] flex-none items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap"
      style={{ color: c, background: `color-mix(in srgb, ${c} 11%, transparent)` } as CSSProperties}>
      <i aria-hidden className="size-1.5 rounded-full" style={{ background: c }} />{children}
    </span>
  );
}

/** A 28 square with a 16 icon, tinted coral (or the warm tile for warnings). */
export function IconSquare({ name, tone = "accent", size = 28 }: { name: IconName; tone?: "accent" | "muted" | "warn"; size?: number }) {
  const cls = tone === "accent" ? "bg-accent-soft text-accent-text" : tone === "warn" ? "text-warn" : "bg-selected text-text-soft";
  return (
    <span aria-hidden className={`grid flex-none place-items-center rounded-control ${cls}`}
      style={{ width: size, height: size, ...(tone === "warn" ? { background: "color-mix(in srgb, var(--warn) 12%, transparent)" } : {}) }}>
      <Icon name={name} />
    </span>
  );
}

/** "Sunny · Overview" over one sentence at 14.5. */
export function Summary({ icon, who, what, children, aside }: { icon: IconName; who: string; what: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card flex flex-wrap items-start gap-3 px-4 py-3.5">
      <IconSquare name={icon} />
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="text-xs text-text-muted"><span className="font-semibold text-text-soft">{who}</span> · {what}</div>
        <p className="mt-0.5 text-[14.5px] leading-[1.45] break-words">{children}</p>
      </div>
      {aside}
    </section>
  );
}

export type NumberCell = { label: string; value: string; change?: { text: string; className: string } };

/** One card split into equal cells: label 12.5 muted, number 24/600, change 12.5. 2 by 2 on a phone. */
export function NumberRow({ cells, label }: { cells: NumberCell[]; label?: string }) {
  return (
    <section aria-label={label} className="card grid grid-cols-[repeat(var(--n),minmax(0,1fr))] overflow-hidden max-[760px]:grid-cols-2" style={{ "--n": cells.length } as CSSProperties}>
      {cells.map((c, i) => (
        <div key={c.label} className={`min-w-0 px-4 py-3.5 ${i ? "border-l border-line" : ""} max-[760px]:[&:nth-child(odd)]:border-l-0 max-[760px]:[&:nth-child(n+3)]:border-t`}>
          <div className="text-[12.5px] text-text-muted">{c.label}</div>
          <div className={`mt-1 font-semibold tabular-nums ${/\d/.test(c.value) ? "text-2xl leading-8" : "text-base leading-8"}`}>{c.value}</div>
          {c.change && <div className={`text-[12.5px] ${c.change.className}`}>{c.change.text}</div>}
        </div>
      ))}
    </section>
  );
}

/** A page heading for pages without a client header: 20/600. */
export function PageTitle({ children, lead, aside }: { children: ReactNode; lead?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-0.01em] break-words">{children}</h1>
        {lead && <p className="mt-1 max-w-[680px] text-text-muted">{lead}</p>}
      </div>
      {aside}
    </header>
  );
}

/** Table classes (design spec 4): 13px, header 12/500 muted, rows 10 16, 1px lines, a faint hover. */
export const table = {
  wrap: "w-full border-separate border-spacing-0 text-[13px] [&_tbody_tr:last-child>*]:border-b-0",
  headRow: "[&>th]:border-b [&>th]:border-line [&>th]:px-4 [&>th]:py-2.5 [&>th]:text-xs [&>th]:font-medium [&>th]:text-text-muted",
  row: "hover:bg-hover [&>*]:border-b [&>*]:border-line [&>*]:px-4 [&>*]:py-2.5",
};

/** A calm empty card: an icon, a short title, one line on what fills it, and an optional next step. */
export function EmptyState({ icon, title, children, action }: { icon: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card flex flex-col items-center px-6 py-12 text-center max-[760px]:py-9">
      <IconSquare name={icon} tone="muted" size={40} />
      <h2 className="mt-3.5 text-[15px] font-semibold">{title}</h2>
      <p className="mt-1 max-w-[420px] text-[13.5px] leading-[1.5] text-text-muted">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}
