import { and, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Emoji } from "@/components/controls";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Hero, Main } from "@/components/page/Main";
import { db } from "@/db";
import { githubRepos, googleSites, jobs } from "@/db/schema";
import { getClients } from "@/lib/data";
import { propertyOptions, rankRepos, type GoogleSite } from "@/lib/sites";
import { ClientForm } from "./client-form";

export const metadata = { title: "Client settings · SEO Team" };

export default async function ClientSettings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const [sites, repos, [busy]] = await Promise.all([
    db.select().from(googleSites),
    db.select().from(githubRepos),
    db.select({ id: jobs.id }).from(jobs).where(and(sql`${jobs.kind} in ('first_report','sync_changes','profile')`, sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${id}`)).limit(1),
  ]);
  const all = sites as GoogleSite[];
  return (
    <Main title={c.name}>
      <Hero icon={<Emoji name="settings" size={84} />} title="Settings" lead={`Everything the team reads for ${c.name}. Change a property and the team reads the new numbers right away.`}
        aside={<Link href={`/clients/${c.id}/log`} className="press flex min-h-11 items-center rounded-[22px] bg-selected px-5 font-medium">See the log</Link>} />
      {busy && <p role="status" className="-mt-3 text-text-soft">The team is reading the new numbers. This page updates by itself.<AutoRefresh /></p>}
      <ClientForm
        client={{ id: c.id, name: c.name, website: c.website, gsc: c.gscProperty ?? "", ga: c.gaProperty ?? "", repo: c.repo ?? "", address: c.address ?? "", gbp: c.gbpLocation ?? "" }}
        sites={all.map(({ kind, id, name, url, account, detail }) => ({ kind, id, name, url, account, detail }))}
        repos={rankRepos(repos, c.website)}
        initialGroups={{ gsc: propertyOptions("gsc", c.website, all), ga: propertyOptions("ga", c.website, all), gbp: propertyOptions("gbp", c.website, all) }}
      />
    </Main>
  );
}
