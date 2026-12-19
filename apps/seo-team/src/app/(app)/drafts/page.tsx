import Link from "next/link";
import { Main } from "@/components/page/Main";
import { EmptyState, IconSquare, PageTitle } from "@/components/ui";
import { draftList } from "@/lib/data";
import { DRAFT_KIND, draftsSentence } from "@/lib/team";
import { DraftView } from "./draft-view";

export const metadata = { title: "Drafts · SEO Team" };

export default async function DraftsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, list] = await Promise.all([searchParams, draftList()]);
  const open = list.find((x) => x.d.id === id) ?? list.find((x) => x.d.status === "ready") ?? list[0];
  const ready = list.filter((x) => x.d.status === "ready").length;
  return (
    <Main crumbs={[{ label: "SEO Team", href: "/" }, { label: "Drafts" }]}>
      <PageTitle lead={open ? draftsSentence(ready) : undefined}>Drafts</PageTitle>
      {!open && (
        <EmptyState icon="drafts" title="No drafts yet"
          action={<Link href="/" className="btn btn-secondary">See suggestions</Link>}>
          When you approve a suggestion, the team writes its draft and it shows up here. Nothing goes live until you publish it.
        </EmptyState>
      )}
      {open && (
        <div className="flex flex-wrap items-start gap-5">
          <section aria-label="Drafts" className="card flex min-w-0 flex-[0_1_340px] flex-col overflow-hidden max-[760px]:flex-[1_1_100%]">
            {list.map(({ d, client }) => {
              const on = d.id === open.d.id;
              return (
                <Link key={d.id} href={`/drafts?id=${d.id}`} scroll={false} aria-current={on ? "true" : undefined}
                  className={`press relative flex w-full items-center gap-3 border-line px-4 py-3 text-left leading-[1.3] [&+&]:border-t ${on ? "bg-hover" : "hover:bg-hover"}`}>
                  {on && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                  <IconSquare name={d.madeBy === "fixer" ? "fixer" : "penny"} tone={on ? "accent" : "muted"} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium break-words">{d.title}</span>
                    <span className="mt-0.5 block text-xs text-text-muted">{DRAFT_KIND[d.kind] ?? d.kind}, {client}{d.status === "ready" ? "" : ` · ${STATUS_WORD[d.status] ?? d.status}`}</span>
                  </span>
                </Link>
              );
            })}
          </section>
          <DraftView key={open.d.id} draft={{ ...open.d, client: open.client, hasRepo: !!open.repo }} />
        </div>
      )}
    </Main>
  );
}

const STATUS_WORD: Record<string, string> = { writing: "Being written", changing: "Being changed", publishing: "Publishing", published: "Published", discarded: "Discarded", failed: "Failed" };
