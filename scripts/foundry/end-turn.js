// The end of a turn, with the system. It rolls persistent damage by itself and posts it with a button for the flat check;
// it neither applies the damage nor lowers Frightened. PF2e Workbench and others can, so the card stands back for them.
import { MODULE_ID } from "../constants.js";
import { calmed } from "../domain/end-turn.js";
import { takeDamage } from "./incoming.js";

export const WORKBENCH = "xdy-pf2e-workbench";
const PATREON = "patreon-v3";
const STORE = `${MODULE_ID}.endedTurns`;
const HELPED_DC = 10;
// Feats that take Frightened down by 2.
const STEADY = new Set(["dwarven-doughtiness", "calm-and-centered"]);

/** Whether another module does a part of it, going by its own setting. */
export function moduleDoes(id, key) {
  if (!game.modules?.get(id)?.active) return false;
  try {
    return game.settings.get(id, key) === true;
  } catch {
    return false;
  }
}

/** What happens by itself: { damage, check }. */
export function automated() {
  const damage = moduleDoes(WORKBENCH, "applyPersistentDamage");
  return { damage, check: damage && moduleDoes(WORKBENCH, "applyPersistentDamageRecoveryRoll") };
}

/** The persistent damage a message rolled, as a fact for domain/end-turn.js, or null. */
export function persistentFact(message) {
  const roll = message.rolls?.[0];
  const item = message.flags?.[game.system.id]?.origin?.uuid;
  const token = message.token ?? message.actor?.getActiveTokens?.(true, true)[0];
  if (!roll?.options?.evaluatePersistent || !item || !token?.actor) return null;
  const condition = fromUuidSync(item, { strict: false });
  const persistent = condition?.system?.persistent;
  return { kind: "persistent", id: message.id, message, actor: token.actor.uuid, token, item, time: message.timestamp, total: roll.total, type: persistent?.damageType ?? roll.instances?.[0]?.type ?? null, formula: persistent?.formula ?? "", dc: persistent?.dc ?? null, gone: !persistent };
}

/** A flat check against a condition, as a fact, or null. */
export function flatFact(message) {
  const { context } = message.flags?.[game.system.id] ?? {};
  if (context?.type !== "flat-check" || !message.actor) return null;
  const id = context.options?.find((option) => option.startsWith("item:id:"))?.slice("item:id:".length);
  return id ? { kind: "flat", message, actor: message.actor.uuid, item: `${message.actor.uuid}.Item.${id}`, total: message.rolls[0]?.total, outcome: context.outcome ?? null } : null;
}

function readTurns() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

function keepTurns(turns) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(turns.slice(-20)));
  } catch {
    // storage unavailable: no line for Frightened
  }
}

/** What Frightened would go down to now, or null when it doesn't. */
function calmsTo(actor) {
  const condition = actor?.getCondition?.("frightened");
  const from = condition?.value ?? 0;
  if (!from || condition.isLocked || actor.isDead) return null;
  // The system keeps no lowest value of its own; Workbench has one for effects that hold Frightened up.
  const min = Number(actor.flags?.[WORKBENCH]?.condition?.frightened?.min) || 0;
  const to = calmed(from, { step: actor.items.some((item) => STEADY.has(item.slug)) ? 2 : 1, min });
  return to < from ? { from, to } : null;
}

/** Notes Frightened as a turn ends. `mine`: whether this user answers for a creature. True when there is any. */
export function noteTurnEnd(combatant, changes, mine) {
  // Coming back from Delay marks the round, but no turn ended.
  if (changes.flags?.[MODULE_ID]?.delay === null) return false;
  const round = foundry.utils.getProperty(changes, `flags.${game.system.id}.roundOfLastTurnEnd`);
  if (!Number.isFinite(round)) return false;
  if (moduleDoes(WORKBENCH, "decreaseFrightenedConditionEachTurn") || moduleDoes(PATREON, "decreaseFrightened")) return false;
  const { actor } = combatant;
  const familiar = actor?.type === "character" ? actor.familiar : null;
  const ended = [[actor, combatant.token], [familiar, familiar?.getActiveTokens(true, true)[0]]].filter(([who, token]) => who && token && mine(who));
  // What the turn before left undone is too late now.
  const turns = readTurns().filter((turn) => turn.now !== undefined || !ended.some(([who]) => who.uuid === turn.actor));
  const noted = ended.map(([who, token]) => ({ id: `${combatant.id}-${round}-${who.id}`, actor: who.uuid, token: token.uuid, at: Date.now(), calm: calmsTo(who) })).filter(({ calm }) => calm)
    .map(({ calm, ...turn }) => ({ ...turn, ...calm }));
  keepTurns([...turns, ...noted]);
  return noted.length > 0;
}

/** The turns' ends noted lately. One whose Frightened changed since is settled: `now` is what it became. */
export function endedTurns(maxAge) {
  const turns = readTurns();
  let changed = false;
  for (const turn of turns) {
    if (turn.now !== undefined) continue;
    const value = fromUuidSync(turn.actor, { strict: false })?.getCondition?.("frightened")?.value ?? 0;
    if (value === turn.from) continue;
    turn.now = value;
    changed = true;
  }
  if (changed) keepTurns(turns);
  // Gone up since: a new fright, not this turn's business.
  return turns.filter((turn) => Date.now() - turn.at < maxAge && !(turn.now > turn.from))
    .map((turn) => ({ ...turn, token: fromUuidSync(turn.token, { strict: false }) })).filter(({ token }) => token?.actor);
}

/** Takes a line's damage if it wasn't yet, then rolls the flat check if it still burns. `helped`: against the easier DC. */
export async function settleLine(line, { helped = false } = {}) {
  if (!line.taken) await takeDamage({ damage: { message: line.message } }, { token: line.token }, 1);
  const condition = fromUuidSync(line.item, { strict: false });
  if (line.check || !condition?.system?.persistent) return;
  // A copy with the other DC: the condition keeps its own.
  await (helped ? condition.clone({ "system.persistent.dc": HELPED_DC }, { keepId: true }) : condition).rollRecovery();
}

export const canBeHelped = (line) => line.dc > HELPED_DC;

export async function calm(turn) {
  const { actor } = turn.token;
  for (let value = turn.from; value > turn.to; value--) {
    if (actor.getCondition("frightened")?.value !== value) return;
    await actor.decreaseCondition("frightened");
  }
}
