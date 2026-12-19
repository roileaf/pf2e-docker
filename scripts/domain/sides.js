// Whose side a creature is on, and how strong: the GM's quick switches beside a monster's stats.

/** PF2e's alliances, in the order a click steps through them. Null is neutral. */
const ALLIANCES = ["opposition", null, "party"];
/** PF2e's NPC adjustments: none, elite, weak. */
const ADJUSTMENTS = [null, "elite", "weak"];

const step = (list, now, back) => {
  const at = Math.max(0, list.indexOf(now ?? null));
  return list[(at + (back ? list.length - 1 : 1)) % list.length];
};

/** The alliance after `now`, or before it with `back`. */
export const nextAlliance = (now, back = false) => step(ALLIANCES, now, back);
/** The adjustment after `now`, or before it with `back`. */
export const nextAdjustment = (now, back = false) => step(ADJUSTMENTS, now, back);

/** A name for an alliance, neutral included: "party", "neutral" or "opposition". */
export const allianceKey = (alliance) => (alliance === "party" || alliance === "opposition" ? alliance : "neutral");
/** A name for an adjustment: "elite", "weak" or "normal". */
export const adjustmentKey = (adjustment) => (adjustment === "elite" || adjustment === "weak" ? adjustment : "normal");

/** The token disposition that goes with an alliance: friendly, neutral or hostile. */
export const dispositionFor = (alliance) => ({ party: 1, opposition: -1 })[alliance] ?? 0;
