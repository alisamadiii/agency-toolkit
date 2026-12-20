import Link from "next/link";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, Summary, table } from "@/components/ui";
import { aiSummary, nextStep, readyList, type Result } from "@/lib/ai-answers";
import { connectionStates, getSettings, type ClientWithStatus } from "@/lib/data";
import { aiFor, aiProgress, busyJobs, lastFailure, questionsFor } from "@/lib/visibility-data";
import { AskButton, FailStrip, JobButton } from "./visibility-buttons";

const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const RESULT: Record<Result, { word: string; className: string }> = {
  linked: { word: "Linked", className: "text-good" }, mentioned: { word: "Mentioned", className: "text-good" }, no: { word: "No", className: "text-text-muted" },
};
const checkedLabel = (day: string) => `checked ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${day}T00:00:00Z`))}`;

/** Visibility > AI answers (design spec 7c): what Google AI Overviews and ChatGPT say when people ask about this kind of business. */
export async function AiAnswers({ c }: { c: ClientWithStatus }) {
  const [data, questions, conn, s, busy, failed, prog] = await Promise.all([aiFor(c.id), questionsFor(c.id), connectionStates(), getSettings(), busyJobs(c.id), lastFailure(c.id, "ai_check"), aiProgress(c.id)]);
  const progress = prog ? `${prog.done} of ${prog.all} questions` : null;
  const day = WEEKDAY[s.localWeekday] ?? "Monday";
  const approved = questions.filter((q) => q.approved).length;
  const working = busy.has("ai_check") || busy.has("ai_questions");
  const head = <Summary icon="spark" who="Atlas" what={`AI answers, ${data.checkedOn ? checkedLabel(data.checkedOn) : `checked every ${day}`}`}>What Google AI Overviews and ChatGPT say when people ask about {c.name}&apos;s kind of business.</Summary>;
  const refresh = working && <AutoRefresh every={4000} />;

  if (!conn.dataforseo?.ok && !data.checkedOn) {
    return <>{head}<EmptyState icon="spark" title="DataForSEO is not set up">{conn.dataforseo?.detail ?? "Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD on the worker."} AI answers stay empty until then.</EmptyState></>;
  }
  if (!data.checkedOn) {
    const qFailed = await lastFailure(c.id, "ai_questions");
    return (
      <>
        {head}{refresh}
        <EmptyState icon="spark" title={approved ? `Atlas runs the first AI check on ${day}.` : "Choose the questions to check"}
          action={<div className="flex flex-wrap justify-center gap-2">
            {approved > 0 && <JobButton clientId={c.id} kind="ai_check" label={`Check ${approved} questions now`} busy={busy.has("ai_check")} stuck={busy.stuck.has("ai_check")} progress={progress} failed={failed} primary />}
            {approved === 0 && questions.length === 0 && <JobButton clientId={c.id} kind="ai_questions" label="Suggest questions with Claude" busy={busy.has("ai_questions")} stuck={busy.stuck.has("ai_questions")} failed={qFailed} primary />}
            <Link href={`/clients/${c.id}/settings#ai-questions`} className="btn btn-secondary">{questions.length ? `Review ${questions.length} questions` : "Write your own"}</Link>
          </div>}>
          {approved ? `${approved} approved questions are checked on Google AI and ChatGPT every ${day}.` : "Claude suggests the questions people ask AI about this kind of business. Only the ones you approve are checked."}
        </EmptyState>
      </>
    );
  }

  const sum = aiSummary(data.rows);
  const ready = data.ready ? readyList(data.ready) : null;
  const byQuestion = [...new Map(data.rows.map((r) => [r.questionId, r.question])).entries()];
  const cell = (id: number, engine: "google_ai" | "chatgpt") => RESULT[data.rows.find((r) => r.questionId === id && r.engine === engine)?.result ?? "no"];
  const change = data.before ? sum.mentioned - data.before.mentioned : null;
  const step = ready ? nextStep(ready, data.rows) : null;
  return (
    <>
      {head}{refresh}
      <section aria-label="AI answers in numbers" className="card grid grid-cols-3 overflow-hidden [&>*+*]:border-l max-[760px]:grid-cols-1 max-[760px]:[&>*+*]:border-l-0 max-[760px]:[&>*+*]:border-t">
        <Tile label="Mentioned in" value={`${sum.mentioned} of ${sum.questions}`} sub="questions people ask AI"
          change={change === null ? null : change > 0 ? { text: `↑ ${change} since last month`, className: "text-good" } : change < 0 ? { text: `↓ ${-change} since last month`, className: "text-bad" } : { text: "Same as last month", className: "text-text-muted" }} />
        <Tile label="Pages AI links to" value={String(sum.pages.length)} sub={sum.pages.length ? sum.pages.slice(0, 3).join(", ") + (sum.pages.length > 3 ? ` and ${sum.pages.length - 3} more` : "") : "None yet"} />
        <Tile label="Top competitor" value={sum.topCompetitor ? `${sum.topCompetitor.questions} of ${sum.questions}` : "None"} sub={sum.topCompetitor?.name ?? "No other business named"} />
      </section>
      <div className="flex flex-wrap items-start gap-5">
        <Card title="Questions people ask AI" note="Google AI Overviews and ChatGPT" className="min-w-0 flex-[2_1_520px]"
          action={<JobButton clientId={c.id} kind="ai_check" label="Check now" busy={busy.has("ai_check")} stuck={busy.stuck.has("ai_check")} progress={progress} failed={failed} compact />}>
          <FailStrip busy={busy.has("ai_check")} stuck={busy.stuck.has("ai_check")} failed={failed} />
          <table className={`${table.wrap} table-fixed`}>
            <thead>
              <tr className={table.headRow}>
                <th scope="col" className="text-left">Question</th>
                <th scope="col" className="w-[104px] text-left max-[560px]:w-[86px]">Google AI</th>
                <th scope="col" className="w-[104px] text-left max-[560px]:w-[86px]">ChatGPT</th>
              </tr>
            </thead>
            <tbody>
              {byQuestion.map(([id, q]) => {
                const g = cell(id, "google_ai"), gpt = cell(id, "chatgpt");
                return (
                  <tr key={id} className={table.row}>
                    <td className="text-text-soft [overflow-wrap:anywhere]">{q}</td>
                    <td className={g.className}>{g.word}</td>
                    <td className={gpt.className}>{gpt.word}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {step && (
            <p className="m-4 mt-3 flex gap-2.5 rounded-control bg-accent-soft px-3 py-2.5 text-[13px] leading-[1.5]">
              <span className="mt-0.5 flex-none text-accent-text"><Icon name="spark" size={14} /></span>
              <span><span className="font-semibold">Next step:</span> {step}</span>
            </p>
          )}
        </Card>
        {ready && (
          <Card title="Ready for AI" note={`${ready.filter((r) => r.done).length} of ${ready.length} done`} className="min-w-0 flex-[1_1_320px]">
            <ul className="px-4">
              {ready.map((r) => (
                <li key={r.id} className="flex items-start gap-2.5 border-b border-line py-3 last:border-b-0">
                  <span className={`mt-0.5 flex-none ${r.done ? "text-good" : "text-warn"}`}><Icon name={r.done ? "check" : "alert"} size={14} label={r.done ? "Done" : "Not done"} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">{r.title}</div>
                    <div className="text-xs text-text-muted">{r.line}</div>
                  </div>
                  {!r.done && r.ask && <AskButton clientId={c.id} who={r.ask} item={{ kind: "ready", id: r.id }} />}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}

export function Tile({ label, value, sub, change, tone }: { label: string; value: string; sub: string; change?: { text: string; className: string } | null; tone?: string }) {
  return (
    <div className="min-w-0 border-line px-4 py-3.5">
      <div className="text-[12.5px] text-text-muted">{label}</div>
      <div className="mt-1 text-[22px] leading-8 font-semibold tabular-nums">{value}</div>
      {sub && <div className={`truncate text-xs ${tone ?? "text-text-muted"}`}>{sub}</div>}
      {change && <div className={`mt-0.5 text-xs ${change.className}`}>{change.text}</div>}
    </div>
  );
}
