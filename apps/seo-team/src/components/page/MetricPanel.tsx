"use client";
import { useState } from "react";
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

/** Number tiles that pick what the chart shows. The chart morphs between tiles with the same number of points. */
export function MetricPanel({ tiles, labels, cols, changes = [] }: { tiles: Tile[]; labels: string[]; cols: 2 | 3 | 4; changes?: Marker[] }) {
  const [on, setOn] = useState(tiles.find((t) => t.chart)?.id ?? tiles[0]?.id);
  const tile = tiles.find((t) => t.id === on && t.chart) ?? tiles.find((t) => t.chart);
  const grid = { 2: "grid-cols-2", 3: "grid-cols-3 max-[760px]:grid-cols-2", 4: "grid-cols-4 max-[760px]:grid-cols-2" }[cols];
  return (
    <section aria-label="Numbers" className="rounded-card bg-card px-2.5 pt-2.5 pb-5">
      <div className={`grid gap-1.5 ${grid}`}>
        {tiles.map((t) => (
          <button key={t.id} type="button" disabled={!t.chart} aria-pressed={t.chart ? t.id === tile?.id : undefined} onClick={() => setOn(t.id)}
            className={`press min-w-0 rounded-tile px-4 py-3.5 text-left leading-[1.25] disabled:cursor-default max-[760px]:px-2.5 max-[760px]:py-3 ${t.id === tile?.id ? "bg-selected" : ""}`}>
            <span className="block text-[0.9375rem] text-text-soft">{t.label}</span>
            <span className="my-0.5 block text-[2.125rem] font-bold tracking-[-0.02em] tabular-nums max-[760px]:text-[26px]">{t.value}</span>
            <span className={`block text-[0.9375rem] ${toneClass[t.move.tone]}`}>{t.move.text}</span>
          </button>
        ))}
      </div>
      {tile?.chart && labels.length > 1 && (
        <LineChart label={tile.label} now={tile.chart.now} before={tile.chart.before} days={labels} max={tile.chart.max}
          lowerIsBetter={tile.chart.lowerIsBetter} topLabel={tile.chart.lowerIsBetter ? "Position 1" : undefined} format={FORMAT[tile.chart.kind]} />
      )}
      {tile?.chart && <ChangeMarkers markers={changes} points={labels.length} />}
    </section>
  );
}
