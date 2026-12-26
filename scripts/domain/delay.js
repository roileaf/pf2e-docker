// Delay (Player Core): wait, and come back into the turn order when another creature's turn ends. No Foundry here.
import { reorderInitiative } from "./initiative.js";

/** The combatant before this one in the order, the last one for the first. */
export const beforeInOrder = (ids, id) => ids[(ids.indexOf(id) + ids.length - 1) % ids.length] ?? null;

/**
 * Whether coming back after `afterId` still takes the delayed turn. Once the order is back at the creature's own old
 * place, a whole round has gone by: that turn is lost, and the next one starts as usual.
 * `delay`: { round, before } from when it began.
 */
export function takesDelayedTurn(delay, { round, afterId }) {
  return round === delay.round || (round === delay.round + 1 && afterId !== delay.before);
}

/**
 * A waiting creature comes in right after the one acting now. `turns`: every combatant in turn order, { id, initiative,
 * priority }. Returns { turn, updates }: where the one acting now stands afterwards, and the changed initiatives as
 * { id, value, overridePriority }. Null when either isn't there.
 */
export function comeIn(turns, moverId, actingId) {
  const mover = turns.find((c) => c.id === moverId);
  const order = turns.filter((c) => c !== mover);
  const at = order.findIndex((c) => c.id === actingId);
  if (!mover || at < 0) return null;
  order.splice(at + 1, 0, mover);
  const all = reorderInitiative(order, moverId, turns.map((c) => c.id)) ?? [];
  const value = all.find((u) => u.id === moverId)?.value;
  // The others only change where they tie with it.
  return { turn: at, updates: all.filter((u) => u.value === value) };
}
