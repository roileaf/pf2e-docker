// Which rolls the GM keeps secret. `picked` is the saved list: "perception", "will", "stealth", "lore" (every
// lore) and "action:hide" (that action only).

export const pickedRolls = (picked) => (Array.isArray(picked) ? picked.filter((key) => typeof key === "string") : []);

/** A skill covers its actions; an action's own tick covers only itself. */
export function isSecretRoll(picked, { statistic = null, action = null, lore = false } = {}) {
  const keys = pickedRolls(picked);
  return keys.includes(statistic) || (lore && keys.includes("lore")) || (Boolean(action) && keys.includes(`action:${action}`));
}
