import { and, eq, sql } from "drizzle-orm";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { db } from "@/db";
import { googleSites, jobs } from "@/db/schema";
import type { ClientWithStatus } from "@/lib/data";
import { betterProperty, domainOf, propertyLabel, propertyMismatch } from "@/lib/sites";
import { SwitchButton } from "./switch-button";

/** The site moved (for example to www) but Search Console still watches the old address. */
export async function WrongAddress({ c }: { c: ClientWithStatus }) {
  const [reading] = await db.select({ id: jobs.id }).from(jobs)
    .where(and(eq(jobs.kind, "first_report"), sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${c.id}`)).limit(1);
  if (reading) return (
    <p role="status" className="card p-4 text-[13px] text-text-soft">Reading the numbers from the new property. This page updates by itself.<AutoRefresh /></p>
  );
  const live = propertyMismatch(c.gscProperty, c.homeUrl);
  if (!live) return null;
  const ids = (await db.select({ id: googleSites.id }).from(googleSites).where(eq(googleSites.kind, "gsc"))).map((r) => r.id);
  const next = betterProperty(ids, domainOf(c.website) ?? "", c.homeUrl);
  return (
    <section className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4 text-[13px]">
      <div className="min-w-0 flex-[1_1_320px]">
        <p className="text-sm font-semibold text-warn">! Search Console is watching the old address</p>
        <p className="mt-1 text-text-soft">
          It reads {c.gscProperty}, but the site now opens at {live}. Google counts the visits under the new address, so these numbers fell to zero. The shop did not lose them.
        </p>
        <p className="mt-2 text-text-muted">
          {next
            ? `Switch to ${propertyLabel(next)} and the team reads the right numbers again, with their history. Nothing changes in Search Console; the old property stays as it is.`
            : <>Add a <strong className="font-semibold text-text">Domain</strong> property for {domainOf(c.website)} in <a className="text-accent-text underline" href="https://search.google.com/search-console/welcome" target="_blank" rel="noreferrer">Search Console</a>. It counts www and the plain address together, and Google fills in its past too. The old property and its history stay as they are. Then press Look again.</>}
        </p>
      </div>
      <SwitchButton clientId={c.id} label={next ? "Switch" : "Look again"} />
    </section>
  );
}
