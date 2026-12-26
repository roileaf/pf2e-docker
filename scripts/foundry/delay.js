// Delay and Jump in where PF2e Combater doesn't count the turn: PF2e's own Delay action only posts a card. The wait is
// noted on the combatant, so everyone's tracker shows it.
import { I18N, MODULE_ID } from "../constants.js";
import { beforeInOrder, comeIn, takesDelayedTurn } from "../domain/delay.js";
import { setting } from "../settings.js";
import { combaterState } from "./combater.js";
import { ownRecord } from "./economy-store.js";

const FLAG = "delay";
const QUERY = `${MODULE_ID}.jumpIn`;
// Both say so in their own text: no Delay, no Ready.
const HOLDS = ["fleeing", "confused"];
const say = (key) => game.i18n.localize(`${I18N}.Delay.${key}`);

/** What a combatant noted when it began to wait: { round, before }, or null. */
export const delayOf = (combatant) => combatant?.flags?.[MODULE_ID]?.[FLAG] ?? null;
/** Whether it waits now: its delayed turn is still open. */
export const isDelaying = (combatant) => Boolean(delayOf(combatant)) && Boolean(combatant.combat?.started) && combatant.combat.combatant?.id !== combatant.id;

const shown = () => setting("turnMenuEnabled") && setting("turnMenuShow");
const out = (c) => Boolean(c.isDefeated ?? c.defeated);

function whyNot(combatant) {
  const { actor, combat } = combatant;
  const held = HOLDS.map((slug) => actor?.getCondition?.(slug)).find(Boolean);
  if (held) return game.i18n.format(`${I18N}.Delay.Held`, { name: held.name });
  const { spent, attacks } = ownRecord(actor);
  if (spent > 0 || attacks > 0) return say("AtStart");
  if (!combat.turns.some((c) => c.id !== combatant.id && !out(c))) return say("NoOther");
  return "";
}

/** Delay for the menu beside End turn, on this creature's own turn: { enabled, label, hint }. Null when Combater has it. */
export function delayOffer(combatant) {
  const combat = combatant?.combat;
  if (!combat?.started || combat.combatant?.id !== combatant.id || !combatant.isOwner || !shown() || combaterState(combatant)) return null;
  const reason = whyNot(combatant);
  return { enabled: !reason, label: say("Delay"), hint: reason || say("Hint") };
}

/** While it waits, for its owner: { label, hint, rejoin: { label, hint } }, or null. */
export function delayWaiting(combatant) {
  if (!combatant?.isOwner || !isDelaying(combatant) || !shown()) return null;
  return { label: say("Waiting"), hint: say("WaitingHint"), rejoin: { label: say("JumpIn"), hint: say("JumpInHint") } };
}

/** Begins to wait: the turn goes to the next creature. True once it did. */
export async function startDelay(combatant) {
  if (!delayOffer(combatant)?.enabled) return false;
  const { combat } = combatant;
  await combatant.update({ [`flags.${MODULE_ID}.${FLAG}`]: { round: combat.round, before: beforeInOrder(combat.turns.map((c) => c.id), combatant.id) } });
  await combat.nextTurn();
  return true;
}

/** Puts a waiting creature right after the one acting now, in one update, so the turn never changes hands on the way. */
async function bringBack(combatant) {
  const delay = delayOf(combatant);
  if (!isDelaying(combatant)) return false;
  const { combat } = combatant;
  const system = game.system.id;
  const priority = (c) => c.overridePriority?.(c.initiative) ?? null;
  const place = comeIn(combat.turns.map((c) => ({ id: c.id, initiative: c.initiative, priority: priority(c) })), combatant.id, combat.combatant.id);
  if (!place) return false;
  const combatants = place.updates.map(({ id, value, overridePriority }) => ({ _id: id, initiative: value, flags: { [system]: { overridePriority: { [value]: overridePriority } } } }));
  let own = combatants.find((c) => c._id === combatant.id);
  if (!own) combatants.push((own = { _id: combatant.id, flags: {} }));
  own.flags[MODULE_ID] = { [FLAG]: null };
  // Its turn has begun and ended once already: the system must not run what happens then again.
  if (takesDelayedTurn(delay, { round: combat.round, afterId: combat.combatant.id })) own.flags[system] = { ...own.flags[system], roundOfLastTurn: combat.round, roundOfLastTurnEnd: combat.round };
  await combat.update({ combatants, turn: place.turn }, { turnEvents: false, diff: false });
  return true;
}

/** Comes back when the turn under way ends. Others' places can change with it, so the GM's computer does it. */
export async function jumpIn(combatant) {
  if (!combatant?.isOwner || !isDelaying(combatant)) return false;
  try {
    if (game.user.isGM) return await bringBack(combatant);
    const gm = game.users.activeGM;
    if (!gm) {
      ui.notifications.warn(say("NoGm"));
      return false;
    }
    if (await gm.query(QUERY, { combat: combatant.combat.id, combatant: combatant.id })) return true;
  } catch (error) {
    console.warn(`${MODULE_ID} | jump in`, error);
  }
  ui.notifications.warn(say("Failed"));
  return false;
}

export function registerDelay() {
  CONFIG.queries[QUERY] = async ({ combat, combatant }) => {
    const found = game.user.isGM ? game.combats.get(combat)?.combatants.get(combatant) : null;
    return found ? bringBack(found) : false;
  };
  // Its turn has come, by its old place in the order or back again: the wait is over.
  Hooks.on("updateCombat", (combat, changes, options) => {
    const { combatant } = combat;
    if (options.turnEvents === false || !("turn" in changes || "round" in changes) || !delayOf(combatant)) return;
    const gm = game.users.activeGM;
    if (gm ? gm.isSelf : combatant.isOwner) void combatant.update({ [`flags.${MODULE_ID}.${FLAG}`]: null });
  });
}
