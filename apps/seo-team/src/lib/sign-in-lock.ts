export const MAX_TRIES = 5;
export const WINDOW_MS = 15 * 60_000;
export const LOCK_MS = 15 * 60_000;

/**
 * 5 wrong tries within 15 minutes lock sign-in for 15 minutes after the fifth.
 * `fails` are the wrong tries since the last right one. Returns when sign-in opens again, or null.
 */
export function lockedUntil(fails: Date[], now: Date): Date | null {
  const t = fails.map((d) => d.getTime()).sort((a, b) => a - b);
  for (let i = t.length - 1; i >= MAX_TRIES - 1; i--) {
    if (t[i] - t[i - MAX_TRIES + 1] <= WINDOW_MS && now.getTime() < t[i] + LOCK_MS) return new Date(t[i] + LOCK_MS);
  }
  return null;
}
