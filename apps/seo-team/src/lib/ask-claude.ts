import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** `web`: the one exception to "no tools", for the Business tab's competitor check only (BUILD_SPEC 7c). Off unless the owner turns it on. */
type Ask = { systemFile: string; schemaFile: string; data: unknown; model?: string; timeoutMs?: number; bin?: string; web?: boolean };

/**
 * One unattended Claude run: data in through stdin, checked JSON out.
 * - No --bare: bare mode ignores CLAUDE_CODE_OAUTH_TOKEN, so the plan login would fail.
 * - An empty folder and no tools: nothing to read, run or change.
 * - A clean environment: Claude never sees the Google, database or Discord secrets.
 */
export async function askClaude<T>({ systemFile, schemaFile, data, model, timeoutMs = 300_000, bin = "claude", web = false }: Ask): Promise<T> {
  const token = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  if (!token) throw new Error("CLAUDE_CODE_OAUTH_TOKEN is missing");
  const cwd = await mkdtemp(join(tmpdir(), "claude-"));
  try {
    const args = [
      "-p", "Read the JSON on stdin and answer with the structured output only.",
      "--system-prompt-file", systemFile,
      "--output-format", "json",
      "--json-schema", JSON.stringify(JSON.parse(await readFile(schemaFile, "utf8"))),
      "--tools", web ? "WebSearch,WebFetch" : "",
      "--strict-mcp-config",
      "--setting-sources", "user",
      "--permission-prompts", "none",
      "--no-session-persistence",
      ...(model ? ["--model", model] : []),
    ];
    const env = { PATH: process.env.PATH, HOME: cwd, CLAUDE_CODE_OAUTH_TOKEN: token } as unknown as NodeJS.ProcessEnv; // type only: Next makes NODE_ENV required
    const { code, out, err } = await new Promise<{ code: number | null; out: string; err: string }>((done, fail) => {
      const child = spawn(bin, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], timeout: timeoutMs });
      let out = "", err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.stdin.on("error", () => {}); // it may exit before reading everything
      child.on("error", fail);
      child.on("close", (code) => done({ code, out, err }));
      child.stdin.end(JSON.stringify(data));
    });
    // Some failures, such as a bad login, arrive on stdout, so report both.
    if (code !== 0) throw new Error(`Claude stopped with code ${code}: ${(err || out).slice(0, 400)}`);
    const reply = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: T };
    if (reply.is_error || reply.structured_output === undefined)
      throw new Error(`Claude gave no usable answer: ${String(reply.result).slice(0, 400)}`);
    return reply.structured_output;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
