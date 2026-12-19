import { and, eq, sql } from "drizzle-orm";
import { Suggestions } from "@/components/page/Main";
import { Summary } from "@/components/ui";
import { db } from "@/db";
import { drafts } from "@/db/schema";
import { blogIdea, suggestionRows, type ClientWithStatus } from "@/lib/data";
import { pennySentence } from "@/lib/team";
import { BlogIdea } from "./blog-idea";

export async function Penny({ c }: { c: ClientWithStatus }) {
  const [idea, rows, [ready]] = await Promise.all([
    blogIdea(c.id), suggestionRows({ clientId: c.id, writtenBy: "penny" }),
    db.select({ n: sql<number>`count(*)::int` }).from(drafts).where(and(eq(drafts.clientId, c.id), eq(drafts.madeBy, "penny"), eq(drafts.status, "ready"))),
  ]);
  return (
    <>
      <Summary icon="penny" who="Penny" what="Writing">{pennySentence(ready?.n ?? 0, !!idea && idea.status === "open")}</Summary>
      {idea && <BlogIdea idea={{ id: idea.id, title: idea.title, why: idea.why, phrase: idea.phrase, monthly: idea.monthlySearches, points: idea.points, writing: idea.status === "writing" }} />}
      <Suggestions rows={rows} />
    </>
  );
}
