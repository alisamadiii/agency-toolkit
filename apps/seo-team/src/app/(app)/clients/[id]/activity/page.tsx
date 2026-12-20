import { notFound } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";
import { getClients, getSettings } from "@/lib/data";
import { logFor, type LogItem } from "@/lib/log-data";
import { counts, inFilter, layoutLog, type Filter, type ViewRow } from "@/lib/log-view";
import { CopyRaw, LogFilter } from "./filter";

export const metadata = { title: "Activity · SEO Team" };

const FILTERS: Filter[] = ["all", "notes", "problems"];
const AGENT: Record<string, { name: string; icon: IconName }> = {
  sunny: { name: "Sunny", icon: "sunny" }, scout: { name: "Scout", icon: "scout" }, pulse: { name: "Pulse", icon: "pulse" },
  atlas: { name: "Atlas", icon: "atlas" }, penny: { name: "Penny", icon: "penny" }, fixer: { name: "Fixer", icon: "fixer" },
};

/**
 * The Log tab (design spec 8b): what the team did, and does anything need the owner. Rows are plain words written
 * when the work finished. Never JSON, code or Google's own error text: those stay behind "Copy raw data".
 */
export default async function LogPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const show: Filter = FILTERS.includes(sp.show as Filter) ? (sp.show as Filter) : "all";
  const [all, s] = await Promise.all([logFor(c.id), getSettings()]);
  const tz = s.timeZone;
  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const now = new Date();
  const today = dayKey(now), yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const monthDay = (k: string) => new Date(`${k}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric" });
  const heading = (k: string) => `${k === today ? "Today" : k === yesterday ? "Yesterday" : new Date(`${k}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" })} · ${monthDay(k)}`;
  const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });

  const days = layoutLog(all, (r) => dayKey(r.at), monthDay);
  const n = counts(days);
  const shown = days.map((d) => ({ ...d, rows: d.rows.filter((r) => inFilter(r.kind, show)) })).filter((d) => d.rows.length);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LogFilter show={show} notes={n.notes} problems={n.problems} />
      </div>
      {shown.length === 0 ? (
        <p className="card p-4 text-[13px] text-text-muted">
          {all.length === 0 ? `Nothing yet. The team's first check runs tomorrow at ${s.reportTime.slice(0, 5).replace(/^0/, "")} AM.` : show === "notes" ? "No team notes in the last 90 days." : "No problems in the last 90 days."}
        </p>
      ) : shown.map((d) => (
        <section key={d.day} aria-label={heading(d.day)}>
          <h2 className="mb-2 px-1 text-xs font-semibold text-text-muted">{heading(d.day)}</h2>
          <ul className="card">
            {d.rows.map((r) => <Row key={r.id} r={r} time={time(r.at)} clientId={c.id} />)}
          </ul>
        </section>
      ))}
    </>
  );
}

function Row({ r, time, clientId }: { r: ViewRow<LogItem>; time: string; clientId: string }) {
  const d = r.details ?? {};
  const agent = r.agent ? AGENT[r.agent] : null;
  const timeCell = <span className="w-[60px] flex-none pt-0.5 text-xs text-text-muted tabular-nums max-[760px]:hidden">{time}</span>;

  // An older day with the same problem: one line pointing to the newest one.
  if (r.stillSameAs) return (
    <li className="flex items-start gap-3 border-line px-4 py-2.5 text-[13px] [&+&]:border-t">
      {timeCell}
      <span aria-hidden className="mt-0.5 flex-none text-warn"><Icon name="alert" size={14} /></span>
      <span className="min-w-0 text-text-muted"><span className="text-text-soft">{r.title}.</span> Still the same. The steps to fix it are under {r.stillSameAs}.</span>
    </li>
  );

  const icon = r.kind === "ok" ? <span className="mt-0.5 flex-none text-good"><Icon name="check" /></span>
    : r.kind === "you" ? <span className="mt-0.5 flex-none text-text-muted"><Icon name="user" /></span>
    : r.kind === "warn" ? <span className="-mt-0.5 grid size-6 flex-none place-items-center rounded-control text-warn" style={{ background: "color-mix(in srgb, var(--warn) 12%, transparent)" }}><Icon name="alert" size={14} /></span>
    : <span className="-mt-0.5 grid size-6 flex-none place-items-center rounded-control bg-accent-soft text-accent-text"><Icon name={agent?.icon ?? "spark"} size={14} /></span>;
  const label = r.kind === "ok" ? "Done: " : r.kind === "warn" ? "Problem: " : r.kind === "you" ? "" : "Team note: ";

  return (
    <li className="flex items-start gap-3 border-line px-4 py-3 text-[13px] [&+&]:border-t">
      {timeCell}
      <span aria-hidden className="contents">{icon}</span>
      <div className="min-w-0 flex-1">
        {r.kind === "note" && agent && <div className="text-xs font-medium text-accent-text">{agent.name}</div>}
        <div className={`break-words ${r.kind === "warn" ? "font-medium text-warn" : r.kind === "note" ? "font-medium" : ""}`}>
          <span className="sr-only">{label}</span>{r.title}
          <span className="ml-2 text-xs font-normal text-text-muted min-[761px]:hidden">{time}</span>
        </div>
        {r.sub && <p className="mt-0.5 break-words text-text-soft">{r.sub}</p>}
        {d.summary && <p className="mt-0.5 break-words text-text-soft">{d.summary}</p>}
        {!!d.tags?.length && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {d.tags.map((t) => <span key={t} className="rounded-full border border-line px-2 py-px text-xs text-text-muted">{t}</span>)}
          </div>
        )}
        {d.check && <p className="mt-1.5 break-words"><span className="font-medium">What to check:</span> <span className="text-text-soft">{d.check}</span></p>}
        {!!d.steps?.length && (
          <div className="mt-2">
            {d.steps_head && <p className="text-text-soft">{d.steps_head}</p>}
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-text">{d.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
        )}
        {!!d.files?.length && (
          <details className="mt-1.5">
            <summary className="link cursor-pointer">See the {d.files.length} changed {d.files.length === 1 ? "file" : "files"}</summary>
            <ul className="mt-1 text-xs text-text-soft">{d.files.map((f) => <li key={f.what}>{f.what}{f.size ? <span className="text-text-muted"> · {f.size}</span> : null}</li>)}</ul>
          </details>
        )}
        {(d.link || r.times || r.hasRaw) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {d.link && <a href={d.link.url} target="_blank" rel="noreferrer" className="btn btn-secondary"><Icon name="ext" />{d.link.text}</a>}
            {r.times && r.times > 1 && <span className="text-xs text-text-muted">Ran {r.times} times, same result</span>}
            {r.hasRaw && r.kind !== "ok" && r.kind !== "you" && <CopyRaw id={r.id} clientId={clientId} />}
          </div>
        )}
      </div>
    </li>
  );
}
