"use client";
import { useOptimistic } from "react";
import { useAction } from "@/components/page/Toast";
import { anotherIdea, undoBlog, writeBlog } from "@/app/actions/team";
import { Icon } from "@/components/Icon";
import { Card } from "@/components/ui";
import { num } from "@/lib/words";

export type Idea = { id: string; title: string; why: string; phrase: string; monthly: number | null; points: string[]; writing: boolean };

/** "Blog idea for this week" (design spec 7): Write a draft (primary) and Another idea. */
export function BlogIdea({ idea }: { idea: Idea }) {
  const [, start] = useAction();
  const [writing, setWriting] = useOptimistic(idea.writing);
  const run = (next: boolean, act: (id: string) => Promise<void>) => start(async () => { setWriting(next); await act(idea.id); });
  return (
    <Card title="Blog idea for this week" note="Found by Atlas, written by Penny">
    <article className="flex flex-wrap gap-x-10 gap-y-4 px-4 py-3.5">
      <div className="min-w-0 flex-[2_1_300px]">
        <h3 className="text-sm font-semibold break-words">{idea.title}</h3>
        <p className="mt-0.5 text-[13px] text-text-soft">{idea.why}</p>
        {idea.monthly !== null && <p className="mt-2 text-[13px] text-text-muted">People search &quot;{idea.phrase}&quot; about {num(idea.monthly)} times a month.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2 max-[760px]:[&>button]:flex-1">
          {writing ? (
            <>
              <span role="status" className="text-[13px] text-good">✓ Penny is writing a draft</span>
              <button type="button" onClick={() => run(false, undoBlog)} className="btn btn-quiet">Undo</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => run(true, writeBlog)} className="btn btn-primary">
                <Icon name="penny" />Write a draft
              </button>
              <button type="button" onClick={() => start(() => anotherIdea(idea.id))} className="btn btn-secondary">Another idea</button>
            </>
          )}
        </div>
      </div>
      {idea.points.length > 0 && (
        <div className="min-w-0 flex-[1_1_240px]">
          <div className="text-xs font-medium text-text-muted">What it would cover</div>
          <ul className="mt-1.5 list-disc pl-5 text-[13px] text-text-soft">{idea.points.map((p) => <li key={p} className="my-1">{p}</li>)}</ul>
        </div>
      )}
    </article>
    </Card>
  );
}
