/**
 * A made-up Google for the collector tests only. The app never uses it: `fakeGoogle()` refuses to run in production.
 * Numbers are deterministic per site and day, so two runs give the same answers.
 */
import { shiftDay } from "@/lib/dates";
import { GoogleError, type GaReport, type Google, type GscRow } from "./api";

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 2 ** 32; };
const days = (start: string, end: string) => { const out: string[] = []; for (let d = start; d <= end; d = shiftDay(d, 1)) out.push(d); return out; };

export type FakeSite = { domain: string; gsc?: "domain" | "prefix"; ga?: { id: string; name: string; keyEvents: boolean }; broken?: boolean; size?: number };

export function fakeGoogle(sites: FakeSite[], lastDay: string): Google {
  if (process.env.NODE_ENV === "production") throw new Error("The made-up Google is for tests and development only");
  const bySc = new Map(sites.filter((s) => s.gsc).map((s) => [s.gsc === "domain" ? `sc-domain:${s.domain}` : `https://www.${s.domain}/`, s]));
  const byGa = new Map(sites.filter((s) => s.ga).map((s) => [s.ga!.id, s]));
  const day = (s: FakeSite, d: string) => {
    const size = s.size ?? 10, r = hash(s.domain + d);
    const impressions = Math.round(size * 30 * (0.7 + r * 0.6));
    return { clicks: Math.round(impressions * (0.02 + hash(d + s.domain) * 0.04)), impressions, position: +(6 + hash(d) * 10).toFixed(2), visitors: Math.round(size * 2.5 * (0.6 + r)) };
  };
  const fail = (s: FakeSite) => { if (s.broken) throw new GoogleError("Google 403: User does not have sufficient permission for this property", 403); };

  return {
    async searchConsoleSites() { return [...bySc.keys()].map((siteUrl) => ({ siteUrl, permissionLevel: "siteOwner" })); },
    async analyticsProperties() { return [...byGa.values()].map((s) => ({ property: s.ga!.id, displayName: s.ga!.name, account: s.ga!.name, urls: [`https://www.${s.domain}`] })); },
    async gscQuery(site, body) {
      const s = bySc.get(site);
      if (!s) throw new GoogleError("Google 403: User does not have sufficient permission for site", 403);
      fail(s);
      const span = days(body.startDate, body.endDate < lastDay ? body.endDate : lastDay);
      const all = span.map((d) => ({ d, ...day(s, d) }));
      const dim = body.dimensions[0];
      if (dim === "date") return all.map((x): GscRow => ({ keys: [x.d], clicks: x.clicks, impressions: x.impressions, position: x.position }));
      const keys = {
        query: ["brand name", "service near me", "emergency service", "best service in town", "service prices", "open late", "reviews", "how much does service cost", "service company", "same day service", "weekend service", "cheap service"],
        page: ["/", "/services", "/contact", "/about", "/blog/how-to-choose", "/pricing"].map((p) => `https://www.${s.domain}${p}`),
        country: ["usa", "can", "gbr", "ind"],
        device: ["MOBILE", "DESKTOP", "TABLET"],
        searchAppearance: ["REVIEW_SNIPPET", "SITELINKS"],
      }[dim as "query"] ?? [];
      const clicks = all.reduce((t, x) => t + x.clicks, 0), impressions = all.reduce((t, x) => t + x.impressions, 0);
      // Like Google, the parts add up to less than the total: rare searches are hidden.
      return keys.map((k, i) => {
        const share = 0.6 / 2 ** (i + 1);
        return { keys: [k], clicks: Math.round(clicks * share), impressions: Math.round(impressions * share * 1.3), position: +(2 + i * 2.7 + hash(k)).toFixed(2) };
      }).slice(0, body.rowLimit ?? 1000);
    },
    async gaReport(property, body) {
      const s = byGa.get(property);
      if (!s) throw new GoogleError("Google 403: User does not have sufficient permissions for this property", 403);
      fail(s);
      const b = body as { dateRanges: { startDate: string; endDate: string }[]; dimensions?: { name: string }[]; metrics: { name: string }[] };
      const span = days(b.dateRanges[0].startDate, b.dateRanges[0].endDate).map((d) => ({ d, ...day(s, d) }));
      const leads = (v: number) => Math.round(v / 20);
      const metric = (visitors: number) => [{ value: String(visitors) }, ...(b.metrics.length > 1 ? [{ value: String(leads(visitors)) }] : [])];
      const dims = (b.dimensions ?? []).map((x) => x.name);
      let rows: GaReport["rows"];
      if (dims[0] === "date") rows = span.map((x) => ({ dimensionValues: [{ value: x.d.replace(/-/g, "") }], metricValues: metric(x.visitors) }));
      else if (dims.length === 0) rows = [{ metricValues: metric(Math.round(span.reduce((t, x) => t + x.visitors, 0) * 0.85)) }]; // people return: fewer than the sum of days
      else {
        const total = span.reduce((t, x) => t + x.visitors, 0);
        rows = [["google", "organic", "(organic)", 0.38], ["google", "organic", "maps", 0.2], ["(direct)", "(none)", "(not set)", 0.22], ["m.facebook.com", "referral", "(referral)", 0.12], ["bing", "organic", "(organic)", 0.04]]
          .map(([src, med, camp, share]) => ({ dimensionValues: [{ value: String(src) }, { value: String(med) }, { value: String(camp) }], metricValues: [{ value: String(Math.round(total * Number(share))) }] }));
      }
      return { rows };
    },
    async gaHasKeyEvents(property) { return !!byGa.get(property)?.ga?.keyEvents; },
    async listSitemaps() { return []; },
    async submitSitemap() {},
  };
}
