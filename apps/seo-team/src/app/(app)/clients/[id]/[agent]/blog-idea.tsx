"use client";
import { useOptimistic, useTransition } from "react";
import { anotherIdea, undoBlog, writeBlog } from "@/app/actions/team";
import { Emoji } from "@/components/controls";
import { num } from "@/lib/words";

export type Idea = { id: string; title: string; why: string; phrase: string; monthly: number | null; points: string[]; writing: boolean };

/** "Blog idea for this week": Write a draft or Another idea. Its buttons are grey: the blue one belongs to the first suggestion. */
export function BlogIdea({ idea }: { idea: Idea }) {
  const [, start] = useTransition();
  const [writing, setWriting] = useOptimistic(idea.writing);
  const run = (next: boolean, act: (id: string) => Promise<void>) => start(async () => { setWriting(next); await act(idea.id); });
  return (
    <article className="flex flex-wrap gap-x-10 gap-y-5 rounded-card bg-card px-5 py-[22px]">
      <div className="min-w-0 flex-[2_1_300px]">
        <div className="text-[0.9375rem] text-violet-text">Found by Atlas, written by Penny</div>
        <h3 className="mt-1 mb-1.5 text-[1.375rem] leading-tight font-bold tracking-[-0.015em] break-words">{idea.title}</h3>
        <p className="text-text-soft">{idea.why}</p>
        {idea.monthly !== null && <p className="mt-2.5 text-text-muted">People search &quot;{idea.phrase}&quot; about {num(idea.monthly)} times a month.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2 max-[760px]:[&>button]:flex-1">
          {writing ? (
            <>
              <span role="status" className="text-green">✓ Penny is writing a draft</span>
              <button type="button" onClick={() => run(false, undoBlog)} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">Undo</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => run(true, writeBlog)} className="press flex min-h-11 items-center justify-center gap-2 rounded-[22px] bg-button-second pr-5 pl-3.5 font-semibold whitespace-nowrap text-white">
                <Emoji name="penny" size={24} />Write a draft
              </button>
              <button type="button" onClick={() => start(() => anotherIdea(idea.id))} className="press min-h-11 rounded-[22px] bg-button-quiet px-[18px] font-medium">Another idea</button>
            </>
          )}
        </div>
      </div>
      {idea.points.length > 0 && (
        <div className="min-w-0 flex-[1_1_240px]">
          <div className="font-semibold">What it would cover</div>
          <ul className="mt-2 list-disc pl-5 text-text-soft">{idea.points.map((p) => <li key={p} className="my-1.5">{p}</li>)}</ul>
        </div>
      )}
    </article>
  );
}
