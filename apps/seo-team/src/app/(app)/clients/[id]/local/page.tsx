import Link from "next/link";
import { notFound } from "next/navigation";
import { Emoji } from "@/components/controls";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Hero, Main } from "@/components/page/Main";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { getClients } from "@/lib/data";
import { localFor } from "@/lib/local-data";
import { and, eq, sql } from "drizzle-orm";
import { LocalBoard } from "./board";

export const metadata = { title: "Local SEO · SEO Team" };

export default async function LocalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const [l, [reading]] = await Promise.all([
    localFor(c),
    db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.kind, "profile"), sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${id}`)).limit(1),
  ]);
  const lead = `${l.done === l.total ? "Every step is done." : `${l.done} of ${l.total} steps are done.`} Atlas shows where ${c.name} ranks. This is how to move up.`;
  return (
    <Main title="Saved here">
      <Hero icon={<Emoji name="local" size={84} />} title="Local SEO" lead={lead}
        aside={<Link href={`/clients/${c.id}/atlas`} className="press flex min-h-11 items-center gap-2 rounded-[22px] bg-selected pr-5 pl-3 font-medium"><Emoji name="atlas" size={28} />See local rankings</Link>} />
      {reading && <p role="status" className="-mt-3 text-text-soft">Reading the Google profile. This page updates by itself.<AutoRefresh /></p>}
      {!reading && l.profileError && <p className="-mt-3 text-amber">! The Google profile could not be read: {l.profileError}</p>}
      <LocalBoard clientId={c.id} clientName={c.name} data={l} />
      <p className="-mt-2.5 mx-1 text-sm text-text-muted">This checklist is saved here. When Client Hub is linked, a tick here shows there too.</p>
    </Main>
  );
}
