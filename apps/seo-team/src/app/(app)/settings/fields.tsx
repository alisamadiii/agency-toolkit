"use client";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { changePassword, saveSetting, type PasswordState } from "@/app/actions/settings";
import { Select, Switch } from "@/components/controls";
import { clockLabel } from "@/lib/dates";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function Section({ title, order = "", children }: { title: string; order?: string; children: ReactNode }) {
  return (
    <section className={order}>
      <h2 className="mb-2.5 text-xl font-bold tracking-[-0.015em]">{title}</h2>
      <div className="rounded-card bg-card px-5 py-1">{children}</div>
    </section>
  );
}

export function Row({ name, sub, htmlFor, children }: { name: string; sub: string; htmlFor?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-line py-3.5 [&+&]:border-t">
      <div className="min-w-0 flex-[1_1_150px]">
        {htmlFor ? <label htmlFor={htmlFor} className="font-semibold">{name}</label> : <div className="font-semibold">{name}</div>}
        <div className="text-[0.9375rem] text-text-muted">{sub}</div>
      </div>
      {children}
    </div>
  );
}

/** Changes save by themselves. */
export function Fields(p: { reportTime: string; zone: string; toDiscord: boolean; toEmail: boolean; weekday: number; blogs: boolean }) {
  const [, start] = useTransition();
  const save = (c: Parameters<typeof saveSetting>[0]) => start(() => saveSetting(c));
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
  const field = "min-h-[46px] w-full rounded-field border border-field-line bg-well px-3.5";
  return (
    <div className="border-line py-3.5 [&+&]:border-t">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_150px]"><div className="font-semibold">Page password</div><div className="text-[0.9375rem] text-text-muted">Protects this dashboard</div></div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="press min-h-[46px] rounded-[23px] bg-button-quiet px-5 font-medium text-white">Change</button>
      </div>
      {open && (
        <form action={action} className="mt-3 grid gap-2.5">
          <label className="grid gap-1.5 text-[0.9375rem] text-text-soft">Current password<input name="current" type="password" autoComplete="current-password" required className={field} /></label>
          <label className="grid gap-1.5 text-[0.9375rem] text-text-soft">New password<input name="next" type="password" autoComplete="new-password" required minLength={12} className={field} /></label>
          <label className="grid gap-1.5 text-[0.9375rem] text-text-soft">New password again<input name="again" type="password" autoComplete="new-password" required className={field} /></label>
          {state.message && <p role="status" className={state.ok ? "text-green" : "text-amber"}>{state.message}</p>}
          <button type="submit" disabled={pending} className="press min-h-[46px] justify-self-start rounded-[23px] bg-blue-button px-5 font-semibold text-white">Save password</button>
        </form>
      )}
    </div>
  );
}
