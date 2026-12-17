/** A signed cookie that says "the owner signed in" until it expires. Web Crypto, so it also runs in the proxy. */
export const SESSION_COOKIE = "seo_team_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) => Buffer.from(buf).toString("base64url");

async function key(secret: string) {
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function makeSession(secret: string, now = Date.now()): Promise<{ value: string; expires: Date }> {
  const exp = now + SESSION_DAYS * 86_400_000;
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(`v1.${exp}`));
  return { value: `v1.${exp}.${b64url(sig)}`, expires: new Date(exp) };
}

export async function readSession(secret: string, value: string | undefined, now = Date.now()): Promise<boolean> {
  if (!value) return false;
  const [v, exp, sig] = value.split(".");
  if (v !== "v1" || !exp || !sig || !/^\d+$/.test(exp) || +exp <= now) return false;
  try {
    return await crypto.subtle.verify("HMAC", await key(secret), Buffer.from(sig, "base64url"), enc.encode(`v1.${exp}`));
  } catch {
    return false;
  }
}
