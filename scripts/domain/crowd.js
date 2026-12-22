// Several creatures selected at once (a "crowd", to tell it from the control groups in groups.js): what they have in
// common, and how to tell them apart. Pure.

/**
 * The conditions of the whole crowd, the most common first: how many have each, and its lowest and highest value.
 * `lists`: each creature's conditions, as conditionList gives them.
 */
export function sharedConditions(lists) {
  const shared = new Map();
  for (const list of lists) {
    const counted = new Set();
    for (const { slug, label, img, value = null, valued = false } of list) {
      const entry = shared.get(slug) ?? { slug, label, img, valued, count: 0, low: null, high: null };
      // Persistent damage can be on one creature several times.
      if (!counted.has(slug)) entry.count += 1;
      counted.add(slug);
      if (value !== null) {
        entry.low = Math.min(entry.low ?? value, value);
        entry.high = Math.max(entry.high ?? value, value);
      }
      shared.set(slug, entry);
    }
  }
  return [...shared.values()]
    .map((entry) => ({ ...entry, all: entry.count === lists.length }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The conditions everyone has, for the condition menu; the value only when it is the same for all. */
export const commonConditions = (shared) => shared.filter((c) => c.all).map((c) => ({ slug: c.slug, value: c.low === c.high ? c.low : null }));

/**
 * What most of them are, as a button that steps through the options shows it. `counts`: how many are what, the most
 * common first. While they differ, a click first makes them all what most are; from then on it steps on from there,
 * or `back` with Shift. `step(value, back)` gives the option after or before one.
 */
export function stepOf(values, step) {
  const tally = new Map();
  for (const value of values) tally.set(value, (tally.get(value) ?? 0) + 1);
  const counts = [...tally].sort((a, b) => b[1] - a[1]);
  const now = counts[0][0];
  const mixed = counts.length > 1;
  return { now, counts, mixed, next: mixed ? now : step(now, false), back: mixed ? now : step(now, true) };
}

/** "Goblin Warrior ×4, Goblin Commando". */
export function crowdNames(names) {
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)).join(", ");
}

/**
 * A number for each creature that shares its name with another on the scene, by token id. The encounter's own numbers
 * when it has one for all of that name in the crowd, else by their place on the scene, so they stay the same from one
 * selection to the next. `crowd`, `scene`: `{ id, name }`; `fight`: token id → number.
 */
export function crowdNumbers(crowd, scene, fight = new Map()) {
  const numbers = new Map();
  for (const name of new Set(crowd.map((c) => c.name))) {
    const ids = crowd.filter((c) => c.name === name).map((c) => c.id);
    const all = scene.filter((c) => c.name === name).map((c) => c.id);
    if (all.length < 2) continue;
    const fighting = ids.every((id) => fight.has(id));
    for (const id of ids) numbers.set(id, fighting ? fight.get(id) : all.indexOf(id) + 1);
  }
  return numbers;
}
