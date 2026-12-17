/** One line per event. Messages are built from our own words and Google's error text, never from a token or cookie. */
const SECRET = /(ya29\.[\w.-]+|1\/\/[\w.-]+|Bearer\s+\S+|sk-ant-[\w-]+|https:\/\/discord(app)?\.com\/api\/webhooks\/\S+|gh[pousr]_\w+)/g;

export function log(level: "info" | "warn" | "error", message: string) {
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${message.replace(SECRET, "[hidden]")}`;
  (level === "error" ? console.error : console.log)(line);
}
