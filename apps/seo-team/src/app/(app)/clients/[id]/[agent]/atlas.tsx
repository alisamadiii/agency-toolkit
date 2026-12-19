import Link from "next/link";
import { Suggestions } from "@/components/page/Main";
import { Card, Summary, table } from "@/components/ui";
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

  if (!c.placeId) {
    return (
      <>
        <Summary icon="atlas" who="Atlas" what="Local rankings">{c.address
          ? `Atlas looks up ${c.address} at the next weekly check, then asks you to confirm it is the right shop.`
          : `Atlas needs the shop address for ${c.name} to check where it shows on Google Maps nearby.`}</Summary>
        <AddressForm clientId={c.id} current={c.address} />
      </>
    );
  }
  if (!a?.checkedOn || !a.map || !a.chosen) {
    return (
      <Summary icon="atlas" who="Atlas" what="Local rankings">{`Atlas checks Google Maps every ${WEEKDAY[s.localWeekday]}. The first check has not run yet.`}</Summary>
    );
  }

  const chosen = a.chosen;
  const ranks = a.map.map((p) => p.rank);
  return (
    <>
      <Summary icon="atlas" who="Atlas" what={`Local rankings · ${checkedLabel(a.checkedOn)}`}>{atlasSentence(c.name, chosen.phrase, ranks)}</Summary>
      <div className="flex flex-wrap items-start gap-5">
        <section className="card min-w-0 flex-[1_1_min(420px,100%)] p-4">
          <h2 className="text-sm font-semibold break-words">&quot;{chosen.phrase}&quot;</h2>
          <p className="mt-0.5 mb-3 text-xs text-text-muted">Google Maps position at 25 spots around the shop</p>
          <RankGrid client={c.name} points={a.map} />
        </section>
        <div className="flex min-w-0 flex-[1_1_min(400px,100%)] flex-col gap-5">
          <Card title="What people search nearby" note="Pick one to see it on the map">
            <table className={table.wrap}>
              <thead>
                <tr className={table.headRow}>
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
                    <tr key={w.id} className={`${table.row} ${on ? "bg-accent-soft hover:bg-accent-soft" : ""}`}>
                      <th scope="row" className="text-left font-normal">
                        <Link href={`?q=${w.id}`} scroll={false} aria-current={on ? "true" : undefined}
                          className={`text-left break-words hover:underline ${on ? "font-medium text-accent-text" : ""}`}>{w.phrase}</Link>
                      </th>
                      <td className="text-right tabular-nums">{w.monthlySearches === null ? "–" : num(w.monthlySearches)}</td>
                      <td className="text-right tabular-nums">
                        <span className="block">{w.avg === null ? "–" : w.avg > 20 ? "20+" : w.avg.toFixed(1)}</span>
                        {m && <span className={`block text-xs ${m.className}`}>{m.text}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <Card title="Who ranks best for this search">
            <table className={table.wrap}>
              <thead>
                <tr className={table.headRow}>
                  <th scope="col" className="w-[48%] text-left">Business</th>
                  <th scope="col" className="w-[22%] text-right">Reviews</th>
                  <th scope="col" className="w-[30%] text-right">Avg. spot</th>
                </tr>
              </thead>
              <tbody>
                {a.rivals.map((r) => {
                  const me = r.placeId === c.placeId;
                  const tone = me ? "font-bold text-accent-text" : "";
                  return (
                    <tr key={r.placeId} className={table.row}>
                      <th scope="row" className="text-left font-normal break-words"><span className={tone}>{r.name}{me && <span className="sr-only"> (this client)</span>}</span></th>
                      <td className="text-right tabular-nums">{r.reviews === null ? "–" : num(r.reviews)}</td>
                      <td className="text-right tabular-nums"><span className={tone}>{r.averageRank > 20 ? "20+" : r.averageRank.toFixed(1)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          {idea && <BlogIdea idea={{ id: idea.id, title: idea.title, why: idea.why, phrase: idea.phrase, monthly: idea.monthlySearches, points: idea.points, writing: idea.status === "writing" }} />}
        </div>
      </div>
      <Suggestions rows={rows} />
    </>
  );
}
