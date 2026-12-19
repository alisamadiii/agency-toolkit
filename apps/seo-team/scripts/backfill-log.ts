/** Fills the Log tab from earlier runs, checks and Claude calls. The worker does this by itself on start; this is the same, once. */
import { db } from "@/db";
import { backfillLog } from "@/worker/log-entry";

const n = await backfillLog(db);
console.log(n ? `Wrote ${n} log rows.` : "The Log tab already has rows. Nothing to do.");
process.exit(0);
