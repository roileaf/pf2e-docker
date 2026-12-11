// How long something still lasts, in one number and its unit.
const ROUND = 6;
const UNITS = [["Minute", 60], ["Hour", 3600], ["Day", 86400]];

/**
 * { n, unit, last } for the seconds left, rounded up; null for what doesn't run out by itself. In a fight the last
 * minute counts in rounds, and `last` marks the final one.
 */
export function timeLeft(seconds, fighting = false) {
  if (!Number.isFinite(seconds)) return null;
  if (fighting && seconds <= 60) {
    const n = Math.max(1, Math.ceil(seconds / ROUND));
    return { n, unit: "Round", last: n === 1 };
  }
  const [unit, size] = UNITS.findLast(([, length]) => seconds > length - ROUND) ?? UNITS[0];
  return { n: Math.max(1, Math.ceil(seconds / size)), unit, last: false };
}
