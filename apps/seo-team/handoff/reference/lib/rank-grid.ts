export type GridPoint = { x: number; y: number; lat: number; lng: number };
export type Tone = "top" | "middle" | "low";

const MILE_KM = 1.609344;
const KM_PER_DEGREE = 111.32;
/** Google Maps returned nothing for the shop in the results we asked for. */
export const NOT_FOUND = 21;

/** 25 points, 2 miles apart. x: west to east, y: north to south, 0,0 is the shop. */
export function gridPoints(lat: number, lng: number, stepMiles = 2): GridPoint[] {
  const dLat = (stepMiles * MILE_KM) / KM_PER_DEGREE;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const out: GridPoint[] = [];
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++)
      out.push({ x, y, lat: +(lat - y * dLat).toFixed(7), lng: +(lng + x * dLng).toFixed(7) });
  return out;
}

export const tone = (rank: number): Tone => (rank <= 3 ? "top" : rank <= 10 ? "middle" : "low");
export const rankLabel = (rank: number) => (rank > 20 ? "20+" : String(rank));
export const averageRank = (ranks: number[]) => +(ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(1);
export function countTones(ranks: number[]) {
  const n = { top: 0, middle: 0, low: 0 };
  for (const r of ranks) n[tone(r)]++;
  return n;
}
