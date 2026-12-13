// Putting a creature somewhere else in the turn order: new initiatives that give that order, worked out as PF2e's own
// tracker does when the GM drags a combatant. No Foundry here.

const rolled = (c) => typeof c?.initiative === "number" && Number.isFinite(c.initiative);

/**
 * `list`: every combatant, { id, initiative, priority }, in the order wanted, `movedId` among them. `priority` is PF2e's
 * tie order for its initiative (lower goes first), null when none is set. `before`: the ids in their old order, to tell a
 * drop back in place. Returns [{ id, value, overridePriority }] for every combatant with an initiative, or null when the
 * moved one has none or nothing changes.
 */
export function reorderInitiative(list, movedId, before = null) {
  const order = list.filter(rolled);
  const moved = order.find((c) => c.id === movedId);
  if (!moved) return null;
  if (before) {
    const old = before.filter((id) => order.some((c) => c.id === id));
    if (old.length === order.length && old.every((id, i) => order[i].id === id)) return null;
  }
  const at = order.indexOf(moved);
  const above = order[at - 1];
  const below = order[at + 1];
  // At the top: just above the next. At the bottom: just below the last. Between: tied with the next, and first of the tied.
  const value = above && below ? below.initiative : below ? below.initiative + 1 : above ? above.initiative - 1 : moved.initiative;
  const tied = order.filter((c) => (c === moved ? value : c.initiative) === value);
  return order.map((c) => {
    const initiative = c === moved ? value : c.initiative;
    const place = tied.length > 1 && initiative === value ? tied.indexOf(c) : -1;
    return { id: c.id, value: initiative, overridePriority: place >= 0 ? place : c.priority ?? null };
  });
}

/**
 * The tracker starts at the creature acting now and marks where the next round begins: `split` is how many come before
 * that mark (-1 without one). Gives the ids back in turn order.
 */
export const turnOrder = (ids, split) => (split < 0 ? [...ids] : [...ids.slice(split), ...ids.slice(0, split)]);
