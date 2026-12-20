import { lookup } from "node:dns";
import { Agent, fetch } from "undici";
import { isPrivateAddress, onDomain } from "@/lib/safe-url";

export const USER_AGENT = "SEO-Team/1.0 (private site check for the site owner)";
const MAX_BYTES = 3_000_000;

/** Resolves names itself and refuses private addresses, so a redirect or DNS trick cannot reach the server's own network. */
const agent = new Agent({
  connections: 2, // be polite: 2 requests at a time per site
  connect: {
    lookup(host, opts, cb) {
      lookup(host, { ...opts, all: true }, (err, addresses) => {
        if (err) return cb(err, "", 4);
        const list = (Array.isArray(addresses) ? addresses : []) as { address: string; family: number }[];
        const bad = list.find((a) => isPrivateAddress(a.address));
        if (!list.length || bad) return cb(new Error(`Refused private address for ${host}`), "", 4);
        if ((opts as { all?: boolean }).all) return (cb as unknown as (e: null, a: typeof list) => void)(null, list);
        cb(null, list[0].address, list[0].family);
      });
    },
  },
});

/** GET a page or file on the client's own domain (or any public address when `domain` is null). Follows up to 5 redirects, each checked again. */
export async function fetchOnDomain(start: string, domain: string | null, timeoutMs = 10_000) {
  let url = new URL(start);
  for (let hop = 0; hop <= 5; hop++) {
    if (!/^https?:$/.test(url.protocol)) throw new Error("Not a web address");
    if (domain !== null && !onDomain(url, domain)) throw new Error(`Left the client's domain: ${url.hostname}`);
    const res = await fetch(url, { dispatcher: agent, redirect: "manual", headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) { await res.body?.cancel(); throw new Error("Too large"); }
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > MAX_BYTES) throw new Error("Too large");
    return { url, status: res.status, type: res.headers.get("content-type") ?? "", robots: res.headers.get("x-robots-tag") ?? "", body };
  }
  throw new Error("Too many redirects");
}
