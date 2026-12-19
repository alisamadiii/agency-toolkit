import { countTones, rankLabel, tone, type Tone } from "../lib/rank-grid";

const COLOR: Record<Tone, string> = { top: "var(--good)", middle: "var(--warn)", low: "var(--bad)" };

/** 25 Google Maps positions around the shop. Rings are distance, not streets: never draw an invented map. */
export function RankGrid({ client, points }: { client: string; points: { x: number; y: number; rank: number }[] }) {
  const n = countTones(points.map((p) => p.rank));
  return (
    <>
      <div role="img" aria-label={`${client} positions: top 3 at ${n.top} spots, 4 to 10 at ${n.middle}, 11 or lower at ${n.low}`} className="relative mx-auto aspect-square w-full max-w-[520px]">
        <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 size-full">
          <circle cx="50" cy="50" r="44" fill="var(--map-outer)" stroke="var(--line)" strokeWidth=".3" />
          <circle cx="50" cy="50" r="22" fill="var(--map-inner)" stroke="var(--line)" strokeWidth=".3" />
          <path d="M50 4V96M4 50H96" stroke="var(--line)" strokeWidth=".25" strokeDasharray="1 1.5" />
        </svg>
        {[["2 mi", "30%"], ["4 mi", "8%"]].map(([text, top]) => (
          <span key={text} style={{ top }} className="absolute left-[61%] hidden -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-text-muted min-[761px]:block">{text}</span>
        ))}
        {points.map((p) => (
          <span key={`${p.x},${p.y}`} style={{ left: `${50 + p.x * 20}%`, top: `${50 + p.y * 20}%`, color: COLOR[tone(p.rank)], background: `color-mix(in srgb, ${COLOR[tone(p.rank)]} 16%, var(--card))`,
              boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${COLOR[tone(p.rank)]} 45%, transparent)` + (p.x || p.y ? "" : ", 0 0 0 3px var(--card), 0 0 0 5px var(--text)") }}
            className="absolute -ml-[15px] -mt-[15px] grid size-[30px] place-items-center rounded-full text-[11.5px] font-semibold tabular-nums transition-colors duration-[220ms] motion-reduce:transition-none max-[760px]:-ml-3 max-[760px]:-mt-3 max-[760px]:size-6 max-[760px]:text-[10.5px]">
            {rankLabel(p.rank)}
          </span>
        ))}
      </div>
      <div className="mt-3.5 flex flex-wrap justify-center gap-x-[18px] gap-y-1.5 text-xs">
        {([["top", "Top 3"], ["middle", "4 to 10"], ["low", "11 or lower"]] as const).map(([t, text]) => (
          <span key={t} className="inline-flex items-center gap-2"><i className="size-2 rounded-full" style={{ background: COLOR[t] }} />{text}: {n[t]}</span>
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-text-muted">The ringed dot is the shop. Dots are 2 miles apart, north is up.</p>
    </>
  );
}
