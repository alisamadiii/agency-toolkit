import sharp from "sharp";
import { fetchOnDomain } from "./safe-fetch";

/**
 * The picture Search Console shows is the site's favicon, and the API does not return it.
 * Order: apple-touch-icon, then the largest icon, then /favicon.ico. PNG at 128. Nothing under 32.
 */
export function iconCandidates(html: string, base: URL): string[] {
  const links: { href: string; apple: boolean; size: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((v) => v !== undefined);
    const rel = (attr("rel") ?? "").toLowerCase().split(/\s+/);
    const href = attr("href");
    if (!href || !(rel.includes("icon") || rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed"))) continue;
    const sizes = (attr("sizes") ?? "").toLowerCase();
    const size = sizes === "any" || /\.svg(\?|$)/i.test(href) ? 1000 : Math.max(0, ...sizes.split(/\s+/).map((s) => Number(s.split("x")[0]) || 0));
    try { links.push({ href: new URL(href, base).href, apple: rel.some((r) => r.startsWith("apple-touch-icon")), size }); } catch {}
  }
  links.sort((a, b) => Number(b.apple) - Number(a.apple) || b.size - a.size);
  return [...new Set([...links.map((l) => l.href), new URL("/favicon.ico", base).href])];
}

/** Picks the largest picture inside a .ico file. Only PNG entries are used; old bitmap entries are skipped. */
export function largestIcoPng(buf: Buffer): Buffer | null {
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  let best: { size: number; data: Buffer } | null = null;
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16;
    if (at + 16 > buf.length) break;
    const w = buf[at] || 256, len = buf.readUInt32LE(at + 8), off = buf.readUInt32LE(at + 12);
    const data = buf.subarray(off, off + len);
    if (data.length === len && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && (!best || w > best.size))
      best = { size: w, data };
  }
  return best?.data ?? null;
}

/** Any picture to a clean 128 PNG. SVG is drawn to pixels, so no script survives. */
export async function toLogoPng(input: Buffer): Promise<Buffer | null> {
  const ico = largestIcoPng(input);
  const source = ico ?? input;
  try {
    const meta = await sharp(source, { limitInputPixels: 4096 * 4096 }).metadata();
    const isSvg = meta.format === "svg";
    if (!isSvg && Math.min(meta.width ?? 0, meta.height ?? 0) < 32) return null;
    return await sharp(source, { density: isSvg ? 300 : undefined }).resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  } catch {
    return null;
  }
}

export async function findLogo(domain: string): Promise<Buffer | null> {
  const home = await fetchOnDomain(`https://${domain}/`, domain);
  const candidates = home.type.includes("html") ? iconCandidates(home.body.toString("utf8"), home.url) : [new URL("/favicon.ico", home.url).href];
  for (const c of candidates.slice(0, 6)) {
    try {
      const file = await fetchOnDomain(c, domain);
      if (file.status !== 200) continue;
      const png = await toLogoPng(file.body);
      if (png) return png;
    } catch {}
  }
  return null;
}
