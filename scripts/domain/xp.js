// Experience for the party: what an award comes to, and the milestone way of going up a level.

/** The awards the GM picks from, PF2e's own: an encounter by its threat (for four), and an accomplishment. */
export const XP_PRESETS = [
  ["encounter", [["trivial", 40], ["low", 60], ["moderate", 80], ["severe", 120], ["extreme", 160]]],
  ["accomplishment", [["minor", 10], ["accModerate", 30], ["major", 80]]],
];

export const MAX_LEVEL = 20;

/** What the award starts at with nothing else to go by. */
export const DEFAULT_AWARD = 80;

/**
 * When a fight ends: the amount the award opens with (the encounter's XP, else a moderate encounter's), or null when it
 * stays shut: not asked for, not the GM, milestones, or a fight that never began.
 */
export function awardOnCombatEnd({ wanted, gm, mode, started, encounterXp }) {
  if (!wanted || !gm || mode !== "xp" || !started) return null;
  return Number(encounterXp) > 0 ? Number(encounterXp) : DEFAULT_AWARD;
}

/** A member's XP once `add` is given (never below none), and whether that reaches the next level. */
export function xpPreview(xp, max, add) {
  const value = Math.max(0, (Number(xp) || 0) + (Number(add) || 0));
  return { value, up: value >= (Number(max) || 1000) };
}

/** What to write: the members who get something, with their new XP. `rows`: { id, xp, add }. */
export function xpUpdates(rows) {
  return rows.filter((row) => Number.isFinite(row.add) && row.add !== 0).map((row) => ({ id: row.id, value: xpPreview(row.xp, Infinity, row.add).value }));
}

/** A hero point to everyone (`step` 1) or one taken back (-1), within each one's limit. `points`: { id, value, max }. */
export function heroChanges(points, step) {
  return points.map((p) => ({ id: p.id, value: Math.max(0, Math.min(p.max, p.value + step)) })).filter((p, i) => p.value !== points[i].value);
}

/** Milestones: each ticked member up a level, none past the last. `rows`: { id, level, picked }. */
export function levelUps(rows) {
  return rows.filter((row) => row.picked && row.level < MAX_LEVEL).map((row) => ({ id: row.id, level: row.level + 1 }));
}
