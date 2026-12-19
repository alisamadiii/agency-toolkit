"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { stepSpring, type SpringState } from "../lib/spring";

type Props = {
  label: string; // "Google clicks"
  now: number[];
  before: number[];
  days: string[]; // one label per point: "Dec 8" or "Week of Sep 15"
  max: number;
  topLabel?: string; // defaults to max. Use "Position 1" with lowerIsBetter
  lowerIsBetter?: boolean; // average position: 1 sits at the top
  format?: (v: number) => string;
};

export function LineChart({ label, now, before, days, max, topLabel, lowerIsBetter, format = (v) => v.toLocaleString("en-US") }: Props) {
  const n = now.length;
  const toY = (v: number) => (lowerIsBetter ? 1 - (v - 1) / (max - 1) : v / max);
  const goal = [...now, ...before].map(toY);
  const key = goal.join();
  const live = useRef<SpringState>({ x: goal, v: goal.map(() => 0) });
  const [, redraw] = useState(0);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const s = live.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setAt(null);
    if (still || s.x.length !== goal.length) { // a different number of points cannot morph: jump
      live.current = { x: [...goal], v: goal.map(() => 0) };
      redraw((i) => i + 1);
      return;
    }
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      const done = stepSpring(s, goal, (t - last) / 1000);
      last = t;
      if (done) s.x = [...goal]; else raf = requestAnimationFrame(tick);
      redraw((i) => i + 1);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf); // position and speed stay in the ref, so a new change continues smoothly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shown = live.current.x.length === goal.length ? live.current.x : goal;
  const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${((i / (n - 1)) * 1000).toFixed(1)} ${((1 - y) * 220).toFixed(1)}`).join("");
  const line = path(shown.slice(0, n));
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };

  return (
    <div className="px-5 py-4">
      <div className="flex flex-wrap justify-between gap-x-5 gap-y-1 text-[13px]">
        <span className="font-medium">{at === null ? label : `${days[at]}: ${format(now[at])}, was ${format(before[at])}`}</span>
        <span className="flex gap-3.5 text-xs text-text-muted">
          <span><i className="mr-1.5 inline-block h-0.5 w-3.5 rounded-sm bg-accent align-middle" />This period</span>
          <span><i className="mr-1.5 inline-block w-3.5 border-t-2 border-dashed border-text-muted align-middle" />Period before</span>
        </span>
      </div>
      <div className="relative mt-7 h-[240px] cursor-crosshair touch-pan-y" onPointerMove={scrub} onPointerDown={scrub} onPointerLeave={() => setAt(null)}>
        <svg role="img" aria-label={`${label}, now and the period before`} viewBox="0 0 1000 220" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          {[1, 110, 219].map((y) => <path key={y} d={`M0 ${y}H1000`} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}
          <path d={`${line}L1000 220L0 220Z`} fill="var(--accent)" fillOpacity={0.1} />
          <path d={path(shown.slice(n))} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="5 5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute -top-5 right-0 text-xs text-text-muted">{topLabel ?? format(max)}</span>
        {at !== null && (
          <>
            <span className="pointer-events-none absolute inset-y-0 w-px bg-line-strong" style={{ left: `${(at / (n - 1)) * 100}%` }} />
            <span className="pointer-events-none absolute -ml-[5px] -mt-[5px] size-2.5 rounded-full bg-accent ring-[3px] ring-card" style={{ left: `${(at / (n - 1)) * 100}%`, top: `${(1 - shown[at]) * 100}%` }} />
          </>
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs text-text-muted"><span>{days[0].replace("Week of ", "")}</span><span>{days[n - 1].replace("Week of ", "")}</span></div>
    </div>
  );
}
