// Action costs in the characters the system's "Pathfinder2eActions" font draws as glyphs.
// Mirrors the PF2e system's getActionGlyph so costs look the same as on sheets and chat cards.
const GLYPHS = Object.freeze({
  0: "F",
  free: "F",
  1: "1",
  2: "2",
  3: "3",
  "1 or 2": "1/2",
  "1 to 3": "1–3",
  "2 or 3": "2/3",
  "2 rounds": "3,3",
  reaction: "R",
});

/** Glyph text for a cost: a number, a string such as "1 to 3" or "reaction", or { type, value }. */
export function actionGlyph(cost) {
  if (!cost && cost !== 0) return "";
  const key = typeof cost === "object" ? (cost.type === "action" ? cost.value : cost.type) : cost;
  return GLYPHS[String(key ?? "").toLowerCase().trim()] ?? "";
}

/** The cost of an action item (feat or action): { type, value } or null for passives. */
export function itemCost(item) {
  const system = item?.system ?? {};
  const type = system.actionType?.value;
  if (!type || type === "passive") return null;
  if (type === "action") return { type, value: Number(system.actions?.value) || 1 };
  return { type, value: null };
}

/** The cost of a spell, read from its casting time ("1", "2", "1 to 3", "reaction", "free", "10 minutes"). */
export function spellCost(spell) {
  const value = String(spell?.system?.time?.value ?? "").toLowerCase().trim();
  if (!value) return null;
  if (/^[123]$/.test(value)) return { type: "action", value: Number(value) };
  if (value === "reaction" || value === "free") return { type: value, value: null };
  if (GLYPHS[value]) return { type: "action", value };
  return null;
}

/** What using a consumable costs: casting the spell in a scroll or wand, one action for anything else. */
export const consumableCost = (item) => (item?.embeddedSpell ? spellCost(item.embeddedSpell) : { type: "action", value: 1 });

/** The glyph for using a consumable. One that isn't identified doesn't show what spell is in it. */
export const consumableGlyph = (item) => actionGlyph(item?.isIdentified === false ? 1 : consumableCost(item));

/**
 * What a cost takes from the turn: { actions, reaction }.
 * Variable costs ("1 to 3") spend their lowest number; the player can adjust by hand.
 */
export function costSpend(cost) {
  if (!cost) return { actions: 0, reaction: false };
  if (cost.type === "reaction") return { actions: 0, reaction: true };
  if (cost.type === "free") return { actions: 0, reaction: false };
  if (typeof cost.value === "number") return { actions: Math.max(0, Math.min(3, cost.value)), reaction: false };
  const first = Number(String(cost.value ?? "").match(/\d/)?.[0]);
  return { actions: Number.isFinite(first) ? first : 0, reaction: false };
}
