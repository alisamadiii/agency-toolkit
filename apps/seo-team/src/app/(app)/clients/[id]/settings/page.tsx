import { and, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Summary } from "@/components/ui";
import { db } from "@/db";
import { githubRepos, googleSites, jobs } from "@/db/schema";
import { getClients } from "@/lib/data";
import { propertyOptions, rankRepos, type GoogleSite } from "@/lib/sites";
import { busyJobs, lastFailure, questionsFor } from "@/lib/visibility-data";
import { AiQuestions } from "./ai-questions";
import { ClientForm } from "./client-form";

/** Each approved question costs two checks a week; 20 keeps it to about 40. Same limit as the worker. */
const MAX_QUESTIONS = 20;

export const metadata = { title: "Client settings · SEO Team" };

export default async function ClientSettings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const [sites, repos, [busy], questions, jobsNow, qFailed] = await Promise.all([
    db.select().from(googleSites),
    db.select().from(githubRepos),
    db.select({ id: jobs.id }).from(jobs).where(and(sql`${jobs.kind} in ('first_report','sync_changes','profile')`, sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${id}`)).limit(1),
    questionsFor(id),
    busyJobs(id),
    lastFailure(id, "ai_questions"),
  ]);
  const all = sites as GoogleSite[];
  return (
    <>
      <Summary icon="settings" who="Settings" what={c.name}>{`Everything the team reads for ${c.name}. Change a property and the team reads the new numbers right away.`}</Summary>
      {busy && <p role="status" className="-mt-2 px-1 text-[13px] text-text-soft">The team is reading the new numbers. This page updates by itself.<AutoRefresh /></p>}
      <ClientForm
        client={{ id: c.id, name: c.name, website: c.website, gsc: c.gscProperty ?? "", ga: c.gaProperty ?? "", repo: c.repo ?? "", address: c.address ?? "", gbp: c.gbpLocation ?? "" }}
        sites={all.map(({ kind, id, name, url, account, detail }) => ({ kind, id, name, url, account, detail }))}
        repos={rankRepos(repos, c.website)}
        initialGroups={{ gsc: propertyOptions("gsc", c.website, all), ga: propertyOptions("ga", c.website, all), gbp: propertyOptions("gbp", c.website, all) }}
      />
      {jobsNow.has("ai_questions") && <AutoRefresh every={3000} />}
      <AiQuestions clientId={c.id} questions={questions.map(({ id, question, approved }) => ({ id, question, approved }))} busy={jobsNow.has("ai_questions")} stuck={jobsNow.stuck.has("ai_questions")} failed={qFailed} max={MAX_QUESTIONS} />
    </>
  );
}
