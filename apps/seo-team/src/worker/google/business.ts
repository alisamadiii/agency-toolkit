/**
 * Google Business Profile, read only. Google's only scope for it, business.manage, can also edit, so this file is
 * the one gate: `getOnly` refuses every method but GET before anything leaves the worker. It has its own token,
 * GOOGLE_BUSINESS_REFRESH_TOKEN, apart from the read-only Search Console and Analytics one.
 * Calls follow Client Hub's sync (saas/Portfolio, packages/trpc/src/lib/ranking/gbp.ts).
 */
import type { ProfileSnapshot } from "@/lib/local-seo";
import { GoogleError } from "./api";

const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const VERIFY = "https://mybusinessverifications.googleapis.com/v1";
const PERF = "https://businessprofileperformance.googleapis.com/v1";
const ACTIONS = "https://mybusinessplaceactions.googleapis.com/v1";
const V4 = "https://mybusiness.googleapis.com/v4";

export type BusinessLocation = { account: string; accountName: string; location: string; title: string; website: string | null; address: string | null };
export type Performance = { views: [number, number]; calls: [number, number]; siteClicks: [number, number]; lastDay: string } | null;
export interface Business {
  locations(): Promise<BusinessLocation[]>;
  snapshot(account: string, location: string, today: string): Promise<{ profile: ProfileSnapshot; performance: Performance }>;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Sends GET requests and nothing else. Any other method throws before a request is made. */
export function getOnly(accessToken: () => Promise<string>, fetchImpl: Fetch = fetch, timeoutMs = 60_000) {
  return async function request<T>(url: string, init: { method?: string } = {}, attempt = 0): Promise<T> {
    const method = (init.method ?? "GET").toUpperCase();
    if (method !== "GET") throw new Error(`Google Business Profile is read only here: refused a ${method} request`);
    const res = await fetchImpl(url, { method: "GET", headers: { authorization: `Bearer ${await accessToken()}` }, signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 500 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      return request<T>(url, init, attempt + 1);
    }
    const text = await res.text();
    if (!res.ok) {
      let message = text.slice(0, 300);
      try { message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message; } catch {}
      // A project without approved access gets a quota of 0, which answers 429.
      if (res.status === 429 || /SERVICE_DISABLED|has not been used in project/.test(text))
        throw new GoogleError(`Google Business Profile is not switched on for this Google Cloud project: ${message}`, res.status);
      throw new GoogleError(`Google Business Profile ${res.status}: ${message}`, res.status);
    }
    return (text ? JSON.parse(text) : {}) as T;
  };
}

export function businessFromEnv(env = process.env): Business | null {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_BUSINESS_REFRESH_TOKEN: refreshToken } = env;
  if (!clientId || !clientSecret || !refreshToken) return null;
  let token: { value: string; until: number } | null = null;
  const accessToken = async () => {
    if (token && Date.now() < token.until) return token.value;
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", // to Google's sign-in, not to the profile
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!res.ok || !body.access_token) throw new GoogleError(`Google Business sign-in failed: ${body.error ?? res.status}`, res.status);
    token = { value: body.access_token, until: Date.now() + ((body.expires_in ?? 3600) - 120) * 1000 };
    return token.value;
  };
  return businessApi(getOnly(accessToken));
}

type Get = ReturnType<typeof getOnly>;
type Time = { hours?: number; minutes?: number };
type Address = { addressLines?: string[]; locality?: string; administrativeArea?: string };
type LocationRaw = {
  name: string; title?: string; websiteUri?: string;
  phoneNumbers?: { primaryPhone?: string };
  categories?: { primaryCategory?: { displayName?: string } };
  storefrontAddress?: Address;
  serviceArea?: { places?: { placeInfos?: { placeName?: string }[] } };
  regularHours?: { periods?: { openDay?: string; openTime?: Time; closeTime?: Time }[] };
  serviceItems?: unknown[];
  profile?: { description?: string };
  metadata?: { mapsUri?: string; hasVoiceOfMerchant?: boolean };
};

const address = (a?: Address) => (a?.addressLines?.length ? [a.addressLines.join(", "), a.locality, a.administrativeArea].filter(Boolean).join(", ") : null);
const areas = (l: LocationRaw) => (l.serviceArea?.places?.placeInfos ?? []).map((p) => p.placeName ?? "").filter(Boolean);

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clock = (t?: Time) => {
  const h = t?.hours ?? 0, m = t?.minutes ?? 0;
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h >= 12 && h < 24 ? "PM" : "AM"}`;
};
/** "Mon to Sat, 8 AM to 6 PM". Days in a row with the same hours are joined. */
export function hoursText(periods: NonNullable<LocationRaw["regularHours"]>["periods"]): string | null {
  if (!periods?.length) return null;
  const byDay = new Map<string, string>();
  for (const p of periods) if (p.openDay) byDay.set(p.openDay, [byDay.get(p.openDay), `${clock(p.openTime)} to ${clock(p.closeTime)}`].filter(Boolean).join(", "));
  const groups: { from: number; to: number; hours: string }[] = [];
  DAYS.forEach((d, i) => {
    const hours = byDay.get(d);
    if (!hours) return;
    const last = groups.at(-1);
    if (last && last.hours === hours && last.to === i - 1) last.to = i;
    else groups.push({ from: i, to: i, hours });
  });
  return groups.map((g) => `${SHORT[g.from]}${g.to !== g.from ? ` to ${SHORT[g.to]}` : ""}, ${g.hours}`).join("; ");
}

function businessApi(get: Get): Business {
  return {
    async locations() {
      const accounts: { name: string; accountName?: string }[] = [];
      let page = "";
      do {
        const r = await get<{ accounts?: { name: string; accountName?: string }[]; nextPageToken?: string }>(`${ACCOUNTS}/accounts?pageSize=20${page ? `&pageToken=${page}` : ""}`);
        accounts.push(...(r.accounts ?? []));
        page = r.nextPageToken ?? "";
      } while (page && accounts.length < 100);
      const out: BusinessLocation[] = [];
      for (const a of accounts) {
        let next = "";
        do {
          const r = await get<{ locations?: LocationRaw[]; nextPageToken?: string }>(
            `${INFO}/${a.name}/locations?readMask=name,title,storefrontAddress,serviceArea,websiteUri&pageSize=100${next ? `&pageToken=${next}` : ""}`);
          for (const l of r.locations ?? [])
            out.push({ account: a.name, accountName: a.accountName ?? "", location: l.name, title: l.title ?? l.name, website: l.websiteUri ?? null, address: address(l.storefrontAddress) ?? (areas(l).slice(0, 3).join(", ") || null) });
          next = r.nextPageToken ?? "";
        } while (next && out.length < 500);
      }
      return out;
    },

    async snapshot(account, location, today) {
      const errors: string[] = [];
      const part = async <T>(name: string, fn: () => Promise<T>): Promise<T | null> => {
        try { return await fn(); } catch (e) {
          if (e instanceof GoogleError && e.status === 401) throw e;
          errors.push(`${name}: ${(e as Error).message.slice(0, 160)}`);
          return null;
        }
      };
      const month = today.slice(0, 7);
      const inMonth = (t?: string) => !!t && t.slice(0, 7) === month;
      const v4 = `${V4}/${account}/${location}`;
      const [info, voice, media, posts, reviews, actions, perf] = await Promise.all([
        part("details", () => get<LocationRaw>(`${INFO}/${location}?readMask=name,title,phoneNumbers,categories,storefrontAddress,serviceArea,websiteUri,regularHours,serviceItems,profile,metadata`)),
        part("verification", () => get<{ hasVoiceOfMerchant?: boolean }>(`${VERIFY}/${location}/VoiceOfMerchantState`)),
        part("photos", () => pages<{ createTime?: string; mediaFormat?: string }>(get, `${v4}/media?pageSize=100`, "mediaItems", 5)),
        part("posts", () => pages<{ createTime?: string; state?: string }>(get, `${v4}/localPosts?pageSize=100`, "localPosts", 3)),
        part("reviews", () => readReviews(get, v4)),
        part("links", () => get<{ placeActionLinks?: { placeActionType?: string }[] }>(`${ACTIONS}/${location}/placeActionLinks`)),
        part("performance", () => readPerformance(get, location, today)),
      ]);
      const photos = media?.items.filter((m) => !m.mediaFormat || m.mediaFormat === "PHOTO") ?? null;
      const now = new Date(`${today}T12:00:00Z`).getTime();
      const waiting = reviews?.items.filter((r) => !r.reviewReply) ?? [];
      const profile: ProfileSnapshot = {
        month,
        title: info?.title ?? null,
        phone: info?.phoneNumbers?.primaryPhone ?? null,
        websiteUri: info?.websiteUri ?? null,
        description: info?.profile?.description ?? null,
        primaryCategory: info?.categories?.primaryCategory?.displayName ?? null,
        address: info ? address(info.storefrontAddress) : null,
        serviceArea: info ? areas(info) : null,
        hours: info ? hoursText(info.regularHours?.periods) : null,
        services: info ? (info.serviceItems?.length ?? 0) : null,
        verified: voice?.hasVoiceOfMerchant ?? info?.metadata?.hasVoiceOfMerchant ?? null,
        photos: photos ? (media!.total ?? photos.length) : null,
        photosThisMonth: photos ? photos.filter((m) => inMonth(m.createTime)).length : null,
        postDays: posts ? posts.items.filter((p) => inMonth(p.createTime) && p.state !== "REJECTED").map((p) => Number(p.createTime!.slice(8, 10))) : null,
        actionLinks: actions ? [...new Set((actions.placeActionLinks ?? []).map((a) => a.placeActionType ?? "LINK"))] : null,
        reviews: reviews ? {
          total: reviews.total ?? reviews.items.length,
          rating: reviews.rating,
          waiting: waiting.length,
          waitingOver2Days: waiting.filter((r) => r.createTime && now - new Date(r.createTime).getTime() > 2 * 86_400_000).length,
          waitingThisMonth: waiting.filter((r) => inMonth(r.createTime)).length,
        } : null,
        mapsUri: info?.metadata?.mapsUri ?? null,
        errors,
      };
      return { profile, performance: perf ?? null };
    },
  };
}

async function pages<T>(get: Get, url: string, key: string, max: number) {
  const items: T[] = [];
  let total: number | null = null, next = "";
  for (let i = 0; i < max; i++) {
    const r = await get<Record<string, unknown>>(`${url}${next ? `&pageToken=${next}` : ""}`);
    items.push(...((r[key] as T[] | undefined) ?? []));
    if (typeof r.totalMediaItemCount === "number") total = r.totalMediaItemCount;
    next = (r.nextPageToken as string | undefined) ?? "";
    if (!next) break;
  }
  return { items, total };
}

async function readReviews(get: Get, v4: string) {
  type Review = { createTime?: string; reviewReply?: unknown };
  const items: Review[] = [];
  let total: number | null = null, rating: number | null = null, next = "";
  for (let i = 0; i < 10; i++) {
    const r = await get<{ reviews?: Review[]; averageRating?: number; totalReviewCount?: number; nextPageToken?: string }>(
      `${v4}/reviews?pageSize=50&orderBy=updateTime%20desc${next ? `&pageToken=${next}` : ""}`);
    items.push(...(r.reviews ?? []));
    total = r.totalReviewCount ?? total;
    rating = r.averageRating ?? rating;
    next = r.nextPageToken ?? "";
    if (!next) break;
  }
  return { items, total, rating };
}

const VIEWS = ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"];
type Series = { dailyMetric?: string; timeSeries?: { datedValues?: { date?: { year: number; month: number; day: number }; value?: string }[] } };

/**
 * Views, calls and website clicks: this month so far against the same days of last month. Google's numbers come a
 * few days late, so both months stop at the last day Google has for this month.
 */
async function readPerformance(get: Get, location: string, today: string): Promise<Performance> {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const prev = new Date(Date.UTC(y, m - 2, 1));
  const q = new URLSearchParams();
  for (const metric of [...VIEWS, "CALL_CLICKS", "WEBSITE_CLICKS"]) q.append("dailyMetrics", metric);
  q.set("dailyRange.start_date.year", String(prev.getUTCFullYear()));
  q.set("dailyRange.start_date.month", String(prev.getUTCMonth() + 1));
  q.set("dailyRange.start_date.day", "1");
  q.set("dailyRange.end_date.year", String(y));
  q.set("dailyRange.end_date.month", String(m));
  q.set("dailyRange.end_date.day", String(d));
  const r = await get<{ multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: Series[] }[] }>(`${PERF}/${location}:fetchMultiDailyMetricsTimeSeries?${q}`);
  return sumPerformance((r.multiDailyMetricTimeSeries ?? []).flatMap((g) => g.dailyMetricTimeSeries ?? []), y, m);
}

/** Exported for the test. A day without a value is a day Google has not counted yet. */
export function sumPerformance(series: Series[], year: number, month: number): Performance {
  let last = 0;
  for (const s of series) for (const v of s.timeSeries?.datedValues ?? [])
    if (v.date?.year === year && v.date.month === month && v.value !== undefined) last = Math.max(last, v.date.day);
  if (!last) return null;
  const out = { views: [0, 0] as [number, number], calls: [0, 0] as [number, number], siteClicks: [0, 0] as [number, number] };
  for (const s of series) {
    const key = VIEWS.includes(s.dailyMetric ?? "") ? "views" : s.dailyMetric === "CALL_CLICKS" ? "calls" : s.dailyMetric === "WEBSITE_CLICKS" ? "siteClicks" : null;
    if (!key) continue;
    for (const v of s.timeSeries?.datedValues ?? []) {
      if (!v.date || v.date.day > last) continue;
      out[key][v.date.month === month && v.date.year === year ? 0 : 1] += Number(v.value ?? 0) || 0;
    }
  }
  return { ...out, lastDay: `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}` };
}
