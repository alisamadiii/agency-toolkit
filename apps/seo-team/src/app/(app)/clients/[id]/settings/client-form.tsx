"use client";
import { useActionState, useState } from "react";
import { useAction } from "@/components/page/Toast";
import { removeClient, updateClient, type UpdateState } from "@/app/actions/clients";
import { Select } from "@/components/controls";
import { PropertySelect, propertyWarning } from "@/components/shell/PropertySelect";
import { propertyOptions, type GoogleSite, type PropertyGroups } from "@/lib/sites";

type Client = { id: string; name: string; website: string; gsc: string; ga: string; repo: string; address: string; gbp: string };

const field = "field h-8 w-full px-2.5";

function Row({ label, sub, htmlFor, children }: { label: string; sub: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-x-6 gap-y-2 border-line px-4 py-3 max-[760px]:grid-cols-1 [&+&]:border-t">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-[13.5px] font-medium">{label}</label>
        <div className="text-xs text-text-muted">{sub}</div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** One form, one Save. The selects show what is stored now; nothing is picked for the owner. */
export function ClientForm({ client, sites, repos, initialGroups }: { client: Client; sites: GoogleSite[]; repos: { fullName: string; match: boolean }[]; initialGroups: { gsc: PropertyGroups; ga: PropertyGroups; gbp: PropertyGroups } }) {
  const [v, setV] = useState(client);
  const [state, action, pending] = useActionState<UpdateState, FormData>(updateClient, { error: null, saved: null });
  const [removing, remove] = useAction();
  const [confirm, setConfirm] = useState(false);
  const set = (patch: Partial<Client>) => setV({ ...v, ...patch });
  const groups = v.website === client.website ? initialGroups : { gsc: propertyOptions("gsc", v.website, sites), ga: propertyOptions("ga", v.website, sites), gbp: propertyOptions("gbp", v.website, sites) };
  const warn = [propertyWarning("gsc", v.gsc, groups.gsc), propertyWarning("ga", v.ga, groups.ga), propertyWarning("gbp", v.gbp, groups.gbp)].filter(Boolean);

  return (
    <>
      <form action={action}>
        <input type="hidden" name="clientId" value={client.id} />
        <section className="card">
          <Row label="Name" sub="How the client shows across the app" htmlFor="c-name">
            <input id="c-name" name="name" value={v.name} onChange={(e) => set({ name: e.target.value })} className={field} required maxLength={120} />
          </Row>
          <Row label="Website" sub="The address the team checks every morning" htmlFor="c-web">
            <input id="c-web" name="website" value={v.website} onChange={(e) => set({ website: e.target.value })} className={field} required placeholder="example.com" />
          </Row>
          <Row label="Google Search Console" sub="Clicks, times seen and positions" htmlFor="c-gsc">
            <PropertySelect id="c-gsc" name="gsc" value={v.gsc} groups={groups.gsc} onChange={(x) => set({ gsc: x })} />
          </Row>
          <Row label="Google Analytics" sub="Visitors, calls and forms" htmlFor="c-ga">
            <PropertySelect id="c-ga" name="ga" value={v.ga} groups={groups.ga} onChange={(x) => set({ ga: x })} />
          </Row>
          <Row label="Google Business Profile" sub={groups.gbp.matches.length + groups.gbp.others.length ? "Local SEO reads it every morning. Read only: the app never changes it" : "Connect it in Settings first: pnpm google:connect --business"} htmlFor="c-gbp">
            <PropertySelect id="c-gbp" name="gbp" value={v.gbp} groups={groups.gbp} onChange={(x) => set({ gbp: x })} />
          </Row>
          <Row label="Website code" sub="The GitHub repo whose changes show on the charts" htmlFor="c-repo">
            <Select id="c-repo" name="repo" value={v.repo} onChange={(e) => set({ repo: e.target.value })}>
              <option value="">Not linked</option>
              {repos.map((r) => <option key={r.fullName} value={r.fullName}>{r.fullName}{r.match ? " (matches the website)" : ""}</option>)}
            </Select>
          </Row>
          <Row label="Shop address" sub="Atlas uses it for Google Maps rankings" htmlFor="c-addr">
            <input id="c-addr" name="address" value={v.address} onChange={(e) => set({ address: e.target.value })} className={field} placeholder="1200 Main Street, Jacksonville, FL" autoComplete="street-address" />
          </Row>
        </section>
        {warn.map((w) => <p key={w} className="mx-1 mt-2.5 text-[13px] text-warn">{w}</p>)}
        <p className="mx-1 mt-2.5 text-xs text-text-muted">A new Search Console or Analytics property replaces the old numbers with the new property&apos;s, history included. A new repo replaces the change history.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">{pending ? "Saving…" : "Save"}</button>
          {state.error && <span role="alert" className="text-[13px] text-warn">! {state.error}</span>}
          {state.saved && <span role="status" className="text-[13px] text-good">{state.saved}</span>}
        </div>
      </form>

      <section className="card mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-[1_1_280px]">
            <div className="text-[13.5px] font-medium">Remove client</div>
            <div className="text-xs text-text-muted">Hides it from every page and stops the morning checks. Its data stays; adding the website again brings it back.</div>
          </div>
          {confirm ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirm(false)} className="btn btn-quiet">Keep it</button>
              <button type="button" disabled={removing} aria-busy={removing} onClick={() => remove(() => removeClient(client.id), "The client was not removed. Try again.")} className="btn btn-secondary text-bad">Yes, remove {client.name}</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="btn btn-secondary">Remove…</button>
          )}
        </div>
      </section>
    </>
  );
}
