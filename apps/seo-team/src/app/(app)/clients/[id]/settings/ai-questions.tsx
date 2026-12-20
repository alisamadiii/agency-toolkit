"use client";
import { useState } from "react";
import { addQuestion, removeQuestion, setApproved, startJob } from "@/app/actions/visibility";
import { Switch } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { useAction, useToast } from "@/components/page/Toast";

type Q = { id: number; question: string; approved: boolean };

/**
 * The questions checked on Google AI and ChatGPT (design spec 7c). Claude suggests them; only approved ones are
 * checked, so the owner controls what is asked and what it costs.
 */
export function AiQuestions({ clientId, questions, busy, stuck, failed, max }: { clientId: string; questions: Q[]; busy: boolean; stuck: boolean; failed: string | null; max: number }) {
  const [pending, run] = useAction();
  const say = useToast();
  const [text, setText] = useState("");
  const approved = questions.filter((q) => q.approved).length;
  return (
    <section id="ai-questions" aria-label="Questions people ask AI" className="card scroll-mt-20 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold">Questions people ask AI</h2>
          <p className="text-xs text-text-muted">{approved} of {max} approved. Only approved questions are checked, each one on Google AI and ChatGPT every week.</p>
        </div>
        <button type="button" className="btn btn-secondary" disabled={pending || busy} aria-busy={busy || undefined}
          onClick={() => run(() => startJob(clientId, "ai_questions"), "Could not ask Claude. Try again.")}>
          {!busy && <Icon name="spark" size={14} />}{busy ? (stuck ? "Waiting for the worker…" : "Claude is writing…") : failed ? "Try again" : questions.length ? "Suggest more with Claude" : "Suggest questions with Claude"}
        </button>
      </div>
      {busy && !stuck && <p role="status" className="border-b border-line px-4 py-2.5 text-[13px] text-text-soft">Claude is reading the Business answers and searches. New questions show here in about 20 seconds, switched off.</p>}
      {stuck && <p role="status" className="border-b border-line px-4 py-2.5 text-[13px] text-warn">! The worker has not picked this up. Is it running?</p>}
      {!busy && failed && <p role="status" className="border-b border-line px-4 py-2.5 text-[13px] text-warn">! Claude could not write the questions. {failed}</p>}
      {questions.length === 0 && !busy && <p className="px-4 py-4 text-[13px] text-text-muted">No questions yet. Claude suggests them from the Business answers, the city and the searches that bring visitors.</p>}
      <ul>
        {questions.map((q) => (
          <li key={q.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5">
            <Switch checked={q.approved} aria-label={`Check "${q.question}"`} disabled={pending || (!q.approved && approved >= max)}
              onChange={(e) => { const on = e.currentTarget.checked; run(async () => { const m = await setApproved(q.id, on); if (m.message) say(m.message); }); }} />
            <span className={`min-w-0 flex-1 text-[13px] [overflow-wrap:anywhere] ${q.approved ? "" : "text-text-muted"}`}>{q.question}</span>
            <button type="button" className="btn btn-quiet !px-2" aria-label={`Remove "${q.question}"`} title="Remove" disabled={pending}
              onClick={() => run(() => removeQuestion(q.id))}><Icon name="x" size={14} /></button>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap gap-2 px-4 py-3" onSubmit={(e) => {
        e.preventDefault();
        const v = text;
        run(async () => { const r = await addQuestion(clientId, v); if (r.message) say(r.message); else setText(""); });
      }}>
        <label className="sr-only" htmlFor="ai-q-new">Add your own question</label>
        <input id="ai-q-new" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add your own, like: Best donuts for an office order in Jacksonville?"
          className="field h-8 min-w-0 flex-[1_1_260px] rounded-control px-2.5 text-[13px]" />
        <button type="submit" className="btn btn-secondary" disabled={pending || text.trim().length < 5 || approved >= max}><Icon name="plus" size={14} />Add</button>
      </form>
    </section>
  );
}
