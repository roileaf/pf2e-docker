// What happened to this user's characters since their last turn. Noted on this user's own computer as it happens, and
// only what this user could see then: whoever wasn't seen, or whose name isn't known, is never written down, so there is
// nothing here to give away. What can't be named is just hit points that changed, which the sheet shows anyway.
import { MODULE_ID } from "../constants.js";
import { conditionMap, lasting, sinceRows } from "../domain/since.js";
import { setting } from "../settings.js";
import { cardEffects, keptSecret } from "./actor-data.js";
import { creatureConditions, tokensSetNames } from "./creature.js";
import { encounterEntry } from "./moment.js";
import { unseenBy } from "./visioner.js";

const STORE = `${MODULE_ID}.since`;
const LOOK_BACK = 60;
// What the start of a turn does (healing, effects running out) goes first.
const SETTLE = 1500;
const FOR_DAMAGE = "docker:damage-from:";
const UNSEEN = ["hidden", "undetected", "unnoticed"];

/** By the character's uuid: { combat, first, before, hits, turn, rows }. `turn`: the turn it is for, once that starts. */
let records = null;
const changed = () => Hooks.callAll(`${MODULE_ID}.cards`);

function read() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? "{}");
  } catch {
    return {};
  }
}

function keep() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(records));
  } catch {
    // storage unavailable: it lasts until reload
  }
}

const seen = (message) => message?.visible !== false && message?.isContentVisible !== false;

/** A character as this user sees it on its sheet: an effect the GM keeps unidentified isn't among them. */
function stateOf(actor) {
  const effects = cardEffects(actor, { known: true }).flatMap(({ id, label, img }) => {
    const item = actor.items.get(id);
    // An affliction has a card of its own, which knows what may be said of it.
    if (item?.type !== "effect" || item.system.unidentified) return [];
    const { unit, value } = item.system.duration ?? {};
    return lasting({ unit, value, aura: Boolean(item.flags?.[game.system.id]?.aura) }) ? [[id, { name: label, img }]] : [];
  });
  return { hp: Number(actor.system.attributes?.hp?.value) || 0, conditions: conditionMap(creatureConditions(actor)), effects: Object.fromEntries(effects) };
}

/** Whether this user may know who is behind a message: null, or { by, img }. When in doubt, no. */
export function knownSource(message, actor) {
  if (!seen(message)) return null;
  const { token } = message;
  const who = token?.actor ?? message.actor;
  if (!who || who === actor) return null;
  const face = { by: token?.name ?? who.name, img: token?.texture?.src ?? who.img ?? "" };
  if (game.user.isGM) return face;
  if (token?.hidden) return null;
  if (who.hasPlayerOwner) return face;
  if (!token || (tokensSetNames() && !token.playersCanSeeName)) return null;
  if (UNSEEN.some((slug) => who.hasCondition?.(slug))) return null;
  // In the dark, behind a wall, or hidden from this character by Visioner.
  if (!token.object?.visible || unseenBy(actor, token)) return null;
  return face;
}

/** The roll that damage or healing came from: the newest of its item, seen or not, so a secret one isn't taken for another. */
function rollBehind(message) {
  const { context, origin } = message.flags?.[game.system.id] ?? {};
  const id = [...(context?.options ?? [])].find((option) => option.startsWith(FOR_DAMAGE))?.slice(FOR_DAMAGE.length);
  if (id) return game.messages.get(id) ?? null;
  if (!origin?.uuid) return null;
  return game.messages.contents.slice(-LOOK_BACK).findLast((other) => other !== message && other.isDamageRoll && other.flags?.[game.system.id]?.origin?.uuid === origin.uuid) ?? null;
}

/** Notes damage or healing as it is taken. */
function noteHit(message) {
  const { context, appliedDamage } = message.flags?.[game.system.id] ?? {};
  const actor = context?.type === "damage-taken" ? message.actor : null;
  const record = actor && records[actor.uuid];
  if (!record || record.rows || !appliedDamage?.updates || !seen(message)) return;
  const sum = (updates) => updates.reduce((total, { value }) => total + value, 0);
  const roll = rollBehind(message);
  const source = roll && knownSource(roll, actor);
  // Its own persistent damage, or a potion: no one else to give away.
  const own = roll && seen(roll) && roll.actor === actor;
  // What the GM keeps unidentified has no name or picture here either.
  const item = roll && !keptSecret(roll.item) && roll.item?.isIdentified !== false ? roll.item : null;
  record.hits.push({
    id: message.id, amount: sum(appliedDamage.updates), hp: sum(appliedDamage.updates.filter(({ path }) => path.endsWith("hp.value"))),
    by: source?.by ?? "", img: source?.img ?? (own ? item?.img ?? "" : ""), what: source || own ? item?.name ?? "" : "",
  });
  keep();
}

/** Closes the account of a character whose turn has started. */
function settle(uuid, turn) {
  const record = records[uuid];
  const actor = fromUuidSync(uuid, { strict: false });
  if (!actor || record?.turn !== turn || record.rows) return;
  const now = stateOf(actor);
  // Still there, but not to be told of any more: it hasn't ended.
  const before = { ...record.before, effects: Object.fromEntries(Object.entries(record.before.effects).filter(([id]) => now.effects[id] || !actor.items.get(id) || actor.items.get(id).isExpired)) };
  const hits = record.hits.filter(({ id }) => !game.messages.get(id)?.flags?.[game.system.id]?.appliedDamage?.isReverted);
  record.rows = sinceRows({ before, now, hits });
  keep();
  changed();
}

const turnOf = (combat, entry) => (combat.combatant?.id === entry.id ? `${combat.id}:${combat.round}:${entry.id}` : null);

/** Follows the encounter. `mine`: whether this user answers for a character. */
export function followTurns(mine) {
  records ??= read();
  const combat = game.combat?.started ? game.combat : null;
  if (!combat || !setting("sinceTurnShow")) {
    // Another scene's encounter may be the one on screen for a moment: only one that is over is forgotten.
    const left = Object.entries(records).filter(([, record]) => game.combats.has(record.combat) && setting("sinceTurnShow"));
    if (left.length !== Object.keys(records).length) {
      records = Object.fromEntries(left);
      keep();
    }
    return;
  }
  const actors = new Set([...combat.combatants].map(({ actor }) => actor).filter((actor) => actor?.type === "character" && mine(actor)));
  for (const actor of actors) {
    const entry = encounterEntry(actor, combat);
    const record = records[actor.uuid];
    const turn = turnOf(combat, entry);
    if (!turn) {
      // Its turn is over, or the encounter has only begun.
      if (record?.combat === combat.id && !record.turn) continue;
      records[actor.uuid] = { combat: combat.id, first: record?.combat !== combat.id, before: stateOf(actor), hits: [], turn: null, rows: null };
      keep();
    } else if (record?.combat === combat.id && (record.turn !== turn || !record.rows)) {
      // The GM went back to a turn it has had: what was noted is about the time before that one.
      if (record.turn && record.turn !== turn) continue;
      record.turn = turn;
      keep();
      setTimeout(() => settle(actor.uuid, turn), SETTLE);
    }
  }
}

/** The characters whose turn it is and to whom something happened: [{ actor, turn, first, round, rows }]. */
export function sinceNow(mine) {
  const combat = game.combat?.started ? game.combat : null;
  const actor = combat?.combatant?.actor;
  const record = actor && records?.[actor.uuid];
  if (!setting("sinceTurnShow") || !record?.rows?.length || !mine(actor) || record.turn !== turnOf(combat, combat.combatant)) return [];
  return [{ actor, turn: record.turn, first: record.first, round: combat.round, rows: record.rows }];
}

/** `mine`: whether this user answers for a character. */
export function registerSince(mine) {
  const follow = () => followTurns(mine);
  for (const hook of ["updateCombat", "createCombatant", "deleteCombat", "canvasReady"]) Hooks.on(hook, follow);
  Hooks.once("ready", follow);
  Hooks.on("createChatMessage", (message) => records && noteHit(message));
}
