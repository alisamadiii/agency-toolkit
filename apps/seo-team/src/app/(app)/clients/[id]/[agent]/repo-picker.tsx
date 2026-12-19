"use client";
import { useState } from "react";
import { useAction } from "@/components/page/Toast";
import { linkRepo, unlinkRepo } from "@/app/actions/changes";
import { lookForSites } from "@/app/actions/clients";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Select } from "@/components/controls";

export function RepoPicker({ clientId, repos }: { clientId: string; repos: { fullName: string; match: boolean }[] }) {
  const [pick, setPick] = useState(repos.find((r) => r.match)?.fullName ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useAction();
  if (!repos.length) return <p className="text-text-muted">The GitHub token cannot see any repos yet. Give it access to the client&apos;s repo, then wait for the next check.</p>;
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <label className="min-w-0 flex-[1_1_280px]">
        <span className="mb-1 block text-xs font-medium text-text-soft">Repo</span>
        <Select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose a repo</option>
          {repos.map((r) => <option key={r.fullName} value={r.fullName}>{r.fullName}{r.match ? " (matches the website)" : ""}</option>)}
        </Select>
      </label>
      <button type="button" disabled={!pick || pending} aria-busy={pending} onClick={() => start(async () => setMessage((await linkRepo(clientId, pick)).message))}
        className="btn btn-secondary">Link</button>
      {message && <p role="status" className="w-full text-warn">{message}</p>}
    </div>
  );
}

export function UnlinkRepo({ clientId }: { clientId: string }) {
  const [pending, start] = useAction();
  return (
    <button type="button" disabled={pending} aria-busy={pending} onClick={() => start(() => unlinkRepo(clientId))} className="btn btn-quiet">Unlink</button>
  );
}

/** Asks the worker to read the repo list again, then refreshes until it has. */
export function LookAgain() {
  const [pending, start] = useAction();
  const [asked, setAsked] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-3">
      <button type="button" disabled={pending} aria-busy={pending} onClick={() => start(async () => { await lookForSites(); setAsked(true); })}
        className="btn btn-secondary">Look again</button>
      {asked && <span role="status" className="text-text-muted">Looking. This updates by itself.<AutoRefresh /></span>}
    </div>
  );
}
