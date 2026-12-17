/**
 * How long the home page takes to show on a phone, from Google PageSpeed Insights. Real visitors' numbers
 * (the Chrome report) when Google has them, otherwise Google's own test. PAGESPEED_API_KEY is optional: without it
 * Google allows a few checks a day, enough for one morning check per client.
 */
export async function phoneSeconds(url: string, key = process.env.PAGESPEED_API_KEY): Promise<number | null> {
  const q = new URLSearchParams({ url, strategy: "mobile", category: "performance" });
  if (key) q.set("key", key);
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(90_000) });
  // A key Google refuses (not enabled, or limited to websites) should not cost the check: try once without it.
  if (res.status === 403 && key) return phoneSeconds(url, "");
  if (!res.ok) throw new Error(`PageSpeed ${res.status}${key ? "" : " without a key"}`);
  const r = (await res.json()) as {
    loadingExperience?: { metrics?: { LARGEST_CONTENTFUL_PAINT_MS?: { percentile?: number } } };
    lighthouseResult?: { audits?: { "largest-contentful-paint"?: { numericValue?: number } } };
  };
  const ms = r.loadingExperience?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? r.lighthouseResult?.audits?.["largest-contentful-paint"]?.numericValue;
  return typeof ms === "number" ? Math.round(ms / 100) / 10 : null;
}
