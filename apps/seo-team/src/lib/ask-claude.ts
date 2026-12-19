import { readFile } from "node:fs/promises";

/** `web`: the Business tab's competitor check. Not available through the API call yet, so it stays hidden. */
type Ask = {
  systemFile: string; schemaFile: string; data: unknown;
  model?: string; timeoutMs?: number; maxTokens?: number; web?: boolean;
  fetchImpl?: typeof fetch; // tests only
};

const URL = "https://api.anthropic.com/v1/messages";

/** Size limits the API's structured output does not take. They move into the description; the caller's Ajv check still holds them. */
const LIMITS: Record<string, string> = { minItems: "at least {} items", maxItems: "at most {} items", minLength: "at least {} characters", maxLength: "at most {} characters", minimum: "at least {}", maximum: "at most {}" };

/** The schema as the API takes it: limits become words, and every object is closed. */
export function apiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(apiSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  const words: string[] = [];
  for (const [k, v] of Object.entries(node)) {
    const keepMinItems = k === "minItems" && (v === 0 || v === 1);
    if (k in LIMITS && !keepMinItems) words.push(LIMITS[k]!.replace("{}", String(v)));
    else out[k] = k === "properties" ? Object.fromEntries(Object.entries(v as object).map(([p, x]) => [p, apiSchema(x)])) : apiSchema(v);
  }
  if (words.length) out.description = [out.description, `Use ${words.join(", ")}.`].filter(Boolean).join(" ");
  if (out.type === "object") out.additionalProperties = false;
  return out;
}
export const DEFAULT_MODEL = "claude-sonnet-5-5";

/**
 * One Claude call through the API: data in, checked JSON out.
 * - Structured output: the API holds the answer to the schema file. Claude has no tools.
 * - Only the data we pass is sent. The key goes in the header and never into a message or an error.
 */
export async function askClaude<T>({ systemFile, schemaFile, data, model, timeoutMs = 300_000, maxTokens = 8192, web = false, fetchImpl = fetch }: Ask): Promise<T> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is missing");
  if (web) throw new Error("Web search is not available");
  const [system, schema] = await Promise.all([readFile(systemFile, "utf8"), readFile(schemaFile, "utf8").then((s) => JSON.parse(s))]);
  const res = await fetchImpl(URL, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: model ?? process.env.CLAUDE_MODEL ?? DEFAULT_MODEL,
      max_tokens: maxTokens,
      system,
      output_config: { format: { type: "json_schema", schema: apiSchema(schema) } },
      messages: [{ role: "user", content: `Read the JSON below and answer in the given format only.\n\n${JSON.stringify(data)}` }],
    }),
  });
  const reply = (await res.json().catch(() => ({}))) as { error?: { type?: string; message?: string }; content?: { type: string; text?: string }[]; stop_reason?: string };
  if (!res.ok) {
    // "rate limit" and "quota" make the worker treat it as a usage limit and stop for the day.
    const what = res.status === 429 ? "rate limit" : /credit balance/i.test(reply.error?.message ?? "") ? "quota" : reply.error?.type ?? "error";
    throw new Error(`Claude API ${res.status} ${what}: ${(reply.error?.message ?? "").replaceAll(key, "[key]").slice(0, 400)}`);
  }
  if (reply.stop_reason === "max_tokens") throw new Error("Claude gave no usable answer (it ran out of room)");
  const text = reply.content?.find((c) => c.type === "text")?.text;
  try {
    if (text) return JSON.parse(text) as T;
  } catch { /* falls through */ }
  throw new Error(`Claude gave no usable answer (${reply.stop_reason ?? "no reason"})`);
}
