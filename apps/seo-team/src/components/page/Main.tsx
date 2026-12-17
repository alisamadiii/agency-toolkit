import { Suspense, type ReactNode } from "react";
import { TopBar } from "@/components/shell/TopBar";
import { SuggestionList, type SuggestionRow } from "./SuggestionList";
import type { RangeId } from "@/lib/periods";

/** The page column: sticky top bar, then content up to 1400 wide with 28 between sections. */
export function Main({ title, range, children }: { title: string; range?: RangeId; children: ReactNode }) {
  return (
    <main className="max-w-full min-w-0 flex-[999_1_560px]">
      <Suspense><TopBar title={title} range={range} /></Suspense>
      <div className="mx-auto flex max-w-[1400px] flex-col gap-7 px-9 pt-5 pb-14 max-[760px]:px-4">{children}</div>
    </main>
  );
}

/** Emoji or logo at 84, the title and the lead sentence. */
export function Hero({ icon, title, lead, aside }: { icon: ReactNode; title: string; lead: string; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-[22px] gap-y-4">
      {icon}
      <div className="min-w-0 flex-[1_1_260px]">
        <h1 className="line-clamp-2 text-[clamp(2rem,4vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.022em] break-words">{title}</h1>
        <p className="mt-2 max-w-[680px] text-[1.1875rem] leading-[1.4] text-text-muted">{lead}</p>
      </div>
      {aside}
    </header>
  );
}

export function SectionTitle({ children, small }: { children: ReactNode; small?: boolean }) {
  return small
    ? <h2 className="mb-2.5 text-xl leading-tight font-bold tracking-[-0.015em]">{children}</h2>
    : <h2 className="mb-3 text-2xl leading-[1.2] font-bold tracking-[-0.017em]">{children}</h2>;
}

export const Note = ({ children }: { children: ReactNode }) => <p className="mx-1 mt-2.5 text-sm text-text-muted">{children}</p>;

/** "Suggested improvements" with its rows. `notice` says when the team could not write today. */
export function Suggestions({ title = "Suggested improvements", rows, show, notice }: { title?: string; rows: SuggestionRow[]; show?: number; notice?: string }) {
  return (
    <section className="min-w-0 flex-[3_1_min(460px,100%)]">
      <SectionTitle>{title}</SectionTitle>
      <SuggestionList rows={rows} show={show} notice={notice} />
    </section>
  );
}
