// DCs by level (GM Core), as the system's own check prompt has them.

/** From level 0. */
const LEVEL_DCS = [14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];
export const MAX_DC_LEVEL = LEVEL_DCS.length - 1;

/** How much easier or harder: [slug, change], by the system's slugs. */
export const DC_STEPS = Object.freeze([["incredibly-easy", -10], ["very-easy", -5], ["easy", -2], ["normal", 0], ["hard", 2], ["very-hard", 5], ["incredibly-hard", 10]]);

/** The rarity each harder step stands for (Table 10-6), drawn in the system's rarity color. */
export const DC_STEP_RARITY = Object.freeze({ hard: "uncommon", "very-hard": "rare", "incredibly-hard": "unique" });

/** `pwol`: the world plays with proficiency without level, so the DCs don't have it either. */
export function levelDC(level, { step = "normal", pwol = false } = {}) {
  const change = DC_STEPS.find(([slug]) => slug === step)?.[1] ?? 0;
  return LEVEL_DCS[level] - (pwol ? level : 0) + change;
}

/** The party's level, or its members' average when there is no party actor. */
export function partyLevel(party, members) {
  if (Number.isFinite(party?.level)) return party.level;
  const levels = members.map((actor) => actor.level).filter(Number.isFinite);
  return levels.length ? Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length) : null;
}
