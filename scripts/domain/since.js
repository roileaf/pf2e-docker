// What happened to a character between its turns: worked out from how it was when its last turn ended, how it is now, and
// the damage and healing noted meanwhile. Pure.

// A creature's own word for what the others can see of it. That someone noticed, or no longer does, is for the GM to say.
const UNSAID = new Set(["observed", "hidden", "undetected", "unnoticed"]);
// Goes down by itself as every turn ends.
const FADES = new Set(["frightened"]);

/** Conditions by what tells them apart: { key: { slug, label, value, img } }. One can have several kinds of persistent damage. */
export const conditionMap = (conditions) => Object.fromEntries(conditions.filter(({ slug }) => !UNSAID.has(slug)).map(({ slug, label, value, img }) => [slug === "persistent-damage" ? `${slug}:${label}` : slug, { slug, label, value: value ?? null, img }]));

/** Whether an effect is worth a line when it ends: not one that was only to last until this turn, or an aura's. */
export const lasting = ({ unit, value, aura = false }) => !aura && !(unit === "rounds" && value <= 1);

/**
 * The rows, in the order they matter. `before` and `now`: { hp, conditions, effects }, effects as { id: { name, img } }.
 * `hits`: [{ amount, hp, by, what, img }], damage above 0 and healing below; `hp` is the part that came off the hit
 * points, not the temporary ones. What the hits don't explain is a row of its own, without a word on where it came from.
 */
export function sinceRows({ before, now, hits = [] }) {
  const merged = [];
  for (const { amount, by = "", what = "", img = "" } of hits) {
    if (!amount) continue;
    const same = merged.find((row) => row.by === by && row.what === what && Math.sign(row.amount) === Math.sign(amount));
    if (same) Object.assign(same, { amount: same.amount + amount, times: same.times + 1 });
    else merged.push({ kind: "hp", amount, by, what, img, times: 1 });
  }
  const rest = before.hp - now.hp - hits.reduce((sum, { hp = 0 }) => sum + hp, 0);
  if (rest) merged.push({ kind: "hp", amount: rest, by: "", what: "", img: "", times: 1, other: hits.length > 0 });
  const gained = Object.entries(now.conditions).filter(([key, { value }]) => !before.conditions[key] || (value ?? 0) > (before.conditions[key].value ?? 0));
  const over = Object.entries(before.conditions).filter(([key, { slug }]) => !now.conditions[key] && !FADES.has(slug));
  const ended = Object.entries(before.effects).filter(([id]) => !now.effects[id]);
  return [
    ...merged,
    ...gained.map(([key, { label, img }]) => ({ kind: "gained", name: label, img, more: Boolean(before.conditions[key]) })),
    ...over.map(([, { label, img }]) => ({ kind: "over", name: label, img })),
    ...ended.map(([, { name, img }]) => ({ kind: "ended", name, img })),
  ];
}
