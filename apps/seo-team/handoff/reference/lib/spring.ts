/** Critically damped spring for a whole chart line. Starts from the value on screen and keeps its speed. */
export type SpringState = { x: number[]; v: number[] };

export function stepSpring(s: SpringState, goal: number[], dtSeconds: number, response = 0.36): boolean {
  const k = (2 * Math.PI) / response;
  const dt = Math.max(0, Math.min(0.032, dtSeconds)) / 4;
  let far = 0;
  for (let n = 0; n < 4; n++) {
    for (let i = 0; i < goal.length; i++) {
      s.v[i] += (k * k * (goal[i] - s.x[i]) - 2 * k * s.v[i]) * dt;
      s.x[i] += s.v[i] * dt;
    }
  }
  for (let i = 0; i < goal.length; i++) far = Math.max(far, Math.abs(goal[i] - s.x[i]) + Math.abs(s.v[i]) / 20);
  return far < 0.002; // true when it has settled
}
