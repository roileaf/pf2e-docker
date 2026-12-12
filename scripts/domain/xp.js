// Experience for the party: what an award comes to, and the milestone way of going up a level.

/** The awards the GM picks from, trivial to extreme. */
export const XP_PRESETS = [["trivial", 10], ["low", 20], ["moderate", 40], ["severe", 80], ["extreme", 120]];

export const MAX_LEVEL = 20;

/** What the award starts at with nothing else to go by. */
export const DEFAULT_AWARD = 40;

/**
 * When a fight ends: the amount the award opens with (the encounter's XP, else the moderate award), or null when it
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

/** Milestones: each ticked member up a level, none past the last. `rows`: { id, level, picked }. */
export function levelUps(rows) {
  return rows.filter((row) => row.picked && row.level < MAX_LEVEL).map((row) => ({ id: row.id, level: row.level + 1 }));
}
