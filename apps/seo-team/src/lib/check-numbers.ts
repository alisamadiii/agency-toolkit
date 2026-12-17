/** Stops made-up numbers: every number in Claude's text must be in the data we sent it. */
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const clean = (s: string) => String(+s.replace(/,/g, ""));

export function numbersIn(value: unknown): Set<string> {
  return new Set((JSON.stringify(value).match(NUMBER) ?? []).map(clean));
}
export function unknownNumbers(text: string, data: unknown): string[] {
  const known = numbersIn(data);
  return [...new Set((text.match(NUMBER) ?? []).map(clean))].filter((n) => !known.has(n));
}
