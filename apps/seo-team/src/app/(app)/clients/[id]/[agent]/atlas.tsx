import Link from "next/link";
import { Emoji } from "@/components/controls";
import { Hero, Main, SectionTitle, Suggestions } from "@/components/page/Main";
import { RankGrid } from "@/components/RankGrid";
import { atlasFor, blogIdea, getSettings, suggestionRows, type ClientWithStatus } from "@/lib/data";
import { atlasSentence, spotMove } from "@/lib/team";
import { num } from "@/lib/words";
import { AddressForm } from "./address-form";
import { BlogIdea } from "./blog-idea";

const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const checkedLabel = (day: string) => `Checked ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(day + "T00:00:00Z"))}`;

export async function Atlas({ c, pick }: { c: ClientWithStatus; pick?: string }) {
  const [a, idea, rows, s] = await Promise.all([atlasFor(c.id, pick), blogIdea(c.id), suggestionRows({ clientId: c.id, foundBy: "atlas" }), getSettings()]);
  const icon = <Emoji name="atlas" size={84} />;

  if (!c.placeId) {
    return (
      <Main title={c.name}>
        <Hero icon={icon} title="Atlas" lead={c.address
          ? `Atlas looks up ${c.address} at the next weekly check, then asks you to confirm it is the right shop.`
          : `Atlas needs the shop address for ${c.name} to check where it shows on Google Maps nearby.`} />
        <AddressForm clientId={c.id} current={c.address} />
      </Main>
    );
  }
  if (!a?.checkedOn || !a.map || !a.chosen) {
    return (
      <Main title={c.name}>
        <Hero icon={icon} title="Atlas" lead={`Atlas checks Google Maps every ${WEEKDAY[s.localWeekday]}. The first check has not run yet.`} />
      </Main>
    );
  }

  const chosen = a.chosen;
  const ranks = a.map.map((p) => p.rank);
  return (
    <Main title={checkedLabel(a.checkedOn)}>
      <Hero icon={icon} title="Atlas" lead={atlasSentence(c.name, chosen.phrase, ranks)} />
      <div className="flex flex-wrap items-start gap-6">
        <section className="min-w-0 flex-[1_1_min(420px,100%)] rounded-card bg-card p-5">
          <h2 className="text-xl leading-tight font-bold tracking-[-0.015em] break-words">&quot;{chosen.phrase}&quot;</h2>
          <p className="mt-1 mb-3 text-text-muted">Google Maps position at 25 spots around the shop</p>
          <RankGrid client={c.name} points={a.map} />
        </section>
        <div className="flex min-w-0 flex-[1_1_min(400px,100%)] flex-col gap-6">
          <section className="rounded-card bg-card px-5 pt-5 pb-2">
            <h2 className="text-xl leading-tight font-bold tracking-[-0.015em]">What people search nearby</h2>
            <p className="mt-1 mb-1.5 text-text-muted">Pick one to see it on the map</p>
            <table className="w-full border-separate border-spacing-0 text-[0.9375rem] [&_tbody_tr:last-child>*]:border-b-0">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-line [&>th]:py-2.5 [&>th]:font-normal [&>th]:text-text-muted">
                  <th scope="col" className="w-[48%] text-left">Search</th>
                  <th scope="col" className="w-[22%] text-right">A month</th>
                  <th scope="col" className="w-[30%] text-right">Avg. spot</th>
                </tr>
              </thead>
              <tbody>
                {a.words.map((w) => {
                  const m = w.avg === null ? null : spotMove(w.avg, w.before);
                  const on = w.id === chosen.id;
                  return (
                    <tr key={w.id} className="[&>*]:border-b [&>*]:border-line [&>*]:py-1">
                      <th scope="row" className="pr-2 text-left font-medium">
                        <Link href={`?q=${w.id}`} scroll={false} aria-current={on ? "true" : undefined}
                          className={`press inline-flex min-h-11 items-center rounded-row px-2.5 py-1.5 text-left leading-[1.3] break-words ${on ? "bg-selected-strong" : ""}`}>{w.phrase}</Link>
                      </th>
                      <td className="text-right tabular-nums">{w.monthlySearches === null ? "–" : num(w.monthlySearches)}</td>
                      <td className="text-right tabular-nums">
                        <span className="block font-semibold">{w.avg === null ? "–" : w.avg > 20 ? "20+" : w.avg.toFixed(1)}</span>
                        {m && <span className={`block text-[0.8125rem] ${m.className}`}>{m.text}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <section className="rounded-card bg-card px-5 pt-5 pb-2">
            <h2 className="mb-1.5 text-xl leading-tight font-bold tracking-[-0.015em]">Who ranks best for this search</h2>
            <table className="w-full border-separate border-spacing-0 text-[0.9375rem] [&_tbody_tr:last-child>*]:border-b-0">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-line [&>th]:py-2.5 [&>th]:font-normal [&>th]:text-text-muted">
                  <th scope="col" className="w-[48%] text-left">Business</th>
                  <th scope="col" className="w-[22%] text-right">Reviews</th>
                  <th scope="col" className="w-[30%] text-right">Avg. spot</th>
                </tr>
              </thead>
              <tbody>
                {a.rivals.map((r) => {
                  const me = r.placeId === c.placeId;
                  const tone = me ? "font-bold text-blue-text" : "";
                  return (
                    <tr key={r.placeId} className="[&>*]:border-b [&>*]:border-line [&>*]:py-3">
                      <th scope="row" className="pr-2 text-left font-medium break-words"><span className={tone}>{r.name}{me && <span className="sr-only"> (this client)</span>}</span></th>
                      <td className="text-right tabular-nums">{r.reviews === null ? "–" : num(r.reviews)}</td>
                      <td className="text-right tabular-nums"><span className={tone}>{r.averageRank > 20 ? "20+" : r.averageRank.toFixed(1)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>
      </div>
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
