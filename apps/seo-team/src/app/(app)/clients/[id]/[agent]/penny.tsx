import { and, eq, sql } from "drizzle-orm";
import { Emoji } from "@/components/controls";
import { Hero, Main, SectionTitle, Suggestions } from "@/components/page/Main";
import { db } from "@/db";
import { drafts } from "@/db/schema";
import { blogIdea, getSettings, suggestionRows, type ClientWithStatus } from "@/lib/data";
import { longToday } from "@/lib/dates";
import { pennySentence } from "@/lib/team";
import { BlogIdea } from "./blog-idea";

export async function Penny({ c }: { c: ClientWithStatus }) {
  const [idea, rows, s, [ready]] = await Promise.all([
    blogIdea(c.id), suggestionRows({ clientId: c.id, writtenBy: "penny" }), getSettings(),
    db.select({ n: sql<number>`count(*)::int` }).from(drafts).where(and(eq(drafts.clientId, c.id), eq(drafts.madeBy, "penny"), eq(drafts.status, "ready"))),
  ]);
  return (
    <Main title={longToday(new Date(), s.timeZone)}>
      <Hero icon={<Emoji name="penny" size={84} />} title="Penny" lead={pennySentence(ready?.n ?? 0, !!idea && idea.status === "open")} />
      {idea && (
        <section>
          <SectionTitle>Blog idea for this week</SectionTitle>
          <BlogIdea idea={{ id: idea.id, title: idea.title, why: idea.why, phrase: idea.phrase, monthly: idea.monthlySearches, points: idea.points, writing: idea.status === "writing" }} />
        </section>
      )}
      <div className="flex flex-wrap items-start gap-x-6 gap-y-7"><Suggestions rows={rows} /></div>
    </Main>
  );
}
