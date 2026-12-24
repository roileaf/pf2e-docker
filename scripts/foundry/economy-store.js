// Where turn records live. In combat: a flag on the combatant, so every client and a reload see the same thing
// (players own their own combatants). For a combatant this user can't write to: memory on this client, keyed by actor.
// Out of combat nothing is tracked: there are no turns to reset it.
import { FLAG_SCOPE } from "../constants.js";
import { lastTurnRound, resolveRecord, turnBudget } from "../domain/economy.js";
import { setting } from "../settings.js";
import { bondOf } from "./bond.js";
import { conditionValue } from "./actor-data.js";
import { combaterState, mayChangeReaction, setCombaterReaction, withCombater } from "./combater.js";

const FLAG = "turn";
const MINION_ACTIONS = 2;
const local = new Map();

export function combatantFor(actor, combat = globalThis.game?.combat) {
  if (!actor || !combat?.started) return null;
  return combat.combatants?.find?.((combatant) => combatant.actorId === actor.id && (!actor.isToken || combatant.tokenId === actor.token?.id))
    ?? combat.combatants?.find?.((combatant) => combatant.actor?.uuid === actor.uuid) ?? null;
}

/**
 * The turn a creature acts in, or null outside a fight: { combatant, kind, keeper, flag }. An eidolon ("eidolon")
 * shares its summoner's count, so the summoner keeps it; a minion ("minion") has one of its own in its master's turn.
 * Each is stored on the combatant whose turn it is.
 */
export function turnFor(actor) {
  const own = combatantFor(actor);
  if (own) return { combatant: own, kind: null, keeper: actor, flag: FLAG };
  const bond = globalThis.game?.combat?.started ? bondOf(actor) : null;
  const combatant = bond && combatantFor(bond.owner);
  if (!combatant) return null;
  if (bond.kind === "eidolon") return { combatant, kind: bond.kind, keeper: bond.owner, flag: FLAG };
  return { combatant, kind: bond.kind, keeper: actor, flag: `${FLAG}-${actor.isToken ? actor.token.id : actor.id}` };
}

// Another encounter can come to the front while a use is being paid for. A use therefore looks its turn up once and
// passes it on as `turn`; everyone else leaves it out.
const combatOf = (turn) => turn?.combatant.combat ?? globalThis.game?.combat;

/** PF2e Combater's count of the turn this creature takes or shares. It keeps none for minions. */
export function liveTurn(actor, turn = turnFor(actor)) {
  return turn && turn.kind !== "minion" ? combaterState(turn.combatant) : null;
}

export function budgetFor(actor, turn = turnFor(actor)) {
  const live = liveTurn(actor, turn);
  if (live) return live.total;
  const keeper = turn?.keeper ?? actor;
  return turnBudget({
    base: turn?.kind === "minion" ? MINION_ACTIONS : 3,
    slowed: conditionValue(keeper, "slowed"),
    stunned: conditionValue(keeper, "stunned"),
    quickened: conditionValue(keeper, "quickened") > 0,
  });
}

/** Whether uses are counted for this creature: the tracker is on and it has a part in a running encounter. */
export function isTracking(actor) {
  // A hazard's routine says how many actions it has, not three: PF2e Hazarder counts those.
  return Boolean(setting("actionTracker") && actor?.type !== "hazard" && turnFor(actor));
}

/** Whether the running encounter is on this creature's turn, or the one it acts in. */
export function isActing(actor, turn = turnFor(actor)) {
  return Boolean(turn) && combatOf(turn).combatant?.id === turn.combatant.id;
}

/** The turn as the dock shows it: PF2e Combater's count when it keeps one, else the dock's own. */
export function readRecord(actor, turn = turnFor(actor)) {
  return withCombater(ownRecord(actor, turn), liveTurn(actor, turn));
}

/** The record the dock keeps itself. */
export function ownRecord(actor, turn = turnFor(actor)) {
  const combat = combatOf(turn);
  if (!turn) return resolveRecord(null, { inCombat: false });
  const { combatant, keeper, flag } = turn;
  const stored = combatant.isOwner ? combatant.getFlag?.(FLAG_SCOPE, flag) : local.get(keeper.uuid);
  return resolveRecord(stored ?? null, {
    inCombat: true,
    ownTurn: isActing(actor, turn),
    lastTurn: lastTurnRound({ round: combat.round, turn: combat.turn, index: combat.turns.findIndex((entry) => entry.id === combatant.id) }),
  });
}

/** Use the reaction or give it back by hand, in PF2e Combater's count when it keeps one. */
export async function changeReaction(actor, used) {
  const turn = turnFor(actor);
  const record = readRecord(actor, turn);
  if (!record.live) {
    if (record.reactionUsed !== used) await writeRecord(actor, { ...record, reactionUsed: used }, turn);
    return;
  }
  if (!mayChangeReaction(record.live)) return;
  // A condition can block the reaction while it is unspent. A guardian has several, so "used" only says none are left.
  const { used: spent, blocked, guardian } = record.live.reaction ?? {};
  if (used ? !spent && !blocked : spent || guardian) await setCombaterReaction(turn.combatant, used);
}

export async function writeRecord(actor, record, turn = turnFor(actor)) {
  if (turn?.combatant.isOwner) await turn.combatant.setFlag(FLAG_SCOPE, turn.flag, record);
  else local.set((turn?.keeper ?? actor).uuid, record);
  // Local records change no document, so nothing else would tell the dock to redraw.
  Hooks.callAll(`${FLAG_SCOPE}.recordChanged`, actor, record);
}
