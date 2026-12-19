import { AutoRefresh } from "@/components/page/AutoRefresh";
import { CardHeader } from "@/components/ui";
import type { Marker } from "@/components/page/ChangeMarkers";
import { changesFor, changesJobBusy, connectionStates, latestCheck, repoChoices, type ClientWithStatus } from "@/lib/data";
import { aiBrief } from "@/lib/ai-brief";
import { propertyMismatch } from "@/lib/sites";
import { AiBriefButton } from "./ai-brief-button";
import { changeImpact, impactLine, markerSlots, verdict, type ChangeDay } from "@/lib/changes";
import { shortDay } from "@/lib/dates";
import { periods, type RangeId } from "@/lib/periods";
import { LookAgain, RepoPicker, UnlinkRepo } from "./repo-picker";

type Changes = Awaited<ReturnType<typeof changesFor>>;

/** Chart markers for the chosen range: each change day on its point, or its week in "3 months". */
export function chartMarkers(changes: Changes, range: RangeId, lastDay: string): Marker[] {
  const start = periods(range, lastDay).now.start;
  return markerSlots(range, start, changes.days).map((s) => ({
    index: s.index,
    label: s.days.map((d) => d.n).join(", "),
    when: s.days.length === 1 ? shortDay(s.days[0].day) : `${shortDay(s.days[0].day)} to ${shortDay(s.days.at(-1)!.day)}`,
    titles: s.days.flatMap((d) => d.commits.map((c) => c.title)),
  }));
}

async function Header({ c, changes, range, lastDay, visitors }: { c: ClientWithStatus; changes: Changes; range: RangeId; lastDay: string | null; visitors: Map<string, number> | null }) {
  const check = await latestCheck(c.id);
  const clicks = new Map(c.days.map((d) => [d.day, d.clicks]));
  const firstDay = c.days[0]?.day ?? null;
  const all = changes.days.map((d) => d.day);
  const shown = lastDay ? changes.days.filter((d) => d.day >= periods(range, lastDay).now.start).reverse() : [];
  const text = aiBrief({
    client: c.name, site: c.homeUrl ?? `https://${c.website}/`, repo: c.repo, googleDataTo: lastDay,
    wrongAddress: propertyMismatch(c.gscProperty, c.homeUrl),
    fixer: check ? { hidden: check.hiddenPages, broken: check.brokenLinks, copies: check.copies, pageIssues: check.pageIssues, checkedAt: check.checkedAt } : null,
    days: shown.map((d) => ({
      day: d, summary: changes.reviews.get(d.day)?.summary || null, watch: changes.reviews.get(d.day)?.watch ?? null,
      clicks: lastDay && firstDay ? changeImpact(clicks, d.day, firstDay, lastDay, all) : null,
      visitors: visitors && lastDay && firstDay ? changeImpact(visitors, d.day, firstDay, lastDay, all) : null,
    })),
  });
  return (
    <CardHeader title="Website changes" action={<AiBriefButton text={text} file={`${c.website.replace(/[^a-z0-9.-]/gi, "")}-seo-brief.md`} />} />
  );
}

/** "Website changes" on Sunny: link a repo, then every change day with Claude's words and a verdict worked out from the numbers. */
export async function ChangesCard({ c, changes, range, lastDay, visitors }: {
  c: ClientWithStatus; changes: Changes; range: RangeId; lastDay: string | null; visitors: Map<string, number> | null;
}) {
  const conn = (await connectionStates()).github;
  if (!c.repo) {
    const repos = conn?.ok ? await repoChoices(c.website) : [];
    return (
      <section className="card overflow-hidden">
        <Header c={c} changes={changes} range={range} lastDay={lastDay} visitors={visitors} />
        <div className="p-4 text-[13px]">
          {!conn?.ok ? (
            <>
              <p className="text-text-soft">{(conn?.detail ?? "Set GITHUB_TOKEN on the worker (read only: Contents and Metadata)").replace(/\.?$/, ".")} Then each change to the website shows on the chart, with what it did to the numbers.</p>
              {conn && <LookAgain />}
            </>
          ) : (
            <>
              <p className="mb-3 text-text-soft">Link the website&apos;s code. Each change then shows on the chart, Claude says what it did, and the numbers say if it helped.</p>
              <RepoPicker clientId={c.id} repos={repos} />
            </>
          )}
        </div>
      </section>
    );
  }

  const busy = await changesJobBusy(c.id);
  const clicks = new Map(c.days.map((d) => [d.day, d.clicks]));
  const firstDay = c.days[0]?.day ?? null;
  const shown = lastDay ? changes.days.filter((d) => d.day >= periods(range, lastDay).now.start).reverse() : [];
  const allDays = changes.days.map((d) => d.day);
  return (
    <section className="card overflow-hidden">
      <Header c={c} changes={changes} range={range} lastDay={lastDay} visitors={visitors} />
      <div className="px-4 text-[13px]">
        {busy && <p role="status" className="border-b border-line py-3 text-text-soft">Reading the changes from {c.repo}. This updates by itself.<AutoRefresh /></p>}
        {!busy && shown.length === 0 && <p className="py-4 text-text-muted">No changes to {c.repo} in these dates.</p>}
        {shown.map((d, i) => <Day key={d.day} d={d} first={i === 0} review={changes.reviews.get(d.day)} clicks={lastDay && firstDay ? changeImpact(clicks, d.day, firstDay, lastDay, allDays) : null} visitors={visitors && lastDay && firstDay ? changeImpact(visitors, d.day, firstDay, lastDay, allDays) : null} />)}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-2.5 text-xs text-text-muted">
          <span>From {c.repo}, the default branch. Claude reads the code changes only; the numbers come from Google.</span>
          <UnlinkRepo clientId={c.id} />
        </div>
      </div>
    </section>
  );
}

function Day({ d, first, review, clicks, visitors }: { d: ChangeDay; first: boolean; review?: { summary: string; watch: string | null; seoRelevant: boolean }; clicks: ReturnType<typeof changeImpact> | null; visitors: ReturnType<typeof changeImpact> | null }) {
  const v = clicks ? verdict(clicks) : null;
  return (
    <article className={`flex gap-3 py-3.5 ${first ? "" : "border-t border-line"}`}>
      <span aria-hidden className="grid h-7 min-w-7 flex-none place-items-center rounded-full border border-line-strong px-1.5 text-[11px] font-semibold tabular-nums">{d.n}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-semibold">{shortDay(d.day)}<span className="sr-only">, change {d.n}</span></h3>
          {v && <span className={`text-[13px] ${v.className}`}>{v.text}</span>}
        </div>
        {review?.summary
          ? <p className="mt-1 break-words text-text-soft">{review.summary}</p>
          : <p className="mt-1 text-text-muted">{review ? "Claude could not describe this change." : "Claude reads this change at the next check."}</p>}
        {review?.watch && <p className="mt-1.5 break-words text-warn">! {review.watch}</p>}
        <ul className="mt-2 space-y-0.5">
          {d.commits.map((c) => (
            <li key={c.sha} className="break-words"><a href={c.url} target="_blank" rel="noreferrer" className="text-text-soft underline decoration-line-strong underline-offset-2 hover:text-text">{c.title}</a></li>
          ))}
        </ul>
        {clicks && impactLine("Clicks", clicks) && <p className="mt-2 text-xs text-text-muted">{impactLine("Clicks", clicks)}</p>}
        {visitors && impactLine("Visitors", visitors) && <p className="text-xs text-text-muted">{impactLine("Visitors", visitors)}</p>}
      </div>
    </article>
  );
}
