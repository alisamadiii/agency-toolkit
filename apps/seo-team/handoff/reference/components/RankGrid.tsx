import { countTones, rankLabel, tone, type Tone } from "../lib/rank-grid";

const COLOR: Record<Tone, string> = { top: "bg-green", middle: "bg-amber", low: "bg-red" };

/** 25 Google Maps positions around the shop. Rings are distance, not streets: never draw an invented map. */
export function RankGrid({ client, points }: { client: string; points: { x: number; y: number; rank: number }[] }) {
  const n = countTones(points.map((p) => p.rank));
  return (
    <>
      <div role="img" aria-label={`${client} positions: top 3 at ${n.top} spots, 4 to 10 at ${n.middle}, 11 or lower at ${n.low}`} className="relative mx-auto aspect-square w-full max-w-[520px]">
        <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 size-full">
          <circle cx="50" cy="50" r="40" fill="var(--color-map-outer)" stroke="var(--color-map-line)" strokeWidth=".4" />
          <circle cx="50" cy="50" r="20" fill="var(--color-map-inner)" stroke="var(--color-map-line)" strokeWidth=".4" />
        </svg>
        {[["2 mi", "32.7%"], ["4 mi", "11.3%"]].map(([text, top]) => (
          <span key={text} style={{ top }} className="absolute left-[60%] hidden -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[0.8125rem] text-text-soft min-[761px]:block">{text}</span>
        ))}
        {points.map((p) => (
          <span key={`${p.x},${p.y}`} style={{ left: `${50 + p.x * 20}%`, top: `${50 + p.y * 20}%` }}
            className={`absolute -ml-[22px] -mt-[22px] grid size-11 place-items-center rounded-full font-bold tabular-nums text-on-dot transition-colors duration-[220ms] motion-reduce:transition-none ${COLOR[tone(p.rank)]} ${p.x || p.y ? "" : "ring-4 ring-white"}`}>
            {rankLabel(p.rank)}
          </span>
        ))}
      </div>
      <div className="mt-3.5 flex flex-wrap justify-center gap-x-[22px] gap-y-2 text-[0.9375rem]">
        {([["top", "Top 3"], ["middle", "4 to 10"], ["low", "11 or lower"]] as const).map(([t, text]) => (
          <span key={t} className="inline-flex items-center gap-2"><i className={`size-3 rounded-full ${COLOR[t]}`} />{text}: {n[t]}</span>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-text-muted">The white ring marks the shop. Dots are 2 miles apart, north is up.</p>
    </>
  );
}
