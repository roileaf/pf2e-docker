// Escape: what holds a creature, and what a roll to get free comes to. Pure.

/** What Escape gets a creature out of, the worst first. */
export const HOLDS = ["restrained", "grabbed", "immobilized"];

const FREE = new Set(["success", "criticalSuccess"]);
export const freed = (outcome) => FREE.has(outcome);

/**
 * The condition that holds a creature, out of [{ slug, by }], or null. `by`: the slug of the condition that brought it
 * along. Grabbed brings Immobilized; Paralyzed and others bring it too, and there is no escaping those.
 */
export function holdOf(conditions) {
  const own = conditions.filter(({ slug, by }) => HOLDS.includes(slug) && !by);
  return own.sort((a, b) => HOLDS.indexOf(a.slug) - HOLDS.indexOf(b.slug))[0] ?? null;
}

/** The ways out, best first, with the multiple attack penalty: [{ slug, label, mod, need }]. `dc` null: not known. */
export function waysOut(previews, { map = 0, dc = null } = {}) {
  return previews.filter(({ modifier }) => Number.isFinite(modifier)).map(({ slug, label, modifier }) => {
    const mod = modifier - 5 * map;
    return { slug, label, mod, need: Number.isFinite(dc) ? Math.min(20, Math.max(2, dc - mod)) : null };
  }).sort((a, b) => b.mod - a.mod);
}
