/**
 * The only place that talks to Google. Scopes: webmasters (read, plus sitemap submission, at the owner's request)
 * and analytics.readonly. Nothing here deletes or changes a property.
 * Errors carry Google's message and the HTTP status, never a token.
 */
export type GscRow = { keys: string[]; clicks: number; impressions: number; position: number };
export type GaReport = { dimensionHeaders?: { name: string }[]; metricHeaders?: { name: string }[]; rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[] };

export interface Google {
  searchConsoleSites(): Promise<{ siteUrl: string; permissionLevel: string }[]>;
  analyticsProperties(): Promise<{ property: string; displayName: string; account: string; urls: string[] }[]>;
  gscQuery(site: string, body: { startDate: string; endDate: string; dimensions: string[]; rowLimit?: number }): Promise<GscRow[]>;
  gaReport(property: string, body: object): Promise<GaReport>;
  gaHasKeyEvents(property: string): Promise<boolean>;
  listSitemaps(site: string): Promise<SitemapInfo[]>;
  submitSitemap(site: string, feed: string): Promise<void>;
}

export type SitemapInfo = { path: string; lastSubmitted: string | null; lastDownloaded: string | null; pending: boolean; errors: number; warnings: number; pages: number | null };

export class GoogleError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Creds = { clientId: string; clientSecret: string; refreshToken: string };

export function googleFromEnv(env = process.env): Google {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_REFRESH_TOKEN: refreshToken } = env;
  if (!clientId || !clientSecret || !refreshToken) throw new GoogleError("Google is not connected: set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN on the worker", 0);
  return new GoogleApi({ clientId, clientSecret, refreshToken });
}

class GoogleApi implements Google {
  private token: { value: string; until: number } | null = null;
  constructor(private creds: Creds, private timeoutMs = 60_000) {}

  private async accessToken() {
    if (this.token && Date.now() < this.token.until) return this.token.value;
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", client_id: this.creds.clientId, client_secret: this.creds.clientSecret, refresh_token: this.creds.refreshToken }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    if (!res.ok || !body.access_token) throw new GoogleError(`Google sign-in failed: ${body.error ?? res.status}${body.error_description ? ` (${body.error_description})` : ""}`, res.status);
    this.token = { value: body.access_token, until: Date.now() + ((body.expires_in ?? 3600) - 120) * 1000 };
    return this.token.value;
  }

  private async call<T>(url: string, init: { method?: string; body?: unknown } = {}, attempt = 0): Promise<T> {
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: { authorization: `Bearer ${await this.accessToken()}`, ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      return this.call(url, init, attempt + 1);
    }
    const text = await res.text();
    if (!res.ok) {
      let message = text.slice(0, 300);
      try { message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message; } catch {}
      throw new GoogleError(`Google ${res.status}: ${message}`, res.status);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  async searchConsoleSites() {
    const r = await this.call<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>("https://www.googleapis.com/webmasters/v3/sites");
    return (r.siteEntry ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser");
  }

  async analyticsProperties() {
    const out: { property: string; displayName: string; account: string; urls: string[] }[] = [];
    let pageToken = "";
    do {
      const r = await this.call<{ accountSummaries?: { displayName: string; propertySummaries?: { property: string; displayName: string }[] }[]; nextPageToken?: string }>(
        `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      );
      for (const a of r.accountSummaries ?? [])
        for (const p of a.propertySummaries ?? []) out.push({ property: p.property, displayName: p.displayName, account: a.displayName, urls: [] });
      pageToken = r.nextPageToken ?? "";
    } while (pageToken);
    for (const p of out) {
      const s = await this.call<{ dataStreams?: { type: string; webStreamData?: { defaultUri?: string } }[] }>(`https://analyticsadmin.googleapis.com/v1beta/${p.property}/dataStreams?pageSize=50`);
      p.urls = (s.dataStreams ?? []).map((d) => d.webStreamData?.defaultUri).filter((u): u is string => !!u);
    }
    return out;
  }

  async gscQuery(site: string, body: { startDate: string; endDate: string; dimensions: string[]; rowLimit?: number }) {
    const r = await this.call<{ rows?: GscRow[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
      method: "POST",
      body: { type: "web", dataState: "final", rowLimit: 25_000, ...body },
    });
    return r.rows ?? [];
  }

  gaReport(property: string, body: object) {
    return this.call<GaReport>(`https://analyticsdata.googleapis.com/v1beta/${property}:runReport`, { method: "POST", body });
  }

  async listSitemaps(site: string) {
    const r = await this.call<{ sitemap?: { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string; warnings?: string; contents?: { type: string; submitted?: string }[] }[] }>(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`,
    );
    return (r.sitemap ?? []).map((m) => ({
      path: m.path, lastSubmitted: m.lastSubmitted ?? null, lastDownloaded: m.lastDownloaded ?? null, pending: !!m.isPending,
      errors: Number(m.errors ?? 0), warnings: Number(m.warnings ?? 0),
      pages: m.contents?.find((c) => c.type === "web")?.submitted ? Number(m.contents.find((c) => c.type === "web")!.submitted) : null,
    }));
  }

  /** Needs the full webmasters scope. A read-only login gets 403 "insufficient permissions". */
  async submitSitemap(site: string, feed: string) {
    await this.call(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(feed)}`, { method: "PUT" });
  }

  async gaHasKeyEvents(property: string) {
    const r = await this.call<{ keyEvents?: unknown[] }>(`https://analyticsadmin.googleapis.com/v1beta/${property}/keyEvents?pageSize=1`);
    return (r.keyEvents ?? []).length > 0;
  }
}
