"use client";
import { useState } from "react";

export type Marker = { index: number; label: string; when: string; titles: string[] };

/**
 * Numbered website changes under the chart, lined up with its points. A strip of its own, so the handoff's
 * LineChart stays as it is. Each number is a button: hover or focus shows what went live.
 */
export function ChangeMarkers({ markers, points }: { markers: Marker[]; points: number }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!markers.length || points < 2) return null;
  return (
    <div className="relative mx-3 mt-3 h-7" aria-label="Website changes on these dates" role="group">
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
      {markers.map((m) => {
        const left = (m.index / (points - 1)) * 100;
        const show = open === m.index;
        return (
          <span key={m.index} className="absolute top-0" style={{ left: `${left}%` }}>
            <button type="button" aria-describedby={show ? `chg-${m.index}` : undefined}
              aria-label={`Change ${m.label} on ${m.when}: ${m.titles.slice(0, 4).join("; ")}`}
              onMouseEnter={() => setOpen(m.index)} onMouseLeave={() => setOpen(null)} onFocus={() => setOpen(m.index)} onBlur={() => setOpen(null)}
              className="press relative -ml-3.5 grid h-7 min-w-7 place-items-center rounded-full bg-selected-strong px-1.5 text-[0.75rem] font-semibold tabular-nums">
              {m.label}
            </button>
            {show && (
              <span id={`chg-${m.index}`} role="tooltip"
                className={`absolute bottom-[calc(100%+8px)] z-[1] w-max max-w-[280px] rounded-row bg-well px-3 py-2.5 text-sm ${left > 60 ? "right-0 translate-x-3.5" : "-translate-x-3.5"}`}>
                <span className="block font-semibold">{m.when}: {m.titles.length} {m.titles.length === 1 ? "change" : "changes"} went live</span>
                {m.titles.slice(0, 4).map((t, i) => <span key={i} className="mt-1 block break-words text-text-soft">{t}</span>)}
                {m.titles.length > 4 && <span className="mt-1 block text-text-muted">+{m.titles.length - 4} more</span>}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
