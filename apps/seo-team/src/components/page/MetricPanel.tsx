"use client";
import { useState, type CSSProperties } from "react";
import { LineChart } from "@/components/LineChart";
import { ChangeMarkers, type Marker } from "./ChangeMarkers";
import { num, pct, pos, toneClass, type Move } from "@/lib/words";

export type Kind = "num" | "pct" | "pos";
const FORMAT: Record<Kind, (v: number) => string> = { num: (v) => num(Math.round(v)), pct, pos };

export type Tile = {
  id: string;
  label: string;
  value: string;
  move: Move;
  chart: { now: number[]; before: number[]; max: number; lowerIsBetter?: boolean; kind: Kind } | null; // null: nothing to draw
};

/**
 * The chart card (design spec 4): the number row on top, each cell a button; the open one has a 2px coral line.
 * The chart morphs between cells with the same number of points.
 */
export function MetricPanel({ tiles, labels, changes = [] }: { tiles: Tile[]; labels: string[]; changes?: Marker[] }) {
  const [on, setOn] = useState(tiles.find((t) => t.chart)?.id ?? tiles[0]?.id);
  const tile = tiles.find((t) => t.id === on && t.chart) ?? tiles.find((t) => t.chart);
  return (
    <section aria-label="Numbers" className="card overflow-hidden">
      <div className="grid grid-cols-[repeat(var(--n),minmax(0,1fr))] border-b border-line max-[760px]:grid-cols-2" style={{ "--n": tiles.length } as CSSProperties}>
        {tiles.map((t, i) => {
          const open = t.id === tile?.id;
          return (
            <button key={t.id} type="button" disabled={!t.chart} aria-pressed={t.chart ? open : undefined} onClick={() => setOn(t.id)}
              className={`press relative min-w-0 px-4 py-3.5 text-left disabled:cursor-default ${i ? "border-l border-line" : ""} max-[760px]:[&:nth-child(odd)]:border-l-0 max-[760px]:[&:nth-child(n+3)]:border-t ${open ? "bg-hover" : "enabled:hover:bg-hover"}`}>
              <span className="block text-[12.5px] text-text-muted">{t.label}</span>
              <span className={`mt-1 block font-semibold tabular-nums ${/\d/.test(t.value) ? "text-2xl leading-8" : "text-base leading-8"}`}>{t.value}</span>
              <span className={`block text-[12.5px] ${toneClass[t.move.tone]}`}>{t.move.text}</span>
              {open && <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
            </button>
          );
        })}
      </div>
      {tile?.chart && labels.length > 1 && (
        <LineChart label={tile.label} now={tile.chart.now} before={tile.chart.before} days={labels} max={tile.chart.max}
          lowerIsBetter={tile.chart.lowerIsBetter} topLabel={tile.chart.lowerIsBetter ? "Position 1" : undefined} format={FORMAT[tile.chart.kind]} />
      )}
      {tile?.chart && <div className="px-5 pb-4"><ChangeMarkers markers={changes} points={labels.length} /></div>}
    </section>
  );
}
