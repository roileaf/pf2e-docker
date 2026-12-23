// The Spells tab's own tabs, the ones on the PF2e sheet: the creature's spells, its rituals, and what it can cast from
// scrolls, wands and spell gems. Only those with something in them are there.
const VIEWS = [
  ["spells", (data) => (data.spells ?? []).filter((entry) => !entry.ritual)],
  ["rituals", (data) => (data.spells ?? []).filter((entry) => entry.ritual)],
  ["activations", (data) => data.activations ?? []],
];

/** [{ key, list }]: spellcasting entries, or for activations the items (foundry/activations.js). */
export const spellViews = (data) => VIEWS.map(([key, of]) => ({ key, list: of(data) })).filter(({ list }) => list.length);

/** The view to show: the one picked while it is there, otherwise the first. Null with nothing to cast. */
export function pickedView(pick, data) {
  const views = spellViews(data);
  return views.find(({ key }) => key === pick) ?? views[0] ?? null;
}

/** The view something of this name is in, by the action of its button; null when it is nowhere. */
export function viewOf({ action, name }, data) {
  if (action === "consumable") return data.activations?.some((a) => a.name === name) ? "activations" : null;
  return spellViews(data).find(({ key, list }) => key !== "activations" && list.some((entry) => entry.groups.some((group) => group.spells.some((spell) => spell.name === name))))?.key ?? null;
}
