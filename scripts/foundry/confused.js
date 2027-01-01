// A confused creature: chance picks whom it attacks, friends too, and each time an attack or a spell hurts it a flat check
// can end it. Whom it got is kept on its combatant, so the player and the GM see the same. PF2e Automations rolls that
// flat check by itself: then it is left to it.
import { MODULE_ID } from "../constants.js";
import { draw, FLAT_DC, getsTo, pool, shookOff } from "../domain/confused.js";
import { mapIndex } from "../domain/economy.js";
import { setting } from "../settings.js";
import { lost } from "./dealt.js";
import { budgetFor, isTracking, readRecord } from "./economy-store.js";
import { holdAgain } from "./escape.js";
import { strikeReady } from "./npc-weapons.js";
import { contextOf } from "./roll-facts.js";
import { pay, rollDamage, rollStrike } from "./use.js";

const FLAG = "confused";
const SHAKEN = "shaken";
const FOR = "docker:confused:";
const AUTOMATIONS = "patreon-v3";
const HELPLESS = ["dying", "paralyzed", "petrified", "unconscious"];
const HURTS = new Set(["melee", "ranged", "weapon", "spell"]);
const LOOK_BACK = 60;
const MAX_AGE = 3 * 60 * 1000;

export const confusedOn = () => Boolean(setting("incomingEnabled") && setting("incomingShow") && setting("confusedCards"));

/* Whom it attacks */

const placed = (token) => token?.object ?? null;
const reachOf = (actor, item) => actor.getReach?.({ action: "attack", weapon: item }) ?? 5;

/** Every Strike it can make now: [{ index, alt, label, img, reach, range, bonus, map }]. */
function strikesOf(actor) {
  const map = isTracking(actor) ? mapIndex(readRecord(actor)) : 0;
  return (actor.system?.actions ?? []).flatMap((strike, index) => {
    if (strike?.type !== "strike" || strike.visible === false || strike.canAttack === false || !strikeReady(strike)) return [];
    return [[strike, undefined], ...(strike.altUsages ?? []).map((usage, alt) => [usage, alt])].filter(([usage]) => usage?.variants?.length && usage.canAttack !== false).map(([usage, alt]) => {
      const { item } = usage;
      const at = Math.min(map, usage.variants.length - 1);
      const bonus = Number(String(usage.variants[at].label).replace("−", "-").match(/[+-]?\d+/)?.[0]);
      const ranged = Boolean(item.isRanged || item.isThrown);
      return { index, alt, map: at, label: strike.label, reach: ranged ? 0 : reachOf(actor, item), range: ranged ? item.maxRange ?? item.range?.max ?? item.range?.increment ?? 0 : 0, bonus: Number.isFinite(bonus) ? bonus : null };
    });
  });
}

/** The creatures it could go for: [{ id, token, far }]. Not those it can't see. */
function around(token) {
  const from = placed(token);
  if (!from) return [];
  return canvas.tokens.placeables.filter((other) => other !== from && other.actor?.isOfType?.("creature") && !other.actor.isDead && !other.document.hidden && (game.user.isGM || other.visible)
    && !["undetected", "unnoticed"].some((slug) => other.actor.hasCondition?.(slug))
    && !CONFIG.Canvas.polygonBackends.sight.testCollision(from.center, other.center, { type: "sight", mode: "any" }))
    .map((other) => ({ id: other.id, token: other.document, far: from.distanceTo(other) }));
}

const most = (ways, key) => ways.reduce((best, way) => Math.max(best, way[key]), 0);
const poolOf = ({ actor, token }) => {
  const ways = strikesOf(actor);
  return pool(around(token), { reach: most(ways, "reach"), range: most(ways, "range") });
};

const recordOf = (combatant) => {
  const record = combatant.flags?.[MODULE_ID]?.[FLAG];
  return record?.round === combatant.combat.round ? record : null;
};
const keep = (combatant, record) => combatant.setFlag(MODULE_ID, FLAG, { round: combatant.combat.round, stuck: false, ...record });

/** Chance picks, or the GM does with `id`. */
export function pick(combatant, id = null) {
  const was = recordOf(combatant);
  return keep(combatant, { target: id ?? draw(poolOf(combatant).from.map((one) => one.id), Math.random(), was?.target), n: (was?.n ?? 0) + 1 });
}

const picking = new Set();
/** The first pick of a turn, by whoever answers for the creature. */
function firstPick(combatant) {
  const key = `${combatant.id}-${combatant.combat.round}`;
  if (picking.has(key) || !combatant.isOwner) return;
  picking.add(key);
  void pick(combatant).finally(() => picking.delete(key));
}

/** Its player can't get to that one: the GM picks another, or chance does without a GM. */
export const cannotReach = (combatant) => (game.users.activeGM ? keep(combatant, { ...recordOf(combatant), stuck: true }) : pick(combatant));

/** The confused creature whose turn it is: { combatant, actor, token, record, target, from, far, moves, ways }, or null. `mine`: whether this user answers for it. */
export function confusedNow(mine) {
  const { combat } = game;
  const { combatant } = combat ?? {};
  const { actor, token } = combatant ?? {};
  if (!confusedOn() || !combat?.started || !placed(token) || !actor?.hasCondition?.("confused") || actor.isDead || HELPLESS.some((slug) => actor.hasCondition(slug))) return null;
  if (isTracking(actor) && readRecord(actor).spent >= budgetFor(actor)) return null;
  const { from, moves } = poolOf(combatant);
  let record = recordOf(combatant);
  const target = record?.target ? canvas.tokens.get(record.target) : null;
  // The first pick, or whoever it got has died or left.
  if ((!record || (record.target && (!target || target.actor?.isDead)) || (!record.target && from.length)) && mine(actor)) {
    firstPick(combatant);
    record = null;
  }
  if (!record) return null;
  const far = target ? placed(token).distanceTo(target) : 0;
  const all = strikesOf(actor);
  return { combatant, actor, token, record, target: target?.document ?? null, from, moves, far, ways: target ? getsTo(all, far) : getsTo(all, 0) };
}

/** Strikes whoever it got; then chance picks anew. Null when the roll window was closed. */
export async function strikeAtRandom({ combatant, actor, target }, { index, alt, map }, event) {
  target.object.setTarget(true, { releaseOthers: true });
  const before = game.messages.size;
  await rollStrike(actor, index, map, event, alt);
  const made = game.messages.contents.slice(before).some((message) => message.actor === actor && contextOf(message)?.type === "attack-roll");
  if (made && recordOf(combatant)) await pick(combatant);
}

/** With nobody else to attack it hits itself, without a roll and never critically. */
export async function strikeItself({ actor, token }, { index, alt, label }, event) {
  token.object.setTarget(true, { releaseOthers: true });
  await pay(actor, { type: "action", value: 1 }, { attack: true, label, kind: "strike" }, async () => void (await rollDamage(actor, index, false, event, alt)));
}

/* Shaking it off */

/** Whether PF2e Automations rolls these checks. */
function leftToAutomations() {
  if (!game.modules.get(AUTOMATIONS)?.active) return false;
  try {
    return game.settings.get(AUTOMATIONS, "flatCheck") !== "no";
  } catch {
    return false;
  }
}

const itemOf = (message) => {
  try {
    return message.item;
  } catch {
    // Deleted since.
    return null;
  }
};
const checkFor = (id) => game.messages.contents.findLast((message) => contextOf(message)?.type === "flat-check" && contextOf(message).options?.includes(FOR + id)) ?? null;

/** Damage from an attack or a spell that a confused creature took: [{ message, actor, token, item, check, kept }]. */
export function shakes(now = Date.now()) {
  if (!confusedOn() || leftToAutomations()) return [];
  return game.messages.contents.slice(-LOOK_BACK).flatMap((message) => {
    const { appliedDamage: applied } = message.flags?.[game.system.id] ?? {};
    if (contextOf(message)?.type !== "damage-taken" || !applied?.uuid || applied.isHealing || applied.isReverted || now - message.timestamp > MAX_AGE || lost([message]) <= 0) return [];
    const item = itemOf(message);
    const actor = fromUuidSync(applied.uuid, { strict: false });
    if (!HURTS.has(item?.type) || !actor || actor.isDead) return [];
    const check = checkFor(message.id);
    const kept = check?.flags?.[MODULE_ID]?.[SHAKEN] ?? null;
    const condition = actor.getCondition?.("confused");
    // It was hurt before it was confused, or it is back to how it was.
    if (!check && (!condition || (condition._stats?.createdTime ?? 0) > message.timestamp)) return [];
    if (kept?.undone) return [];
    const token = message.token ?? actor.getActiveTokens(true, true)[0];
    return token ? [{ message, actor, token, item, check, kept }] : [];
  });
}

/** Takes Confused away, or what brought it. Returns what to bring back. */
async function clear(actor) {
  const gone = [];
  for (let condition = actor.getCondition("confused"); condition && gone.length < 3; condition = actor.getCondition("confused")) {
    const { appliedBy } = condition;
    if (appliedBy) {
      const { _id, ...source } = appliedBy.toObject();
      delete source.flags?.[game.system.id]?.itemGrants;
      gone.push({ source });
      await appliedBy.delete();
    } else {
      gone.push({ slug: "confused" });
      await actor.decreaseCondition("confused", { forceRemove: true });
    }
  }
  return gone;
}

/** Rolls the flat check after that damage, and does what it says. */
export async function shakeOff({ message, actor, token }) {
  const { Check, CheckModifier } = game.pf2e;
  await Check.roll(new CheckModifier("flat", { modifiers: [] }), {
    actor, token, type: "flat-check", title: game.i18n.localize("PF2E.FlatCheck"), dc: { value: FLAT_DC, visible: true }, options: new Set([FOR + message.id]), skipDialog: true,
  });
  const check = checkFor(message.id);
  if (check && shookOff(contextOf(check).outcome)) await check.setFlag(MODULE_ID, SHAKEN, { gone: await clear(actor) });
}

/** Confused again, as before. */
export async function undoShake({ actor, check, kept }) {
  if (!kept?.gone?.length) return;
  await check.setFlag(MODULE_ID, SHAKEN, { undone: true });
  await holdAgain(actor, kept.gone);
}
