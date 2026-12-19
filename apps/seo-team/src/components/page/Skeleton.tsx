import type { CSSProperties, ReactNode } from "react";

/** One gray bar. Width and height in px or any CSS length. */
export function Bone({ w = "100%", h = 12, className = "", round }: { w?: number | string; h?: number | string; className?: string; round?: boolean }) {
  return <span aria-hidden className={`skeleton flex-none ${round ? "!rounded-full" : ""} ${className}`} style={{ width: w, height: h, maxWidth: "100%" } as CSSProperties} />;
}

/** Wraps a loading block so screen readers hear "Loading" once and nothing else. */
export function Loading({ children, label = "Loading" }: { children: ReactNode; label?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A page title with its lead line. */
export function TitleBones() {
  return <div className="flex flex-col gap-2"><Bone w={220} h={22} /><Bone w={360} h={13} /></div>;
}

/** The Summary card shape: an icon square, a small label and two lines. */
export function SummaryBones() {
  return (
    <div className="card flex items-start gap-3 px-4 py-3.5">
      <Bone w={32} h={32} className="!rounded-[8px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5"><Bone w={140} h={11} /><Bone w="85%" h={13} /><Bone w="55%" h={13} /></div>
    </div>
  );
}

/** The NumberRow shape: 2 on a phone, `n` across otherwise. */
export function NumberBones({ n = 4 }: { n?: number }) {
  return (
    <div className="card grid grid-cols-[repeat(var(--n),minmax(0,1fr))] overflow-hidden max-[760px]:grid-cols-2" style={{ "--n": n } as CSSProperties}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`flex flex-col gap-2 px-4 py-3.5 ${i ? "border-l border-line" : ""} max-[760px]:[&:nth-child(odd)]:border-l-0 max-[760px]:[&:nth-child(n+3)]:border-t`}>
          <Bone w="60%" h={11} /><Bone w={72} h={24} /><Bone w="45%" h={11} />
        </div>
      ))}
    </div>
  );
}

/** A card with a header and `rows` list rows. */
export function CardBones({ rows = 4, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`card min-w-0 overflow-hidden ${className}`}>
      <div className="flex min-h-12 items-center justify-between border-b border-line px-4"><Bone w={150} h={13} /><Bone w={90} h={11} /></div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-line px-4 py-3 [&+&]:border-t">
          <Bone w={24} h={24} round />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5"><Bone w={`${70 - (i % 3) * 12}%`} h={12} /><Bone w="35%" h={10} /></div>
          <Bone w={48} h={12} />
        </div>
      ))}
    </div>
  );
}

/** A chart card: header and a flat block. */
export function ChartBones() {
  return (
    <div className="card overflow-hidden">
      <div className="flex min-h-12 items-center border-b border-line px-4"><Bone w={160} h={13} /></div>
      <div className="p-4"><Bone h={180} className="!rounded-[8px]" /></div>
    </div>
  );
}

/** The usual client tab while it loads: summary, numbers, a chart and a list. */
export function TabBones() {
  return (
    <Loading>
      <SummaryBones />
      <NumberBones />
      <ChartBones />
      <CardBones rows={4} />
    </Loading>
  );
}

/** A small spinner for buttons and inline waits. */
export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width={size} height={size} className="flex-none animate-spin motion-reduce:animate-none">
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
      <path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
