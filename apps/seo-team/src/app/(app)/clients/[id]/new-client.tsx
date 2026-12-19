import { and, eq } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { ClientLogo } from "@/components/controls";
import { Card, IconSquare, Summary } from "@/components/ui";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { db } from "@/db";
import { googleSites, jobs } from "@/db/schema";
import { getSettings, type ClientWithStatus } from "@/lib/data";
import { clockLabel } from "@/lib/dates";
import { propertyLabel } from "@/lib/sites";
import { sql } from "drizzle-orm";

/** Shown until the first report: logo, Search Console, Analytics and local rankings, each with its state. */
export async function NewClient({ client: c }: { client: ClientWithStatus }) {
  const s = await getSettings();
  const [ga] = c.gaProperty ? await db.select({ name: googleSites.name }).from(googleSites).where(and(eq(googleSites.kind, "ga"), eq(googleSites.id, c.gaProperty))) : [];
  const [first] = await db.select({ status: jobs.status, error: jobs.error }).from(jobs)
    .where(and(eq(jobs.kind, "first_report"), sql`${jobs.payload}->>'clientId' = ${c.id}`)).orderBy(sql`${jobs.id} desc`).limit(1);
  const read = first?.status === "done" || first?.status === "failed";
  const busy = !first || first.status === "waiting" || first.status === "running";
  const failed = first?.status === "failed" ? first.error ?? "Google did not answer" : null;
  const reading = { state: "Reading…", tone: "text-text-muted" };

  const rows: { icon: ReactNode; name: string; sub: string; state: string; tone: string }[] = [
    {
      icon: c.logoPath ? <ClientLogo src={c.logoPath} size={28} /> : <IconSquare name="user" tone="muted" />,
      name: "Logo",
      sub: "Same icon you see in Search Console",
      ...(c.logoPath ? { state: "✓ Added", tone: "text-good" } : read ? { state: "None found. The name is shown", tone: "text-text-muted" } : { state: "Looking for it", tone: "text-text-muted" }),
    },
    {
      icon: <IconSquare name="scout" tone="muted" />, name: "Google Search Console",
      sub: c.gscProperty ? propertyLabel(c.gscProperty) : "Not chosen",
      ...(!c.gscProperty ? { state: "! Not connected", tone: "text-warn" } : busy ? reading : failed ? { state: "! Could not read", tone: "text-warn" } : { state: "✓ Connected", tone: "text-good" }),
    },
    {
      icon: <IconSquare name="pulse" tone="muted" />, name: "Google Analytics",
      sub: c.gaProperty ? ga?.name ?? c.gaProperty : "Not chosen",
      ...(!c.gaProperty ? { state: "! Not connected", tone: "text-warn" } : busy ? reading : failed ? { state: "! Could not read", tone: "text-warn" } : { state: "✓ Connected", tone: "text-good" }),
    },
    { icon: <IconSquare name="atlas" tone="muted" />, name: "Local rankings", sub: "Atlas needs the shop address", state: "Next step", tone: "text-text-muted" },
  ];

  return (
    <>
      <Summary icon="sunny" who="Sunny" what="Getting ready">
        {failed
          ? `Google did not answer: ${failed.slice(0, 160)}. The team tries again at the morning check, at ${clockLabel(s.reportTime)}.`
          : "The team is reading the last 3 months now. This page updates by itself when the numbers are in."}
      </Summary>
      {busy && <AutoRefresh />}
      <Card title="Getting ready" className="max-w-[680px]">
        {rows.map((r, i) => (
          <div key={r.name} className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-line" : ""}`}>
            <span className="grid size-7 flex-none place-items-center">{r.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-medium">{r.name}</span>
              <span className="block text-xs [overflow-wrap:anywhere] text-text-muted">{r.sub}</span>
            </span>
            <span className={`text-right text-[13px] ${r.tone}`}>{r.state}</span>
          </div>
        ))}
      </Card>
      <p className="-mt-2 px-1 text-xs text-text-muted">Wrong property or name? <Link href={`/clients/${c.id}/settings`} className="link text-xs">Change it in Settings</Link>.</p>
    </>
  );
}
