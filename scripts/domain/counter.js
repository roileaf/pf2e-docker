// Counteracting, by the rules: how high a check reaches, and which slots a Counterspell may spend. Pure.

/** The highest rank a check counteracts, from the rank used and the degree rolled (0 critical failure … 3 critical success). -1: none. */
export function counterReach(rank, degree) {
  return [-1, rank - 1, rank + 1, rank + 3][degree] ?? -1;
}

/**
 * What each degree does against `target`'s rank. `worse`: an impossible spell, whose counteract checks count one degree
 * lower. `suppress`: a miss by up to 2 ranks still suppresses it (Clear Mind, Sound Body, Sure Footing).
 */
export function counterOutcomes(rank, target, { worse = false, suppress = false } = {}) {
  return [0, 1, 2, 3].map((degree) => {
    const counts = worse ? Math.max(0, degree - 1) : degree;
    const reach = counterReach(rank, counts);
    const countered = target <= reach;
    return { degree, counts, reach, countered, suppressed: suppress && !countered && counts > 0 && target - 2 <= reach };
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

/** The counteract rank of something that has a level instead: half of it, rounded up. */
export const rankOfLevel = (level) => Math.max(0, Math.ceil((Number(level) || 0) / 2));

// The conditions each spell counteracts, by the rank they join the list at.
const CONDITIONS = {
  "clear-mind": { 2: ["fleeing", "frightened", "stupefied"], 4: ["confused", "controlled", "slowed"], 6: ["doomed"], 8: ["stunned"] },
  "sound-body": { 2: ["blinded", "dazzled", "deafened", "enfeebled", "sickened"], 4: ["drained", "slowed"], 6: ["petrified"], 8: ["stunned"] },
  "sure-footing": { 2: ["clumsy", "grabbed", "paralyzed"], 4: ["immobilized", "slowed", "restrained"], 6: ["petrified"], 8: ["stunned"] },
};

/**
 * What a spell cast at `rank` can counteract: { kind: "spell" }, { kind: "condition", slugs, suppress }, { kind:
 * "affliction", traits } or, for a spell the dock has no list for, { kind: "any" }. Null: nothing at that rank.
 */
export function counterScope(slug, rank) {
  if (slug === "dispel-magic") return { kind: "spell" };
  if (slug === "cleanse-affliction") return rank < 3 ? null : { kind: "affliction", traits: rank < 4 ? ["disease", "poison"] : ["disease", "poison", "curse"] };
  const list = CONDITIONS[slug];
  if (!list) return { kind: "any" };
  return { kind: "condition", slugs: Object.entries(list).filter(([from]) => rank >= Number(from)).flatMap(([, slugs]) => slugs), suppress: true };
}

/** Spells that are cast to counteract something: the dock asks what before casting them. */
export const COUNTERACT_SPELLS = new Set(["dispel-magic", "cleanse-affliction", ...Object.keys(CONDITIONS)]);

/** What the GM typed, when it can be used: a rank and a DC. Null otherwise. Spells have ranks 1 to 10; other things may go beyond. */
export function counterNumbers(rank, dc, { min = 1, max = 10 } = {}) {
  const [r, d] = [rank, dc].map((text) => (String(text ?? "").trim() === "" ? NaN : Number(text)));
  return Number.isInteger(r) && r >= min && r <= max && Number.isInteger(d) && d >= 1 ? { rank: r, dc: d } : null;
}
