import { notFound } from "next/navigation";
import { Emoji } from "@/components/controls";
import { Hero, Main } from "@/components/page/Main";
import { getClients, getSettings } from "@/lib/data";
import { logFor, type LogEntry, type Tone } from "@/lib/log-data";
import { LogFilter } from "./filter";

export const metadata = { title: "Log · SEO Team" };

const SIGN: Record<Tone, [string, string]> = { ok: ["✓", "text-green"], warn: ["!", "text-amber"], bad: ["✕", "text-red"], muted: ["·", "text-text-muted"] };
const SHOW = ["all", "ai", "problems"] as const;
type Show = (typeof SHOW)[number];

/** Text from Claude and websites is shown as text, never as HTML. Big inputs are cut for the page. */
const pretty = (x: unknown, max = 6000) => {
  const t = JSON.stringify(x, null, 2) ?? "";
  return t.length > max ? `${t.slice(0, max)}\n… (${(t.length - max).toLocaleString("en-US")} more characters)` : t;
};

export default async function LogPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const show: Show = SHOW.includes(sp.show as Show) ? (sp.show as Show) : "all";
  const [all, s] = await Promise.all([logFor(c.id), getSettings()]);
  const list = all.filter((e) => show === "all" || (show === "ai" ? e.kind === "ai" : e.tone === "bad" || e.tone === "warn"));
  const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: s.timeZone, weekday: "long", month: "long", day: "numeric" });
  const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: s.timeZone, hour: "numeric", minute: "2-digit" });
  const groups = new Map<string, LogEntry[]>();
  for (const e of list) groups.set(day(e.at), [...(groups.get(day(e.at)) ?? []), e]);
  const aiCount = all.filter((e) => e.kind === "ai").length;

  return (
    <Main title={c.name}>
      <Hero icon={<Emoji name="settings" size={84} />} title="Log"
        lead={`Everything the team did for ${c.name} in the last 30 days: ${aiCount === 1 ? "1 Claude answer" : `${aiCount} Claude answers`} and every check, newest first.`} />
      <LogFilter show={show} />
      {groups.size === 0 ? (
        <p className="rounded-card bg-card p-5 text-text-muted">{show === "all" ? "Nothing yet. The first morning check fills this." : "Nothing here in the last 30 days."}</p>
      ) : [...groups].map(([d, items]) => (
        <section key={d}>
          <h2 className="mb-2.5 text-xl font-bold tracking-[-0.015em]">{d}</h2>
          <ul className="rounded-card bg-card px-5 py-1">
            {items.map((e, i) => {
              const [sign, cls] = SIGN[e.tone];
              return (
                <li key={i} className="flex gap-3 border-line py-3 [&+&]:border-t">
                  <span className="w-[68px] flex-none pt-px text-[0.9375rem] text-text-muted tabular-nums">{time(e.at)}</span>
                  <span aria-hidden className={`w-4 flex-none text-center font-bold ${cls}`}>{sign}</span>
                  <div className="min-w-0 flex-1">
                    <div className="break-words">{e.kind === "ai" && <span className="sr-only">AI: </span>}{e.text}{e.ai?.ms ? <span className="text-text-muted"> · {Math.max(1, Math.round(e.ai.ms / 1000))} s</span> : null}</div>
                    {e.reason && <div className={`mt-0.5 text-[0.9375rem] break-words ${cls === "text-text-muted" ? "text-text-muted" : cls}`}>{e.reason}</div>}
                    {e.ai && (e.ai.output !== null || e.ai.input !== null) && (
                      <details className="mt-1.5 group">
                        <summary className="press -ml-1 inline-flex min-h-11 cursor-pointer items-center rounded-row px-1 text-[0.9375rem] text-blue-text">What went in and what came back</summary>
                        {e.ai.output !== null && (
                          <>
                            <div className="mt-1 text-sm text-text-muted">Claude&apos;s answer</div>
                            <pre className="mt-1 max-h-[320px] overflow-auto rounded-tile bg-well p-3 text-sm whitespace-pre-wrap break-words">{pretty(e.ai.output)}</pre>
                          </>
                        )}
                        <div className="mt-2 text-sm text-text-muted">What Claude got</div>
                        <pre className="mt-1 max-h-[320px] overflow-auto rounded-tile bg-well p-3 text-sm whitespace-pre-wrap break-words">{pretty(e.ai.input)}</pre>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Main>
  );
}
