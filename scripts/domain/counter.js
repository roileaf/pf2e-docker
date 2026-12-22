// Counteracting, by the rules: how high a check reaches, and which slots a Counterspell may spend. Pure.

/** The highest rank a check counteracts, from the rank used and the degree rolled (0 critical failure … 3 critical success). -1: none. */
export function counterReach(rank, degree) {
  return [-1, rank - 1, rank + 1, rank + 3][degree] ?? -1;
}

/** What each degree does against `target`'s rank. `worse`: an impossible spell, whose counteract checks count one degree lower. */
export function counterOutcomes(rank, target, { worse = false } = {}) {
  return [0, 1, 2, 3].map((degree) => {
    const counts = worse ? Math.max(0, degree - 1) : degree;
    const reach = counterReach(rank, counts);
    return { degree, counts, reach, countered: target <= reach };
  });
}

/**
 * The slots and prepared spells that can be spent to counter `spell` ({ slug, rank }), lowest rank first.
 * `entries`: { id, name, prepared, slots: [{ rank, left }], spells: [{ id, slug, name, img, rank, slot, expended }] }.
 * Counterspell needs one that casts the same spell. `atLeast` (Mythic and Master's Counterspell): any of the spell's
 * rank or higher. `any`: the GM lets them all through (Clever Counterspell, or a spell the dock doesn't know).
 */
export function counterSlots(entries, spell, { atLeast = false, any = false } = {}) {
  const fits = (rank, same) => any || (atLeast ? rank >= spell.rank : same);
  const out = entries.flatMap((entry) => {
    if (entry.prepared) {
      return entry.spells.filter((s) => s.rank >= 1 && !s.expended && fits(s.rank, s.slug === spell.slug))
        .map((s) => ({ key: `${entry.id}:${s.rank}:${s.slot}`, entryId: entry.id, entry: entry.name, rank: s.rank, slot: s.slot, name: s.name, img: s.img }));
    }
    return entry.slots.filter(({ rank, left }) => left > 0 && fits(rank, entry.spells.some((s) => s.rank === rank && s.slug === spell.slug)))
      .map(({ rank, left }) => ({ key: `${entry.id}:${rank}`, entryId: entry.id, entry: entry.name, rank, left }));
  });
  return out.sort((a, b) => a.rank - b.rank);
}

/** The one to offer first: the lowest of the spell's rank or higher, else the highest there is. */
export const counterDefault = (slots, rank) => slots.find((s) => s.rank >= rank) ?? slots.at(-1) ?? null;

/** What the GM typed, when it can be used: a rank from 1 to 10 and a DC. Null otherwise. */
export function counterNumbers(rank, dc) {
  const [r, d] = [rank, dc].map((text) => (String(text ?? "").trim() === "" ? NaN : Number(text)));
  return Number.isInteger(r) && r >= 1 && r <= 10 && Number.isInteger(d) && d >= 1 ? { rank: r, dc: d } : null;
}
