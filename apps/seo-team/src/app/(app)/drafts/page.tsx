import Link from "next/link";
import { Emoji } from "@/components/controls";
import { Hero, Main } from "@/components/page/Main";
import { draftList, getSettings } from "@/lib/data";
import { longToday } from "@/lib/dates";
import { DRAFT_KIND, draftsSentence } from "@/lib/team";
import { DraftView } from "./draft-view";

export const metadata = { title: "Drafts · SEO Team" };

export default async function DraftsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, list, s] = await Promise.all([searchParams, draftList(), getSettings()]);
  const open = list.find((x) => x.d.id === id) ?? list.find((x) => x.d.status === "ready") ?? list[0];
  const ready = list.filter((x) => x.d.status === "ready").length;
  return (
    <Main title={longToday(new Date(), s.timeZone)}>
      <Hero icon={<Emoji name="drafts" size={84} />} title="Drafts" lead={draftsSentence(ready)} />
      {open && (
        <div className="flex flex-wrap items-start gap-6">
          <section aria-label="Drafts" className="flex min-w-0 flex-[1_1_min(320px,100%)] flex-col gap-1.5">
            {list.map(({ d, client }) => {
              const on = d.id === open.d.id;
              return (
                <Link key={d.id} href={`/drafts?id=${d.id}`} scroll={false} aria-current={on ? "true" : undefined}
                  className={`press flex min-h-[84px] w-full items-center gap-3.5 rounded-[20px] px-4 py-3 text-left leading-[1.3] ${on ? "bg-selected" : "bg-card"}`}>
                  <Emoji name={d.madeBy as "penny" | "fixer"} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{d.title}</span>
                    <span className="mt-0.5 block text-[0.9375rem] text-text-muted">{DRAFT_KIND[d.kind] ?? d.kind}, {client}{d.status === "ready" ? "" : ` · ${STATUS_WORD[d.status] ?? d.status}`}</span>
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
