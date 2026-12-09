// Grades a creature statistic against the GM Core building tables (Terrible…Extreme). Pure: takes the tables.
export const SCALE_KEYS = Object.freeze(["Terrible", "Low", "Moderate", "High", "Extreme"]);

// On a tie, the grade nearer Moderate wins: +14 between High +15 and Moderate +13 counts as Moderate.
const middleness = (key) => (key === "Moderate" ? 2 : key === "Low" || key === "High" ? 1 : 0);

/** @returns {{key: string, ref: number, delta: number} | null} */
export function gradeStat(table, level, value) {
  if (!table || !Number.isFinite(value)) return null;
  const row = table[Math.max(-1, Math.min(24, Math.trunc(level ?? 0)))];
  if (!row) return null;
  let best = null;
  for (const key of SCALE_KEYS) {
    const ref = row[key];
    if (!Number.isFinite(ref)) continue;
    const diff = Math.abs(value - ref);
    if (!best || diff < best.diff || (diff === best.diff && middleness(key) > middleness(best.key))) best = { key, ref, diff };
  }
  return best && { key: best.key, ref: best.ref, delta: value - best.ref };
}
