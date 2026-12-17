/**
 * Local SEO: the 29 steps, who ticks each one, and what the page says. Pure, so every rule has a test.
 * Step ids are stored keys and match Client Hub's: never rename them.
 */
import { cellState, FIELDS, isReady, type Details, type Field, type Says } from "./listings";

export type By = "google" | "fixer" | "atlas" | "list" | "you";
export type StepDef = { id: string; title: string; why: string; by: By };
export type GroupDef = { id: string; title: string; sub: string; steps: StepDef[] };

const s = (id: string, title: string, why: string, by: By): StepDef => ({ id, title, why, by });

/** The texts are the prototype's (`STEPS`). */
export const GROUPS: GroupDef[] = [
  { id: "profile", title: "Google Business Profile", sub: "The listing people see on Google Maps", steps: [
    s("g1", "Profile is verified", "Nothing else works until Google trusts it.", "google"),
    s("g2", "Main category is set", "The biggest signal for which searches you show up in.", "google"),
    s("g3", "Name is exactly the registered name", "No city or keywords. Google can suspend a profile for that.", "google"),
    s("g4", "Address or service area is set", "A shop shows its address. A home business hides it and lists its areas.", "google"),
    s("g5", "Every service is listed", "Google uses this list to match you to searches.", "google"),
    s("g6", "Hours are filled in", "People skip places that might be closed.", "google"),
    s("g7", "At least 10 real photos", "Real work, the team and the front door. No stock photos.", "google"),
    s("g8", "Website and booking links are added", "Each link is another way to get a call or a visit.", "google"),
  ] },
  { id: "listings", title: "Listings", sub: "The same name, phone and website everywhere", steps: [
    s("l1", "Copy the details from one place", "Small differences confuse Google.", "you"),
    s("l2", "No old name, phone or address anywhere", "Old details send customers to the wrong place.", "list"),
  ] },
  { id: "reviews", title: "Reviews", sub: "Recent, real reviews move you up the map", steps: [
    s("r1", "Review link and QR code are ready", "One tap to leave a review.", "you"),
    s("r2", "Ask every customer", "Same message, same timing, every time.", "you"),
    s("r3", "Reply to every review within 2 days", "It shows people that someone is there.", "google"),
    s("r4", "More reviews than the top business nearby", "A fair target, because you can see it.", "atlas"),
  ] },
  { id: "site", title: "Website", sub: "It tells Google where you work and what you do", steps: [
    s("w1", "A page for each city you serve", "Real local details, not the same page with the city swapped.", "you"),
    s("w2", "Business details in the code", "This is called schema. Google reads it.", "fixer"),
    s("w3", "Name and phone in the footer", "They must match the Google profile.", "fixer"),
    s("w4", "Local questions answered on city pages", "The things people in that area really ask.", "you"),
    s("w5", "Loads in under 3 seconds on a phone", "Most local searches happen on a phone.", "fixer"),
    s("w6", "Service pages link to city pages", "It connects what you do with where you do it.", "fixer"),
  ] },
  { id: "links", title: "Local links and AI", sub: "Other local websites and AI tools that mention you", steps: [
    s("a1", "Chamber page links to the website", "A local link that Google trusts.", "you"),
    s("a2", "Join a local group or sponsor an event", "Ask for a link on their page.", "you"),
    s("a3", "Get mentioned by a local news site or blog", "A good customer story works well.", "you"),
    s("a4", "Check what ChatGPT says about you", "Ask it for the best one in town.", "you"),
  ] },
  { id: "month", title: "Every month", sub: "Starts again on the 1st", steps: [
    s("m1", "Post on the Google profile every week", "Fresh posts show you are active.", "google"),
    s("m2", "Add 5 new photos", "New photos keep the profile fresh.", "google"),
    s("m3", "Reply to all new reviews", "Good ones and bad ones.", "google"),
    s("m4", "Check the ranking map", "The same 25 spots and the same searches.", "atlas"),
    s("m5", "Tell the client how the month went", "A short message is enough.", "you"),
  ] },
];

export const STEPS = GROUPS.flatMap((g) => g.steps);
export const stepById = (id: string) => STEPS.find((x) => x.id === id);
/** "Every month" steps are kept per month, so a new month opens fresh and the old one is still saved. */
export const isMonthly = (id: string) => id.startsWith("m");
/** The 1st of the month as a date: what local_steps.for_month holds. */
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

/** What the worker read from Google Business Profile. null: that part could not be read. */
export type ProfileSnapshot = {
  month: string; // "YYYY-MM" of the read, so last month's counts never tick this month's steps
  title: string | null;
  phone: string | null;
  websiteUri: string | null;
  description: string | null;
  primaryCategory: string | null;
  address: string | null; // the storefront address, or null for a home business
  serviceArea: string[] | null;
  hours: string | null;
  services: number | null;
  verified: boolean | null;
  photos: number | null;
  photosThisMonth: number | null;
  postDays: number[] | null; // days of this month with a post
  actionLinks: string[] | null; // booking, order or quote link types
  reviews: { total: number; rating: number | null; waiting: number; waitingOver2Days: number; waitingThisMonth: number } | null;
  mapsUri: string | null;
  errors: string[];
};

/** What Fixer found for the website steps. */
export type LocalFound = {
  pages: number; // pages read
  schemaPages: number; // of those, pages with LocalBusiness details in the code
  footer: string | null; // the home page footer's text
  phoneSeconds: number | null; // PageSpeed, home page on a phone
};

export type StepState = "done" | "open" | "auto" | "waiting";
export type StepView = StepDef & {
  state: StepState;
  tickable: boolean; // a button the owner can tick; a step that checks itself never is
  found: string | null; // what the check found, for a step that checks itself
  note: string | null; // the owner's note
  checkedBy: string | null;
};

export type ListingRow = { id: string; site: string; url: string | null; status: "todo" | "sent" | "live"; says: Says; sentOn: string | null; readOn: string | null };

export type ChecklistInput = {
  today: string; // "YYYY-MM-DD" in the owner's time zone
  googleConnected: boolean;
  profile: ProfileSnapshot | null;
  details: Details | null;
  fixer: LocalFound | null;
  listings: ListingRow[];
  marks: Map<string, { done: boolean; note: string | null }>; // this month's row for monthly steps
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const tidy = (x: string) => x.trim().replace(/\s+/g, " ").toLowerCase();
const digits = (x: string) => x.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const CHECKED_BY: Record<By, string | null> = { google: "Checked on Google", fixer: "Checked by Fixer", atlas: "Checked by Atlas", list: "Checked from the table below", you: null };

type Auto = { done: boolean; found: string | null } | null; // null: waiting for data
const yes = (done: boolean, found: string | null = null): Auto => ({ done, found });

/** The 12 steps Google ticks. null means waiting: not connected, or that part could not be read. */
export function googleChecks(p: ProfileSnapshot, details: Details | null, today: string): Record<string, Auto> {
  const thisMonth = p.month === today.slice(0, 7);
  const r = p.reviews;
  const out: Record<string, Auto> = {};
  out.g1 = p.verified === null ? null : yes(p.verified, p.verified ? null : "Google has not verified it yet.");
  out.g2 = p.title === null ? null : yes(!!p.primaryCategory, p.primaryCategory ? null : "No main category on Google.");
  out.g3 = p.title === null ? null
    : !details?.name ? yes(false, `Google shows "${p.title}". Add the business name to check it.`)
    : tidy(p.title) === tidy(details.name) ? yes(true)
    : yes(false, `Google shows "${p.title}". The registered name is "${details.name}".`);
  out.g4 = p.title === null ? null : yes(!!p.address || !!p.serviceArea?.length, p.address || p.serviceArea?.length ? null : "No address or area on Google.");
  out.g5 = p.services === null ? null : yes(p.services > 0, p.services ? `${plural(p.services, "service")} on Google.` : "No services on Google yet.");
  out.g6 = p.title === null ? null : yes(!!p.hours, p.hours ? null : "No hours on Google.");
  out.g7 = p.photos === null ? null : yes(p.photos >= 10, `${p.photos} of 10 photos.`);
  out.g8 = p.title === null || p.actionLinks === null ? null : yes(!!p.websiteUri && p.actionLinks.length > 0,
    `${p.websiteUri ? "The website is linked." : "No website link."} ${p.actionLinks.length ? "A booking or order link is there." : "There is no booking link."}`);
  out.r3 = !r ? null : yes(r.waitingOver2Days === 0, r.waiting ? `${plural(r.waiting, "review")} ${r.waiting === 1 ? "is" : "are"} waiting.` : null);
  const day = Number(today.slice(8, 10));
  const weeks = Math.ceil(day / 7);
  const covered = p.postDays ? new Set(p.postDays.map((d) => Math.ceil(d / 7))).size : 0;
  out.m1 = !thisMonth || p.postDays === null ? null : yes(covered >= weeks, `${covered} of ${plural(weeks, "week")} with a post.`);
  out.m2 = !thisMonth || p.photosThisMonth === null ? null : yes(p.photosThisMonth >= 5, `${p.photosThisMonth} of 5 photos this month.`);
  out.m3 = !thisMonth || !r ? null : yes(r.waitingThisMonth === 0, r.waitingThisMonth ? `${r.waitingThisMonth} waiting.` : null);
  return out;
}

/** The website steps Fixer can check today. w6 needs to know which pages are service and city pages: it waits. */
export function fixerChecks(f: LocalFound, details: Details | null): Record<string, Auto> {
  const out: Record<string, Auto> = { w6: null };
  out.w2 = f.pages === 0 ? null : yes(f.schemaPages === f.pages, `${f.schemaPages} of ${plural(f.pages, "page")} ${f.schemaPages === 1 ? "has" : "have"} it.`);
  if (f.footer === null) out.w3 = yes(false, "The home page has no footer.");
  else if (!details?.name || !details.phone) out.w3 = null;
  else {
    const name = tidy(f.footer).includes(tidy(details.name)), phone = digits(f.footer).includes(digits(details.phone));
    out.w3 = yes(name && phone, name && phone ? null : `The footer has no ${!name && !phone ? "name or phone" : !name ? "name" : "phone"}.`);
  }
  out.w5 = f.phoneSeconds === null ? null : yes(f.phoneSeconds < 3, `${f.phoneSeconds.toFixed(1)} seconds on a phone.`);
  return out;
}

const SERIOUS: Field[] = ["name", "phone", "place"];
/** The worst old detail on any listing: it comes first, because it sends customers to the wrong place. */
export function oldDetail(listings: ListingRow[], details: Details | null) {
  if (!details) return null;
  for (const field of SERIOUS) for (const l of listings) if (cellState(field, details, l.says) === "old") return { site: l.site, field, value: l.says[field] ?? "" };
  return null;
}
export const fieldWord = (field: Field, details: Details) =>
  field === "place" ? (/\d/.test(details.place) ? "address" : "area") : field === "shortText" ? "short text" : field;

export function listingStep(listings: ListingRow[], details: Details | null): Auto {
  if (!details) return null;
  const read = listings.filter((l) => FIELDS.some((f) => l.says[f] !== undefined));
  if (!read.length) return yes(false, "No listing has been read yet.");
  const old = oldDetail(listings, details);
  return old ? yes(false, `${old.site} shows an old ${fieldWord(old.field, details)}.`) : yes(true);
}

/**
 * Who may tick a step by hand: your own steps, the monthly Google steps while that client's Business Profile is not
 * connected, and the ranking map until Atlas is built. Once Google can check a step, only Google decides.
 */
export function handTick(step: StepDef, googleConnected: boolean): boolean {
  if (step.by === "you") return true;
  if (step.by === "google" && isMonthly(step.id)) return !googleConnected;
  return step.id === "m4";
}

export function checklist(c: ChecklistInput) {
  const auto: Record<string, Auto> = {
    ...(c.googleConnected && c.profile ? googleChecks(c.profile, c.details, c.today) : {}),
    ...(c.fixer ? fixerChecks(c.fixer, c.details) : {}),
    l2: listingStep(c.listings, c.details),
  };
  const groups = GROUPS.map((g) => {
    const steps: StepView[] = g.steps.map((d) => {
      const mark = c.marks.get(d.id);
      if (handTick(d, c.googleConnected)) return { ...d, state: mark?.done ? "done" : "open", tickable: true, found: null, note: mark?.note ?? null, checkedBy: null };
      const a = auto[d.id];
      const state: StepState = !a ? "waiting" : a.done ? "done" : "auto";
      return { ...d, state, tickable: false, found: a && !a.done ? a.found : null, note: mark?.note ?? null, checkedBy: CHECKED_BY[d.by] };
    });
    const googleWaits = !c.googleConnected && g.steps.every((x) => x.by === "google");
    return { ...g, sub: googleWaits ? "Connect Google to check these" : g.sub, steps, done: steps.filter((x) => x.state === "done").length };
  });
  const ready = c.details ? c.listings.filter((l) => isReady(l.status, c.details!, l.says)).length : 0;
  const done = groups.reduce((n, g) => n + g.done, 0) + ready;
  const total = STEPS.length + c.listings.length;
  return { groups, done, total, percent: total ? Math.round((done / total) * 100) : 0, next: nextStep(groups, c.listings, c.details) };
}

export type NextAction = "compare" | "google" | "fixer" | "atlas" | "mark";
export type Next = { title: string; why: string; button: string | null; action: NextAction | null; stepId: string | null };
const BUTTON: Record<By, [string, NextAction]> = {
  google: ["Open Google profile", "google"], fixer: ["See Fixer", "fixer"], atlas: ["See the ranking map", "atlas"],
  list: ["Compare listings", "compare"], you: ["Mark done", "mark"],
};

/** An old name, phone or place first, then the first open step. A step still waiting for data is skipped. */
export function nextStep(groups: { steps: StepView[] }[], listings: ListingRow[], details: Details | null): Next {
  const old = oldDetail(listings, details);
  if (old && details) return { title: `Fix the old ${fieldWord(old.field, details)} on ${old.site}`, why: "Old details send customers to the wrong place.", button: "Compare listings", action: "compare", stepId: null };
  for (const g of groups) for (const st of g.steps) {
    if (st.state !== "open" && st.state !== "auto") continue;
    const [button, action] = st.tickable ? BUTTON.you : BUTTON[st.by];
    return { title: st.title, why: st.why, button, action, stepId: st.id };
  }
  return { title: "Every step is done", why: "Fresh steps open on the 1st.", button: null, action: null, stepId: null };
}

/** Business details to start from when nobody has typed them: what Google shows. The owner can change every line. */
export function detailsFromProfile(p: ProfileSnapshot | null, fallbackName: string, website: string): Details {
  return {
    name: p?.title ?? fallbackName,
    phone: p?.phone ?? "",
    website: (p?.websiteUri ?? website).replace(/^https?:\/\//, "").replace(/\/$/, ""),
    category: p?.primaryCategory ?? "",
    place: p?.address ?? p?.serviceArea?.join(", ") ?? "",
    hours: p?.hours ?? "",
    shortText: "",
    description: p?.description ?? "",
    logo: "Current logo",
  };
}

/** Sites people add most often. Names only: no logos or letter tiles. */
export const COMMON_SITES = ["Yelp", "Apple Maps", "Bing Places", "Facebook", "BBB", "Nextdoor", "Foursquare", "Chamber of Commerce"];

/** What the listings table says about one site, in plain words. */
export function listingSummary(l: ListingRow, details: Details | null, monthDay: (d: string) => string): { text: string; tone: "ok" | "warn" | "bad" | "muted" } {
  if (l.status === "todo") return { text: "Not listed there yet", tone: "muted" };
  if (l.status === "sent") return { text: `Sent${l.sentOn ? ` on ${monthDay(l.sentOn)}` : ""}. Waiting for them.`, tone: "muted" };
  if (!details) return { text: "Add your details to compare", tone: "muted" };
  const read = FIELDS.filter((f) => l.says[f] !== undefined);
  if (!read.length) return { text: "Not read yet", tone: "muted" };
  const old = SERIOUS.find((f) => cellState(f, details, l.says) === "old");
  if (old) return { text: `Old ${fieldWord(old, details)}: ${l.says[old]}`, tone: "bad" };
  const off = FIELDS.filter((f) => ["different", "missing"].includes(cellState(f, details, l.says))).length;
  return off ? { text: `${plural(off, "small difference")}`, tone: "warn" } : { text: "Everything matches", tone: "ok" };
}
