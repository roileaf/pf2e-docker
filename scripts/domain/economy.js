// The action economy for one creature's turn, as plain data.
// A turn record: { round, turn, spent, attacks, reactionUsed, reactionRound }.

/** Actions available at the start of a turn. Stunned and slowed do not stack; the larger one applies. */
export function turnBudget({ slowed = 0, stunned = 0, quickened = false } = {}) {
  const lost = Math.max(Number(slowed) || 0, Number(stunned) || 0);
  return Math.max(0, 3 + (quickened ? 1 : 0) - lost);
}

export function freshRecord({ round = null, turn = null } = {}) {
  return { round, turn, spent: 0, attacks: 0, reactionUsed: false, reactionRound: null };
}

/** Whether a stored record belongs to the turn that is running now. */
export function isCurrent(record, { round, turn }) {
  return Boolean(record) && record.round === round && record.turn === turn;
}

/**
 * The record to show for a creature. Inside combat, actions reset when a new turn of its own starts;
 * the reaction resets at the start of its own turn too, so a reaction used on someone else's turn stays spent.
 */
export function resolveRecord(record, { inCombat, ownTurn, round, turn }) {
  if (!inCombat) return record ?? freshRecord();
  if (ownTurn && !isCurrent(record, { round, turn })) return freshRecord({ round, turn });
  return record ?? freshRecord({ round, turn });
}

/** Spend a cost. Returns { ok, record, reason } and never changes the record passed in. */
export function spend(record, { actions = 0, reaction = false, attack = false } = {}, budget = 3) {
  const next = { ...record };
  if (reaction) {
    if (next.reactionUsed) return { ok: false, record, reason: "reaction" };
    next.reactionUsed = true;
  }
  if (actions > 0) {
    if (next.spent + actions > budget) return { ok: false, record, reason: "actions" };
    next.spent += actions;
  }
  if (attack) next.attacks = (next.attacks ?? 0) + 1;
  return { ok: true, record: next };
}

/** Set the number of actions spent directly (clicking a glyph). */
export function setSpent(record, spent, budget = 3) {
  return { ...record, spent: Math.max(0, Math.min(budget, spent)) };
}

/** Which multiple attack penalty applies to the next attack: 0, 1 (second) or 2 (third and later). */
export function mapIndex(record) {
  return Math.min(2, Math.max(0, record?.attacks ?? 0));
}
