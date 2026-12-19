import { Suspense, type ReactNode } from "react";
import { TopBar, type Crumb } from "@/components/shell/TopBar";
import { Card } from "@/components/ui";
import { SuggestionList, type SuggestionRow } from "./SuggestionList";
import type { RangeId } from "@/lib/periods";

/** The page column: the sticky top bar, then the content. */
export function Main({ crumbs, context, range, children }: { crumbs: Crumb[]; context?: string; range?: RangeId; children: ReactNode }) {
  return (
    <main className="max-w-full min-w-0 flex-[999_1_560px]">
      <Suspense><TopBar crumbs={crumbs} context={context} range={range} /></Suspense>
      <Content>{children}</Content>
    </main>
  );
}

/** Up to 1240 wide, padding 24 28 56, 20 between blocks. 16 on a phone. */
export function Content({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-7 pt-6 pb-14 max-[760px]:px-4 max-[760px]:pt-4">{children}</div>;
}

export const Note = ({ children }: { children: ReactNode }) => <p className="-mt-2 px-1 text-xs text-text-muted">{children}</p>;

/** "Suggested improvements" with its rows. `notice` says when the team could not write today. */
export function Suggestions({ title = "Suggested improvements", rows, show, notice }: { title?: string; rows: SuggestionRow[]; show?: number; notice?: string }) {
  return (
    <Card title={title} note="Approving only prepares a draft" className="flex-[3_1_min(460px,100%)]">
      <SuggestionList rows={rows} show={show} notice={notice} />
    </Card>
  );
}

/** Two cards side by side that stack on a phone. */
export const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-start gap-5">{children}</div>;
