// Confused: chance decides who is attacked, friends too. Pure.

export const FLAT_DC = 11;
const GOOD = new Set(["success", "criticalSuccess"]);
export const shookOff = (outcome) => GOOD.has(outcome);

/**
 * Who chance picks from: those in reach, else those in range, else everyone it can see, whom it has to get to first.
 * `seen`: [{ id, far }]; `reach` and `range` in feet, 0 for none. Returns { from, moves }.
 */
export function pool(seen, { reach = 0, range = 0 } = {}) {
  for (const feet of [reach, range]) {
    const from = seen.filter(({ far }) => far <= feet);
    if (feet && from.length) return { from, moves: false };
  }
  return { from: [...seen], moves: seen.length > 0 };
}

/** One of `ids`, by `chance` (0 up to 1); not `but`, unless there is no other. Null out of none. */
export function draw(ids, chance, but = null) {
  const others = ids.filter((id) => id !== but);
  const from = others.length ? others : ids;
  return from[Math.min(from.length - 1, Math.floor(chance * from.length))] ?? null;
}

/** The Strikes that get to a creature `far` away, best first. `ways`: [{ reach, range, bonus }], in feet, 0 for none. */
export const getsTo = (ways, far) => ways.filter(({ reach, range }) => far <= Math.max(reach, range)).sort((a, b) => (b.bonus ?? 0) - (a.bonus ?? 0));
