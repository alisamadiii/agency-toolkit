-- SEO Team. Postgres 15 or newer. Days are the Search Console day (Pacific time) unless noted.
create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text not null unique,
  gsc_property text,                         -- 'sc-domain:example.com' or 'https://example.com/'
  ga_property text,                          -- 'properties/123456789'
  logo_path text,                            -- null: show the name only
  place_id text, lat double precision, lng double precision,   -- Atlas needs these
  repo text,                                 -- 'owner/name'; null: a draft can only be copied by hand
  industry text,
  hub_project_id text,                       -- the same client in Client Hub; null: the checklist lives only here
  gbp_location text,                         -- 'locations/123'; null: Google Business Profile is not connected
  first_report_at timestamptz,               -- null: "Setting up"
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (gsc_property is not null or ga_property is not null)
);

create table gsc_daily (
  client_id uuid not null references clients on delete cascade,
  day date not null, clicks int not null, impressions int not null, position real not null,
  primary key (client_id, day)
);

-- Scout's tabs. "Days" comes from gsc_daily.
create table gsc_rows (
  client_id uuid not null references clients on delete cascade,
  range text not null check (range in ('7d','28d','3m')),
  period text not null check (period in ('now','before')),
  kind text not null check (kind in ('query','page','country','device','appearance')),
  key text not null,
  clicks int not null, impressions int not null, position real not null,
  last_day date not null,
  primary key (client_id, range, period, kind, key)
);

create table ga_daily (
  client_id uuid not null references clients on delete cascade,
  day date not null, visitors int not null,
  leads int,                                 -- null: no key events set up, show "Not tracked", never 0
  primary key (client_id, day)
);
create table ga_totals (                     -- people are not additive, so period totals come from Google
  client_id uuid not null references clients on delete cascade,
  range text not null check (range in ('7d','28d','3m')),
  period text not null check (period in ('now','before')),
  visitors int not null, leads int,
  primary key (client_id, range, period)
);
create table ga_sources (
  client_id uuid not null references clients on delete cascade,
  source text not null, visitors int not null, last_day date not null,
  primary key (client_id, source)
);

create table site_checks (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients on delete cascade,
  checked_at timestamptz not null default now(),
  hidden_pages jsonb not null default '[]',  -- [{url, reason}]
  broken_links jsonb not null default '[]',  -- [{from, to, status}]
  phone_load_seconds real, sitemap_ok boolean
);
create index on site_checks (client_id, checked_at desc);

create table keywords (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  phrase text not null, monthly_searches int, active boolean not null default true,
  unique (client_id, phrase)
);
create table rank_points (
  keyword_id uuid not null references keywords on delete cascade,
  checked_on date not null,
  x smallint not null check (x between -2 and 2), y smallint not null check (y between -2 and 2),
  rank smallint not null check (rank between 1 and 21),   -- 21: not in the results
  primary key (keyword_id, checked_on, x, y)
);
create table rank_rivals (
  keyword_id uuid not null references keywords on delete cascade,
  checked_on date not null, place_id text not null, name text not null,
  average_rank real not null, reviews int,
  primary key (keyword_id, checked_on, place_id)
);

create table suggestions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  fingerprint text not null,                 -- same problem, same value: stops repeats
  found_by text not null check (found_by in ('scout','pulse','atlas','fixer')),
  written_by text check (written_by in ('penny','fixer')),
  priority text not null check (priority in ('fix_now','quick_win','when_you_have_time')),
  kind text not null check (kind in ('title','new_page','page_edit','site_fix','profile','other')),
  title text not null, why text not null,
  before_text text, after_text text, page_url text,
  status text not null default 'open' check (status in ('open','approved','skipped','done')),
  ask_again_on date,                         -- set by "Not now": today + 7
  created_at timestamptz not null default now(), answered_at timestamptz,
  unique (client_id, fingerprint)
);
create index on suggestions (client_id, status);

create table blog_ideas (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  week_of date not null, place smallint not null,     -- 1 is shown first, "Another idea" moves on
  title text not null, phrase text not null, monthly_searches int,
  why text not null, points jsonb not null,
  status text not null default 'open' check (status in ('open','writing','written')),
  unique (client_id, week_of, place)
);

create table drafts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  suggestion_id uuid unique references suggestions on delete cascade,
  blog_idea_id uuid unique references blog_ideas on delete cascade,
  made_by text not null check (made_by in ('penny','fixer')),
  kind text not null check (kind in ('site_fix','title','page','blog_post')),
  title text not null, note text,
  page_url text, old_title text, old_text text, new_title text, new_text text,
  body_markdown text,                        -- blog posts and new pages
  status text not null default 'ready' check (status in ('writing','ready','changing','publishing','published','discarded','failed')),
  change_request text, pull_request_url text, error text,
  created_at timestamptz not null default now(), published_at timestamptz,
  check (num_nonnulls(suggestion_id, blog_idea_id) = 1)
);

-- Local SEO. Client Hub owns these rows; this is a copy that the worker keeps in step.
create table client_details (                -- "Business details": what every site should say
  client_id uuid primary key references clients on delete cascade,
  name text not null, phone text, website text, category text, place text, hours text, short_text text, description text,
  updated_at timestamptz not null default now()
);
create table local_steps (
  client_id uuid not null references clients on delete cascade,
  step_id text not null,                     -- 'g1' to 'm5', listed in the design spec
  done boolean not null default false, note text,
  for_month date,                            -- "Every month" steps only: the 1st of that month
  updated_at timestamptz not null default now(), needs_push boolean not null default false,
  unique nulls not distinct (client_id, step_id, for_month)
);
create table listings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  site text not null, url text,
  status text not null default 'todo' check (status in ('todo','sent','live')),
  says jsonb not null default '{}',          -- see Says in reference/lib/listings.ts
  sent_on date, read_on date,                -- when someone last looked at that site
  updated_at timestamptz not null default now(), needs_push boolean not null default false,
  unique (client_id, site)
);
create table profile_state (                 -- Google Business Profile, read every morning
  client_id uuid primary key references clients on delete cascade,
  rating numeric(2,1), reviews int, unanswered int, photos int,
  views int[], calls int[], site_clicks int[],   -- {this month so far, the same days last month}
  last_day date, checked_at timestamptz not null default now()
);

create table jobs (                          -- the web app asks, the worker does
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('first_report','write_draft','change_draft','publish','hub_push','business_draft')),
  payload jsonb not null,
  status text not null default 'waiting' check (status in ('waiting','running','done','failed')),
  stage smallint check (stage between 0 and 2),  -- Claude runs: 0 reading, 1 thinking, 2 writing. Shown on the page as it changes
  tries smallint not null default 0, run_after timestamptz not null default now(), error text,
  created_at timestamptz not null default now()
);
create index on jobs (status, run_after);

create table runs (                          -- one line per client and job, so a failure is visible
  id bigint generated always as identity primary key,
  job text not null check (job in ('collect','profile','hub_sync','daily','local','blogs','send')),
  client_id uuid references clients on delete cascade,
  for_day date not null, ok boolean, error text,
  summary text,                              -- Sunny's sentence, from the daily run
  started_at timestamptz not null default now(), ended_at timestamptz,
  unique nulls not distinct (job, client_id, for_day)
);

-- The Log tab. Each row is written in plain words by reference/lib/log-words.ts when the work finishes.
create table log_entries (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ok','warn','note','you')),
  agent text check (agent in ('sunny','scout','pulse','atlas','penny','fixer')),
  title text not null, sub text,
  details jsonb not null default '{}',       -- summary, tags, check, steps, steps_head, link, files, took_ms: already plain words
  raw jsonb,                                 -- only for "Copy raw data". Never rendered
  run_id bigint references runs on delete set null
);
create index on log_entries (client_id, at desc);

-- The Business tab. Same shapes as the Client Hub export (build/business-info-export.md, section 2).
create table business_answers (
  client_id uuid primary key references clients on delete cascade,
  answers jsonb not null default '{}',        -- Record<key, string[]>; positional lists keep inner blanks
  updated_at timestamptz not null default now()
);
create table ad_groups (                       -- step 6 keyword groups, one per planned campaign
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  name text not null check (length(name) between 1 and 200),
  niche text not null default '' check (length(niche) <= 500),
  keywords jsonb not null default '[]',        -- [{text, avgMonthlySearches, maxCpc}], numbers from Atlas or null
  ad_text jsonb not null default '{"headlines":[],"descriptions":[],"callouts":[]}',
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index on ad_groups (client_id, position);

-- Website > Pages: what Fixer read from each page this morning.
create table site_pages (
  client_id uuid not null references clients on delete cascade,
  path text not null,
  in_sitemap boolean not null,
  title text not null default '', description text not null default '',
  robots text not null default '', canonical text, og_image text, og_width int, og_height int,
  status_code smallint, checked_at timestamptz not null default now(),
  primary key (client_id, path)
);

-- Visibility > AI answers. Questions are proposed by Claude from the Business answers and keywords; Ali approves them.
create table ai_questions (
  id bigint generated always as identity primary key,
  client_id uuid not null references clients on delete cascade,
  question text not null check (length(question) between 5 and 200),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create table ai_checks (
  question_id bigint not null references ai_questions on delete cascade,
  engine text not null check (engine in ('google_ai','chatgpt')),
  checked_on date not null,
  result text not null check (result in ('linked','mentioned','no')),
  cited_urls text[] not null default '{}',     -- this client's pages the answer links to
  competitors text[] not null default '{}',    -- other businesses the answer names
  primary key (question_id, engine, checked_on)
);

-- Visibility > Backlinks, weekly.
create table backlink_checks (
  client_id uuid not null references clients on delete cascade,
  checked_on date not null,
  sites int not null, links int not null,
  top jsonb not null default '[]',             -- [{site, links, counts, since}]
  dead_targets jsonb not null default '[]',    -- [{path, sites}]
  primary key (client_id, checked_on)
);
create table backlink_changes (
  client_id uuid not null references clients on delete cascade,
  site text not null, kind text not null check (kind in ('new','lost')),
  target text not null, counts boolean not null, seen_on date not null,
  primary key (client_id, site, kind, seen_on)
);

create table settings (
  only_row boolean primary key default true check (only_row),
  report_time time not null default '07:00', time_zone text not null default 'America/New_York',
  to_discord boolean not null default true, to_email boolean not null default false, email text,
  local_weekday smallint not null default 1 check (local_weekday between 1 and 7),
  weekly_blogs boolean not null default true,
  password_hash text not null
);
