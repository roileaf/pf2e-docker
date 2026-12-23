// The sustained spells a creature keeps up in a fight. Each lasts to the end of its caster's next turn, and a Sustain
// action takes it one turn further. Pure.
const TURNS = { round: 1, minute: 10 };

/** How many turns a spell's duration allows at most: "sustained up to 1 minute" is 10. Null when it doesn't say. */
export function mostTurns(duration) {
  const [, n, unit] = /(\d+)\s*(round|minute)/i.exec(duration ?? "") ?? [];
  return n ? Number(n) * TURNS[unit.toLowerCase()] : null;
}

/**
 * The list with a spell just cast; cast again, it starts over. Those of another fight go.
 * `own`: cast on its caster's own turn, whose end doesn't count.
 */
export const withCast = (entries, spell, { combat, own }) => [...entries.filter((e) => e.combat === combat && e.id !== spell.id), { ...spell, combat, fresh: own, sustained: false }];

/** Those to sustain on this turn, and those sustained already. */
export const toSustain = (entries, combat) => entries.filter((e) => e.combat === combat && !e.fresh);

export const withSustained = (entries, id) => entries.map((e) => (e.id === id ? { ...e, sustained: true } : e));
export const without = (entries, id) => entries.filter((e) => e.id !== id);

/** The caster's turn ends: { kept, lost }, those that go on and those nobody sustained. One at its longest just goes. */
export function turnOver(entries, combat) {
  const mine = entries.filter((e) => e.combat === combat);
  const lost = mine.filter((e) => !e.fresh && !e.sustained);
  const kept = mine.filter((e) => !lost.includes(e)).map((e) => ({ ...e, fresh: false, sustained: false, left: e.left === null ? null : e.left - 1 })).filter((e) => e.left === null || e.left > 0);
  return { kept, lost };
}
