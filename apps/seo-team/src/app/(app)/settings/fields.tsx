"use client";
import { useActionState, useState, type ReactNode } from "react";
import { useAction } from "@/components/page/Toast";
import { changePassword, saveSetting, type PasswordState } from "@/app/actions/settings";
import { Select, Switch } from "@/components/controls";
import { clockLabel } from "@/lib/dates";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function Section({ title, order = "", children }: { title: string; order?: string; children: ReactNode }) {
  return (
    <section className={`card overflow-hidden ${order}`}>
      <div className="flex min-h-12 items-center border-b border-line px-4"><h2 className="text-sm font-semibold">{title}</h2></div>
      <div className="px-4">{children}</div>
    </section>
  );
}

export function Row({ name, sub, htmlFor, children }: { name: string; sub: string; htmlFor?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-line py-3 [&+&]:border-t">
      <div className="min-w-0 flex-[1_1_150px]">
        {htmlFor ? <label htmlFor={htmlFor} className="text-[13.5px] font-medium">{name}</label> : <div className="text-[13.5px] font-medium">{name}</div>}
        <div className="text-xs text-text-muted">{sub}</div>
      </div>
      {children}
    </div>
  );
}

/** Changes save by themselves. */
export function Fields(p: { reportTime: string; zone: string; toDiscord: boolean; toEmail: boolean; weekday: number; blogs: boolean }) {
  const [, start] = useAction();
  const save = (c: Parameters<typeof saveSetting>[0]) => start(() => saveSetting(c), "That setting did not save. Try again.");
  return (
    <>
      <Section title="Morning report" order="order-1">
        <Row name="Ready at" sub={`${p.zone}, every day`} htmlFor="set-time">
          <Select id="set-time" defaultValue={p.reportTime} onChange={(e) => save({ reportTime: e.target.value })}>
            {TIMES.map((t) => <option key={t} value={t}>{clockLabel(t)}</option>)}
          </Select>
        </Row>
        <Row name="Send to Discord" sub="Not sending yet: comes with the morning report. The link, with problem clients first" htmlFor="set-dis">
          <Switch id="set-dis" defaultChecked={p.toDiscord} onChange={(e) => save({ toDiscord: e.target.checked })} />
        </Row>
        <Row name="Send by email" sub="Not sending yet: comes with the morning report" htmlFor="set-mail">
          <Switch id="set-mail" defaultChecked={p.toEmail} onChange={(e) => save({ toEmail: e.target.checked })} />
        </Row>
      </Section>
      <Section title="Weekly jobs" order="order-3">
        <Row name="Check local rankings" sub="Positions move slowly, so weekly is enough" htmlFor="set-day">
          <Select id="set-day" defaultValue={String(p.weekday)} onChange={(e) => save({ localWeekday: Number(e.target.value) })}>
            {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
          </Select>
        </Row>
        <Row name="Suggest a blog for each client" sub="Atlas picks the topic, Penny writes it" htmlFor="set-blog">
          <Switch id="set-blog" defaultChecked={p.blogs} onChange={(e) => save({ weeklyBlogs: e.target.checked })} />
        </Row>
      </Section>
    </>
  );
}

export function PasswordRow() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, { message: null });
  const field = "field h-8 w-full px-2.5";
  return (
    <div className="border-line py-3 [&+&]:border-t">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_150px]"><div className="text-[13.5px] font-medium">Page password</div><div className="text-xs text-text-muted">Protects this dashboard</div></div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="btn btn-secondary">Change</button>
      </div>
      {open && (
        <form action={action} className="mt-3 grid gap-2.5">
          <label className="grid gap-1 text-xs font-medium text-text-soft">Current password<input name="current" type="password" autoComplete="current-password" required className={field} /></label>
          <label className="grid gap-1 text-xs font-medium text-text-soft">New password<input name="next" type="password" autoComplete="new-password" required minLength={12} className={field} /></label>
          <label className="grid gap-1 text-xs font-medium text-text-soft">New password again<input name="again" type="password" autoComplete="new-password" required className={field} /></label>
          {state.message && <p role="status" className={`text-[13px] ${state.ok ? "text-good" : "text-warn"}`}>{state.message}</p>}
          <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary justify-self-start">Save password</button>
        </form>
      )}
    </div>
  );
}
