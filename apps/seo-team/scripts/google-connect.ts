/**
 * Connect Google once, on your own computer. Opens Google's approval page with a loopback address and PKCE,
 * then saves the refresh token as GOOGLE_REFRESH_TOKEN in .env.local. Copy it from there to the worker in Coolify.
 *   Put GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local, then: pnpm google:connect
 *   Google Business Profile has its own token: pnpm google:connect --business (GOOGLE_BUSINESS_REFRESH_TOKEN)
 * The OAuth client must be type "Desktop app". The token is never printed, so it never ends up in a chat or a log.
 */
import { createHash, randomBytes } from "node:crypto";
import { exec } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

// webmasters (not .readonly) only so the owner can resubmit a sitemap from Scout. The app never deletes or changes a property.
// --business: a separate token for Google Business Profile. Its only scope, business.manage, could edit, so it is kept
// apart and the worker sends GET requests only with it (src/worker/google/business.ts).
const BUSINESS = process.argv.includes("--business");
const SCOPES = BUSINESS ? ["https://www.googleapis.com/auth/business.manage"] : ["https://www.googleapis.com/auth/webmasters", "https://www.googleapis.com/auth/analytics.readonly"];
const KEY = BUSINESS ? "GOOGLE_BUSINESS_REFRESH_TOKEN" : "GOOGLE_REFRESH_TOKEN";
const clientId = process.env.GOOGLE_CLIENT_ID, clientSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error("Add GOOGLE_CLIENT_ID=... and GOOGLE_CLIENT_SECRET=... to .env.local in this folder, then run this again.");
  process.exit(1);
}

const verifier = randomBytes(48).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const state = randomBytes(16).toString("base64url");

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname !== "/callback") return void res.writeHead(404).end();
  const done = (text: string) => res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end(text);
  if (url.searchParams.get("state") !== state) return done("State did not match. Run the command again.");
  const code = url.searchParams.get("code");
  if (!code) return done(`Google said: ${url.searchParams.get("error") ?? "no code"}`);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirectUri }),
  });
  const body = (await r.json()) as { refresh_token?: string; error?: string; scope?: string };
  if (!body.refresh_token) {
    done("No refresh token came back. Check the terminal.");
    console.error(`No refresh token: ${body.error ?? "Google returned none"}. Remove the app's access at myaccount.google.com/permissions and try again.`);
  } else {
    done("Connected. Go back to the terminal.");
    const file = ".env.local";
    const old = existsSync(file) ? readFileSync(file, "utf8") : "";
    const line = `${KEY}=${body.refresh_token}`;
    const re = new RegExp(`^${KEY}=.*$`, "m");
    writeFileSync(file, re.test(old) ? old.replace(re, () => line) : `${old.replace(/\n?$/, "\n")}${line}\n`, { mode: 0o600 });
    console.log(`\nConnected. The refresh token is saved in ${file} as ${KEY}.`);
    console.log("For Coolify, copy it from that file to the worker. Never paste it into a chat.");
    console.log(`Scopes: ${body.scope}`);
  }
  server.close();
});

let redirectUri = "";
server.listen(0, "127.0.0.1", () => {
  const { port } = server.address() as { port: number };
  redirectUri = `http://127.0.0.1:${port}/callback`;
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: SCOPES.join(" "),
    access_type: "offline", prompt: "consent", code_challenge: challenge, code_challenge_method: "S256", state,
  }).toString();
  console.log(`Open this in your browser (this window waits for Google's answer for 15 minutes):\n${auth}\n`);
  setTimeout(() => { console.error("Timed out. Run it again."); process.exit(1); }, 15 * 60_000).unref();
  if (!process.env.NO_OPEN) exec(`${process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open"} "${auth}"`);
});
