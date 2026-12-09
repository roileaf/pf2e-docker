// Where turn records live. In combat: a flag on the combatant, so every client and a reload see the same thing
// (players own their own combatants). Out of combat: memory on this client, keyed by actor.
import { FLAG_SCOPE } from "../constants.js";
import { freshRecord, resolveRecord, turnBudget } from "../domain/economy.js";
import { conditionValue } from "./actor-data.js";

const FLAG = "turn";
const local = new Map();

export function combatantFor(actor, combat = globalThis.game?.combat) {
  if (!actor || !combat?.started) return null;
  return combat.combatants?.find?.((combatant) => combatant.actorId === actor.id && (!actor.isToken || combatant.tokenId === actor.token?.id))
    ?? combat.combatants?.find?.((combatant) => combatant.actor?.uuid === actor.uuid) ?? null;
}

export function budgetFor(actor) {
  return turnBudget({
    slowed: conditionValue(actor, "slowed"),
    stunned: conditionValue(actor, "stunned"),
    quickened: conditionValue(actor, "quickened") > 0,
  });
}

export function readRecord(actor) {
  const combat = globalThis.game?.combat;
  const combatant = combatantFor(actor, combat);
  if (!combatant) return resolveRecord(local.get(actor.uuid), { inCombat: false });
  return resolveRecord(combatant.getFlag?.(FLAG_SCOPE, FLAG) ?? null, {
    inCombat: true,
    ownTurn: combat.combatant?.id === combatant.id,
    round: combat.round,
    turn: combat.turn,
  });
}

export async function writeRecord(actor, record) {
  const combatant = combatantFor(actor);
  if (combatant?.isOwner) await combatant.setFlag(FLAG_SCOPE, FLAG, record);
  else local.set(actor.uuid, record);
  // Local records change no document, so nothing else would tell the dock to redraw.
  Hooks.callAll(`${FLAG_SCOPE}.recordChanged`, actor, record);
}

export async function resetRecord(actor) {
  const combat = globalThis.game?.combat;
  await writeRecord(actor, freshRecord(combatantFor(actor, combat) ? { round: combat.round, turn: combat.turn } : {}));
}
