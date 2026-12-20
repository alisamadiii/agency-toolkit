/**
 * Mirrors handoff/build/schema.sql table for table. Additions the handoff did not cover are marked "Added":
 * google_sites, client_logos, sign_in_attempts, connections, settings.owner_name, clients.address, clients.home_url,
 * ga_totals.last_day, ga_sources.range, github_repos, commits, change_reviews, sitemaps, clients.gbp_account,
 * google_sites.detail, profile_state.snapshot, and the extra kinds in jobs.kind.
 */
import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, customType, date, doublePrecision, index, integer, jsonb, numeric, pgTable, primaryKey,
  real, smallint, text, time, timestamp, unique, uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const RANGE = sql`('7d','28d','3m')`;
const PERIOD = sql`('now','before')`;

export const clients = pgTable("clients", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  website: text().notNull().unique(),
  gscProperty: text("gsc_property"), // 'sc-domain:example.com' or 'https://example.com/'
  gaProperty: text("ga_property"), // 'properties/123456789'
  logoPath: text("logo_path"), // null: show the name only
  homeUrl: text("home_url"), // Added: where the home page really ends up, to catch a property that watches the old address
  address: text(), // Added: what the owner typed for Atlas, before the place is looked up
  placeId: text("place_id"),
  lat: doublePrecision(),
  lng: doublePrecision(),
  repo: text(), // 'owner/name'; null: a draft can only be copied by hand
  industry: text(),
  hubProjectId: text("hub_project_id"), // the same client in Client Hub; null: the checklist lives only here
  gbpLocation: text("gbp_location"), // 'locations/123'; null: Google Business Profile is not connected
  gbpAccount: text("gbp_account"), // Added: 'accounts/123', the v4 reviews, photos and posts need it
  firstReportAt: timestamp("first_report_at", { withTimezone: true }), // null: "Setting up"
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("clients_one_property", sql`${t.gscProperty} is not null or ${t.gaProperty} is not null`)]);

const clientRef = () => uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" });

export const gscDaily = pgTable("gsc_daily", {
  clientId: clientRef(),
  day: date({ mode: "string" }).notNull(),
  clicks: integer().notNull(),
  impressions: integer().notNull(),
  position: real().notNull(),
}, (t) => [primaryKey({ columns: [t.clientId, t.day] })]);

/** Scout's tabs. "Days" comes from gsc_daily. */
export const gscRows = pgTable("gsc_rows", {
  clientId: clientRef(),
  range: text().notNull(),
  period: text().notNull(),
  kind: text().notNull(),
  key: text().notNull(),
  clicks: integer().notNull(),
  impressions: integer().notNull(),
  position: real().notNull(),
  lastDay: date("last_day", { mode: "string" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.clientId, t.range, t.period, t.kind, t.key] }),
  check("gsc_rows_range", sql`${t.range} in ${RANGE}`),
  check("gsc_rows_period", sql`${t.period} in ${PERIOD}`),
  check("gsc_rows_kind", sql`${t.kind} in ('query','page','country','device','appearance')`),
]);

export const gaDaily = pgTable("ga_daily", {
  clientId: clientRef(),
  day: date({ mode: "string" }).notNull(),
  visitors: integer().notNull(),
  leads: integer(), // null: no key events set up, show "Not tracked", never 0
}, (t) => [primaryKey({ columns: [t.clientId, t.day] })]);

/** People are not additive, so period totals come from Google. */
export const gaTotals = pgTable("ga_totals", {
  clientId: clientRef(),
  range: text().notNull(),
  period: text().notNull(),
  visitors: integer().notNull(),
  leads: integer(),
  lastDay: date("last_day", { mode: "string" }), // Added: the dates these totals cover end here
}, (t) => [
  primaryKey({ columns: [t.clientId, t.range, t.period] }),
  check("ga_totals_range", sql`${t.range} in ${RANGE}`),
  check("ga_totals_period", sql`${t.period} in ${PERIOD}`),
]);

export const gaSources = pgTable("ga_sources", {
  clientId: clientRef(),
  range: text().notNull().default("7d"), // Added: Pulse follows the range control
  source: text().notNull(),
  visitors: integer().notNull(),
  lastDay: date("last_day", { mode: "string" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.clientId, t.range, t.source] }),
  check("ga_sources_range", sql`${t.range} in ${RANGE}`),
]);

export const siteChecks = pgTable("site_checks", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  clientId: clientRef(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  hiddenPages: jsonb("hidden_pages").notNull().default(sql`'[]'`), // [{url, reason}]
  brokenLinks: jsonb("broken_links").notNull().default(sql`'[]'`), // [{from, to, status}]
  phoneLoadSeconds: real("phone_load_seconds"),
  sitemapOk: boolean("sitemap_ok"),
  copies: jsonb().notNull().default(sql`'[]'`), // Added: [{url, reason}] other live copies of the site Google can index
  pagesChecked: integer("pages_checked"), // Added
  pageIssues: jsonb("page_issues").notNull().default(sql`'[]'`), // Added: [{url, issue}] titles, descriptions, headings, canonicals
  local: jsonb(), // Added: what the Local SEO website steps need, see LocalFound in lib/local-seo
  aiReady: jsonb("ai_ready"), // Added: the free "Ready for AI" checks, see AiReady in lib/ai-answers
}, (t) => [index("site_checks_client_id_checked_at_idx").on(t.clientId, t.checkedAt.desc().nullsFirst())]);

/** Website > Pages: what Fixer read from each page this morning (design spec 7e). */
export const sitePages = pgTable("site_pages", {
  clientId: clientRef(),
  path: text().notNull(),
  inSitemap: boolean("in_sitemap").notNull(),
  title: text().notNull().default(""),
  description: text().notNull().default(""),
  robots: text().notNull().default(""),
  canonical: text(),
  ogImage: text("og_image"),
  ogWidth: integer("og_width"),
  ogHeight: integer("og_height"),
  ogCheckedAt: timestamp("og_checked_at", { withTimezone: true }), // Added: the image size is read at most once a week
  statusCode: smallint("status_code"),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.clientId, t.path] })]);

/** Visibility > AI answers. Questions are proposed by Claude from the Business answers and keywords; the owner approves them. */
export const aiQuestions = pgTable("ai_questions", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  clientId: clientRef(),
  question: text().notNull(),
  approved: boolean().notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("ai_questions_client_id_question_key").on(t.clientId, t.question), // Added: Claude cannot propose the same one twice
  check("ai_questions_question", sql`length(${t.question}) between 5 and 200`),
]);

export const aiChecks = pgTable("ai_checks", {
  questionId: bigint("question_id", { mode: "number" }).notNull().references(() => aiQuestions.id, { onDelete: "cascade" }),
  engine: text().notNull(),
  checkedOn: date("checked_on", { mode: "string" }).notNull(),
  result: text().notNull(),
  citedUrls: text("cited_urls").array().notNull().default(sql`'{}'`), // this client's pages the answer links to
  competitors: text().array().notNull().default(sql`'{}'`), // other businesses the answer names
}, (t) => [
  primaryKey({ columns: [t.questionId, t.engine, t.checkedOn] }),
  check("ai_checks_engine", sql`${t.engine} in ('google_ai','chatgpt')`),
  check("ai_checks_result", sql`${t.result} in ('linked','mentioned','no')`),
]);

/** Visibility > Backlinks, weekly. */
export const backlinkChecks = pgTable("backlink_checks", {
  clientId: clientRef(),
  checkedOn: date("checked_on", { mode: "string" }).notNull(),
  sites: integer().notNull(),
  links: integer().notNull(),
  top: jsonb().notNull().default(sql`'[]'`), // [{site, links, counts, since}]
  deadTargets: jsonb("dead_targets").notNull().default(sql`'[]'`), // [{path, sites, to}]
}, (t) => [primaryKey({ columns: [t.clientId, t.checkedOn] })]);

export const backlinkChanges = pgTable("backlink_changes", {
  clientId: clientRef(),
  site: text().notNull(),
  kind: text().notNull(),
  target: text().notNull(),
  counts: boolean().notNull(),
  seenOn: date("seen_on", { mode: "string" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.clientId, t.site, t.kind, t.seenOn] }),
  check("backlink_changes_kind", sql`${t.kind} in ('new','lost')`),
]);

/** Added. What each DataForSEO call cost, so Settings can show the spend. */
export const paidCalls = pgTable("paid_calls", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  task: text().notNull(), // 'google_ai', 'chatgpt', 'backlinks'
  cost: numeric({ precision: 10, scale: 5 }).notNull(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("paid_calls_at_idx").on(t.at)]);

export const keywords = pgTable("keywords", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: clientRef(),
  phrase: text().notNull(),
  monthlySearches: integer("monthly_searches"),
  active: boolean().notNull().default(true),
}, (t) => [unique("keywords_client_id_phrase_key").on(t.clientId, t.phrase)]);

const keywordRef = () => uuid("keyword_id").notNull().references(() => keywords.id, { onDelete: "cascade" });

export const rankPoints = pgTable("rank_points", {
  keywordId: keywordRef(),
  checkedOn: date("checked_on", { mode: "string" }).notNull(),
  x: smallint().notNull(),
  y: smallint().notNull(),
  rank: smallint().notNull(), // 21: not in the results
}, (t) => [
  primaryKey({ columns: [t.keywordId, t.checkedOn, t.x, t.y] }),
  check("rank_points_x", sql`${t.x} between -2 and 2`),
  check("rank_points_y", sql`${t.y} between -2 and 2`),
  check("rank_points_rank", sql`${t.rank} between 1 and 21`),
]);

export const rankRivals = pgTable("rank_rivals", {
  keywordId: keywordRef(),
  checkedOn: date("checked_on", { mode: "string" }).notNull(),
  placeId: text("place_id").notNull(),
  name: text().notNull(),
  averageRank: real("average_rank").notNull(),
  reviews: integer(),
}, (t) => [primaryKey({ columns: [t.keywordId, t.checkedOn, t.placeId] })]);

export const suggestions = pgTable("suggestions", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: clientRef(),
  fingerprint: text().notNull(), // same problem, same value: stops repeats
  foundBy: text("found_by").notNull(),
  writtenBy: text("written_by"),
  priority: text().notNull(),
  kind: text().notNull(),
  title: text().notNull(),
  why: text().notNull(),
  beforeText: text("before_text"),
  afterText: text("after_text"),
  pageUrl: text("page_url"),
  status: text().notNull().default("open"),
  askAgainOn: date("ask_again_on", { mode: "string" }), // set by "Not now": today + 7
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
}, (t) => [
  unique("suggestions_client_id_fingerprint_key").on(t.clientId, t.fingerprint),
  index("suggestions_client_id_status_idx").on(t.clientId, t.status),
  check("suggestions_found_by", sql`${t.foundBy} in ('scout','pulse','atlas','fixer')`),
  check("suggestions_written_by", sql`${t.writtenBy} in ('penny','fixer')`),
  check("suggestions_priority", sql`${t.priority} in ('fix_now','quick_win','when_you_have_time')`),
  check("suggestions_kind", sql`${t.kind} in ('title','new_page','page_edit','site_fix','profile','other')`),
  check("suggestions_status", sql`${t.status} in ('open','approved','skipped','done')`),
]);

export const blogIdeas = pgTable("blog_ideas", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: clientRef(),
  weekOf: date("week_of", { mode: "string" }).notNull(),
  place: smallint().notNull(), // 1 is shown first, "Another idea" moves on
  title: text().notNull(),
  phrase: text().notNull(),
  monthlySearches: integer("monthly_searches"),
  why: text().notNull(),
  points: jsonb().notNull(),
  status: text().notNull().default("open"),
}, (t) => [
  unique("blog_ideas_client_id_week_of_place_key").on(t.clientId, t.weekOf, t.place),
  check("blog_ideas_status", sql`${t.status} in ('open','writing','written')`),
]);

export const drafts = pgTable("drafts", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: clientRef(),
  suggestionId: uuid("suggestion_id").unique().references(() => suggestions.id, { onDelete: "cascade" }),
  blogIdeaId: uuid("blog_idea_id").unique().references(() => blogIdeas.id, { onDelete: "cascade" }),
  madeBy: text("made_by").notNull(),
  kind: text().notNull(),
  title: text().notNull(),
  note: text(),
  pageUrl: text("page_url"),
  oldTitle: text("old_title"),
  oldText: text("old_text"),
  newTitle: text("new_title"),
  newText: text("new_text"),
  bodyMarkdown: text("body_markdown"), // blog posts and new pages
  status: text().notNull().default("ready"),
  changeRequest: text("change_request"),
  pullRequestUrl: text("pull_request_url"),
  error: text(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (t) => [
  check("drafts_made_by", sql`${t.madeBy} in ('penny','fixer')`),
  check("drafts_kind", sql`${t.kind} in ('site_fix','title','page','blog_post')`),
  check("drafts_status", sql`${t.status} in ('writing','ready','changing','publishing','published','discarded','failed')`),
  check("drafts_one_source", sql`num_nonnulls(${t.suggestionId}, ${t.blogIdeaId}) = 1`),
]);

/** The web app asks, the worker does. */
export const jobs = pgTable("jobs", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  kind: text().notNull(),
  payload: jsonb().notNull(),
  status: text().notNull().default("waiting"),
  tries: smallint().notNull().default(0),
  runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
  error: text(),
  stage: smallint(), // Claude runs: 0 reading, 1 thinking, 2 writing. Shown on the page as it changes (design spec 8d)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("jobs_status_run_after_idx").on(t.status, t.runAfter),
  check("jobs_stage", sql`${t.stage} between 0 and 2`),
  check("jobs_kind", sql`${t.kind} in ('first_report','write_draft','change_draft','publish','discover','sync_changes','submit_sitemap','hub_push','profile','run_now','business_draft','ai_questions','ai_check','backlinks')`),
  check("jobs_status", sql`${t.status} in ('waiting','running','done','failed')`),
]);

/** One line per client and job, so a failure is visible. */
export const runs = pgTable("runs", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  job: text().notNull(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
  forDay: date("for_day", { mode: "string" }).notNull(),
  ok: boolean(),
  error: text(),
  summary: text(), // Sunny's sentence, from the daily run
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
}, (t) => [
  unique("runs_job_client_id_for_day_key").on(t.job, t.clientId, t.forDay).nullsNotDistinct(),
  check("runs_job", sql`${t.job} in ('collect','profile','hub_sync','daily','local','blogs','send')`),
]);

export const settings = pgTable("settings", {
  onlyRow: boolean("only_row").primaryKey().default(true),
  reportTime: time("report_time").notNull().default("07:00"),
  timeZone: text("time_zone").notNull().default("America/New_York"),
  toDiscord: boolean("to_discord").notNull().default(true),
  toEmail: boolean("to_email").notNull().default(false),
  email: text(),
  localWeekday: smallint("local_weekday").notNull().default(1),
  weeklyBlogs: boolean("weekly_blogs").notNull().default(true),
  passwordHash: text("password_hash").notNull(),
  ownerName: text("owner_name").notNull().default("Ali"), // Added: "Good morning, Ali"
  // Added. The Business tab's competitor check is the one Claude run with web search. Off until the owner turns it on.
  businessWebCheck: boolean("business_web_check").notNull().default(false),
}, (t) => [
  check("settings_only_row", sql`${t.onlyRow}`),
  check("settings_local_weekday", sql`${t.localWeekday} between 1 and 7`),
]);

/** Added. The web app never calls Google, so the worker keeps the list of websites it can see. */
export const googleSites = pgTable("google_sites", {
  kind: text().notNull(), // 'gsc', 'ga' or 'gbp'
  id: text().notNull(), // 'sc-domain:x.com', 'https://x.com/', 'properties/123' or 'locations/123'
  name: text().notNull(),
  url: text(), // GA web stream address, or the Business Profile's website
  account: text(), // Added: the Analytics account, to tell same-named properties apart ('accounts/123' for a Business Profile)
  detail: text(), // Added: the Business Profile's address or area
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.kind, t.id] }), check("google_sites_kind", sql`${t.kind} in ('gsc','ga','gbp')`)]);

/** Added. Logos live in the database so web and worker need no shared disk. */
export const clientLogos = pgTable("client_logos", {
  clientId: uuid("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  png: bytea().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Added. 5 wrong tries in 15 minutes locks sign-in for 15 minutes. */
export const signInAttempts = pgTable("sign_in_attempts", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  ok: boolean().notNull(),
}, (t) => [index("sign_in_attempts_at_idx").on(t.at)]);

/** Added. What the worker last found about each outside service, for Settings. The web app never sees the secrets. */
export const connections = pgTable("connections", {
  name: text().primaryKey(), // 'google', 'claude', 'dataforseo', 'discord', 'github'
  ok: boolean().notNull(),
  detail: text(), // plain words for the owner, never a token
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Added. Repos the worker's read-only GitHub token can see, for linking a client to its website code. */
export const githubRepos = pgTable("github_repos", {
  fullName: text("full_name").primaryKey(), // 'owner/name'
  homepage: text(),
  defaultBranch: text("default_branch"),
  private: boolean().notNull().default(true),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Added. Website changes: one row per commit on the linked repo's default branch. Merge commits are left out. */
export const commits = pgTable("commits", {
  clientId: clientRef(),
  sha: text().notNull(),
  at: timestamp({ withTimezone: true }).notNull(),
  day: date({ mode: "string" }).notNull(), // in the owner's time zone
  title: text().notNull(), // first line of the message
  url: text().notNull(),
  files: jsonb(), // [{path, additions, deletions}], filled when Claude reviews the day
}, (t) => [primaryKey({ columns: [t.clientId, t.sha] }), index("commits_client_id_day_idx").on(t.clientId, t.day)]);

/** Added. Claude's plain words for one change day. The verdict on numbers is never Claude's: it comes from lib/changes. */
export const changeReviews = pgTable("change_reviews", {
  clientId: clientRef(),
  day: date({ mode: "string" }).notNull(),
  summary: text().notNull(),
  seoRelevant: boolean("seo_relevant").notNull(),
  areas: text().array().notNull().default(sql`'{}'`),
  watch: text(),
  reviewedShas: text("reviewed_shas").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.clientId, t.day] })]);

/** Added. What Search Console says about each sitemap of a client, read by the worker after every collect. */
export const sitemaps = pgTable("sitemaps", {
  clientId: clientRef(),
  path: text().notNull(), // the sitemap's full address
  lastSubmitted: timestamp("last_submitted", { withTimezone: true }),
  lastDownloaded: timestamp("last_downloaded", { withTimezone: true }),
  pending: boolean().notNull().default(false),
  errors: integer().notNull().default(0),
  warnings: integer().notNull().default(0),
  pages: integer(), // web pages Google found in it
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.clientId, t.path] })]);

/* Local SEO. Client Hub owns these rows in the end; until it is linked, this is the only copy. */

/** "Business details": what every site should say. */
export const clientDetails = pgTable("client_details", {
  clientId: uuid("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  name: text().notNull(),
  phone: text(),
  website: text(),
  category: text(),
  place: text(),
  hours: text(),
  shortText: text("short_text"),
  description: text(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const localSteps = pgTable("local_steps", {
  clientId: clientRef(),
  stepId: text("step_id").notNull(), // 'g1' to 'm5', listed in lib/local-seo
  done: boolean().notNull().default(false),
  note: text(),
  forMonth: date("for_month", { mode: "string" }), // "Every month" steps only: the 1st of that month
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  needsPush: boolean("needs_push").notNull().default(false),
}, (t) => [unique("local_steps_client_id_step_id_for_month_key").on(t.clientId, t.stepId, t.forMonth).nullsNotDistinct()]);

export const listings = pgTable("listings", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: clientRef(),
  site: text().notNull(),
  url: text(),
  status: text().notNull().default("todo"),
  says: jsonb().notNull().default({}), // see Says in lib/listings
  sentOn: date("sent_on", { mode: "string" }),
  readOn: date("read_on", { mode: "string" }), // when someone last looked at that site
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  needsPush: boolean("needs_push").notNull().default(false),
}, (t) => [unique("listings_client_id_site_key").on(t.clientId, t.site), check("listings_status", sql`${t.status} in ('todo','sent','live')`)]);

/** Google Business Profile, read every morning. */
export const profileState = pgTable("profile_state", {
  clientId: uuid("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  rating: numeric({ precision: 2, scale: 1, mode: "number" }),
  reviews: integer(),
  unanswered: integer(),
  photos: integer(),
  views: integer().array(), // {this month so far, the same days last month}
  calls: integer().array(),
  siteClicks: integer("site_clicks").array(),
  lastDay: date("last_day", { mode: "string" }),
  snapshot: jsonb(), // Added: what Google said, for the step notes (see ProfileSnapshot in lib/local-seo)
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Added. One row for every Claude call: what went in, what came back, and what the app did with it.
 * The input is the same data Claude gets, which never holds a token. Kept for 90 days.
 */
export const aiCalls = pgTable("ai_calls", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }), // null: the start-up test call
  task: text().notNull(), // 'changes', 'check'; later 'daily', 'draft', 'blogs'
  subject: text(), // what it was about, like the change day '2026-12-14'
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  ms: integer(),
  outcome: text().notNull(),
  reason: text(), // plain words: why it was dropped, or the error
  input: jsonb(),
  output: jsonb(),
}, (t) => [
  index("ai_calls_client_id_started_at_idx").on(t.clientId, t.startedAt.desc()),
  check("ai_calls_outcome", sql`${t.outcome} in ('pending','saved','dropped','failed','usage_limit')`),
]);

/**
 * The Log tab. Each row is already in plain words (lib/log-rows.ts) when the work finishes. `raw` is only for
 * "Copy raw data" and is never rendered. Kept for 90 days.
 */
export const logEntries = pgTable("log_entries", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  kind: text().notNull(), // ok, warn, note, you
  agent: text(), // sunny, scout, pulse, atlas, penny, fixer
  title: text().notNull(),
  sub: text(),
  details: jsonb().notNull().default({}), // summary, tags, check, steps, steps_head, link, files, took_ms: already plain words
  raw: jsonb(),
  runId: bigint("run_id", { mode: "number" }).references(() => runs.id, { onDelete: "set null" }),
}, (t) => [
  index("log_entries_client_id_at_idx").on(t.clientId, t.at.desc()),
  check("log_entries_kind", sql`${t.kind} in ('ok','warn','note','you')`),
  check("log_entries_agent", sql`${t.agent} in ('sunny','scout','pulse','atlas','penny','fixer')`),
]);

/** The Business tab. Same shapes as the Client Hub export (handoff/build/business-info-export.md, section 2). */
export const businessAnswers = pgTable("business_answers", {
  clientId: uuid("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  answers: jsonb().$type<Record<string, string[]>>().notNull().default({}), // positional lists keep inner blanks
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Step 6 keyword groups, one per planned campaign. Numbers come from Atlas or stay null; nobody types them. */
export const adGroups = pgTable("ad_groups", {
  id: uuid().primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  name: text().notNull(),
  niche: text().notNull().default(""),
  keywords: jsonb().$type<{ text: string; avgMonthlySearches: number | null; maxCpc: number | null }[]>().notNull().default([]),
  adText: jsonb("ad_text").$type<{ headlines: string[]; descriptions: string[]; callouts: string[] }>().notNull().default({ headlines: [], descriptions: [], callouts: [] }),
  position: smallint().notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("ad_groups_client_id_position_idx").on(t.clientId, t.position),
  check("ad_groups_name", sql`length(${t.name}) between 1 and 200`),
  check("ad_groups_niche", sql`length(${t.niche}) <= 500`),
]);
