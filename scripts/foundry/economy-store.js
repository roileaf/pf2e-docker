// Where turn records live. In combat: a flag on the combatant, so every client and a reload see the same thing
// (players own their own combatants). For a combatant this user can't write to: memory on this client, keyed by actor.
// Out of combat nothing is tracked: there are no turns to reset it.
import { FLAG_SCOPE } from "../constants.js";
import { lastTurnRound, resolveRecord, turnBudget } from "../domain/economy.js";
import { setting } from "../settings.js";
import { conditionValue } from "./actor-data.js";
import { combaterState, withCombater } from "./combater.js";

const FLAG = "turn";
const local = new Map();

export function combatantFor(actor, combat = globalThis.game?.combat) {
  if (!actor || !combat?.started) return null;
  return combat.combatants?.find?.((combatant) => combatant.actorId === actor.id && (!actor.isToken || combatant.tokenId === actor.token?.id))
    ?? combat.combatants?.find?.((combatant) => combatant.actor?.uuid === actor.uuid) ?? null;
}

export function budgetFor(actor) {
  const live = combaterState(combatantFor(actor));
  if (live) return live.total;
  return turnBudget({
    slowed: conditionValue(actor, "slowed"),
    stunned: conditionValue(actor, "stunned"),
    quickened: conditionValue(actor, "quickened") > 0,
  });
}

/** Whether uses are counted for this creature: the tracker is on and it is in a running encounter. */
export function isTracking(actor) {
  return Boolean(setting("actionTracker") && combatantFor(actor));
}

/** Whether the running encounter is on this creature's turn. */
export function isActing(actor) {
  const combatant = combatantFor(actor);
  return Boolean(combatant) && globalThis.game.combat.combatant?.id === combatant.id;
}

/** The turn as the dock shows it: PF2e Combater's count when it keeps one, else the dock's own. */
export function readRecord(actor) {
  return withCombater(ownRecord(actor), combaterState(combatantFor(actor)));
}

/** The record the dock keeps itself. */
export function ownRecord(actor) {
  const combat = globalThis.game?.combat;
  const combatant = combatantFor(actor, combat);
  if (!combatant) return resolveRecord(null, { inCombat: false });
  const stored = combatant.isOwner ? combatant.getFlag?.(FLAG_SCOPE, FLAG) : local.get(actor.uuid);
  return resolveRecord(stored ?? null, {
    inCombat: true,
    ownTurn: isActing(actor),
    lastTurn: lastTurnRound({ round: combat.round, turn: combat.turn, index: combat.turns.findIndex((entry) => entry.id === combatant.id) }),
  });
}

export async function writeRecord(actor, record) {
  const combatant = combatantFor(actor);
  if (combatant?.isOwner) await combatant.setFlag(FLAG_SCOPE, FLAG, record);
  else local.set(actor.uuid, record);
  // Local records change no document, so nothing else would tell the dock to redraw.
  Hooks.callAll(`${FLAG_SCOPE}.recordChanged`, actor, record);
}
