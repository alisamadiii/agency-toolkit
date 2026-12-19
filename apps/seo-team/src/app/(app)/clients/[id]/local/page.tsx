import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Note } from "@/components/page/Main";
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
  return (
    <>
      {reading && <p role="status" className="px-1 text-[13px] text-text-soft">Reading the Google profile. This page updates by itself.<AutoRefresh /></p>}
      {!reading && l.profileError && <p className="px-1 text-[13px] text-warn">! The Google profile could not be read: {l.profileError}</p>}
      <LocalBoard clientId={c.id} clientName={c.name} data={l} />
      <Note>This checklist is saved here. When Client Hub is linked, a tick here shows there too.</Note>
    </>
  );
}
