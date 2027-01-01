// A creature that falls: out of the air because it didn't Fly this turn, was knocked down or lost what it flew with, or
// because the GM says so. The system has the actions against it and nothing for the fall itself. What a fall has come to
// is kept on the actor, so the player and the GM see the same. The GM's computer moves the token: a player's own can be
// kept from moving outside its turn.
import { MODULE_ID } from "../constants.js";
import { ARREST_DC, EDGE_DC, SAVES, SAVE_FROM, SOFTENS, catFall, dropsAtEnd, fallOf, feetOf, mustFly } from "../domain/falling.js";
import { setting } from "../settings.js";
import { lost, undoDamage } from "./dealt.js";
import { budgetFor, isTracking, readRecord } from "./economy-store.js";
import { expectedLoss, hpAfter } from "./iwr.js";
import { expectLife, foreseeLife } from "./life.js";
import { contextOf } from "./roll-facts.js";
import { pay, useBasicAction, useItemAction } from "./use.js";

const FLAG = "fall";
const HELD = "heldUp";
const FLEW = "flew";
const MAX_AGE = 10 * 60 * 1000;
// What a fall itself brings, such as being knocked out by it, is no reason for another.
const SETTLING = 10 * 1000;
const DOWNS = new Set(["prone", "unconscious"]);
/** PF2e's own word for it: resistances and immunities to falling go by this. */
const FALL_DAMAGE = "fall-damage";
const CAT_FALLS = new Set(["daredevil-boots", "daredevil-boots-greater"]);
const RUNE = "softLanding";
const CANNOT = ["confused", "dying", "paralyzed", "petrified", "stunned", "unconscious"];

export const fallsOn = () => Boolean(setting("incomingEnabled") && setting("incomingShow") && setting("fallCards"));

const isLeadGM = () => Boolean(game.users.activeGM?.isSelf);
const flySpeed = (actor) => actor?.system?.movement?.speeds?.fly?.value ?? 0;
const slugOf = (item) => item.slug ?? item.system?.slug ?? "";

/** The height of the ground under a token: the floor of the level it is on. */
function groundOf(token) {
  const bottom = token.parent?.levels?.get?.(token.level)?.elevation?.bottom;
  return Number.isFinite(bottom) ? bottom : 0;
}
/** How far above the ground a token is. */
export const heightOf = (token) => Math.max(0, (token?.elevation ?? 0) - groundOf(token));

const recordOf = (actor) => actor?.flags?.[MODULE_ID]?.[FLAG] ?? null;
const keep = (actor, record) => actor.setFlag(MODULE_ID, FLAG, { ...recordOf(actor), ...record });

/* Who flew */

/** By combatant: the round it last flew in, as seen on this computer. */
const flown = new Map();
const markOf = (combatant, round) => `${combatant.id}-${round}`;

/** A token moved: notes flying on its own turn. */
export function noteFlight(token, movement) {
  const { combatant, round, started } = game.combat ?? {};
  if (!started || combatant?.tokenId !== token.id) return;
  if ([...(movement?.passed?.waypoints ?? []), movement?.destination].some((at) => at?.action === "fly")) flown.set(combatant.id, round);
}

/** The Fly action was used, without having to move. */
export async function noteFly(actor) {
  const combatant = game.combat?.combatant;
  if (game.combat?.started && combatant?.actor === actor && actor.isOwner) await actor.setFlag(MODULE_ID, FLEW, markOf(combatant, game.combat.round));
}

const hasFlown = (combatant, round) => flown.get(combatant.id) === round || combatant.actor.flags?.[MODULE_ID]?.[FLEW] === markOf(combatant, round)
  || (combatant.token.movementHistory ?? []).slice(1).some(({ action }) => action === "fly");

/** At which height something holds it up, as said in this encounter. */
const heldOf = (actor, combat) => {
  const held = actor.flags?.[MODULE_ID]?.[HELD];
  return held && held.combat === combat?.id ? held.height : null;
};

function factsOf(combatant, round) {
  const { actor, token } = combatant;
  return { up: heightOf(token), height: token.elevation, flies: flySpeed(actor) > 0, flew: hasFlown(combatant, round), held: heldOf(actor, combatant.combat) };
}

/** Whoever acts, when it has to Fly or falls: { actor, token, combatant, up }, or null. */
export function aloft() {
  const { combatant, round, started } = game.combat ?? {};
  const { actor, token } = combatant ?? {};
  if (!fallsOn() || !started || !actor || !token || actor.isDead || CANNOT.slice(1).some((slug) => actor.hasCondition?.(slug))) return null;
  const facts = factsOf(combatant, round);
  const left = isTracking(actor) ? budgetFor(actor) - readRecord(actor).spent : null;
  return mustFly({ ...facts, left }) ? { actor, token, combatant, up: facts.up, left } : null;
}

/** Flies on the spot, for an action. */
export const hover = (actor, event) => useBasicAction(actor, "fly", event);
/** It stands on something, or is held up: nothing more is said while it stays at this height. */
export const staysUp = ({ actor, token, combatant }) => actor.setFlag(MODULE_ID, HELD, { combat: combatant.combat.id, height: token.elevation });

/* The fall */

/** Starts a fall. `why`: "turn", "down", "lost" or "gm". */
export async function startFall(token, why = "gm") {
  const { actor } = token;
  const up = heightOf(token);
  if (!fallsOn() || !actor?.isOwner || actor.isDead || !up) return;
  await keep(actor, {
    id: foundry.utils.randomID(), at: Date.now(), token: token.id, scene: token.parent.id, why, step: "falling", feet: feetOf(up), from: token.elevation, to: groundOf(token),
    dc: EDGE_DC, check: null, helps: [], soft: false, taken: null, prone: false, doneAt: null,
  });
}

/** Whether something that just happened to a creature makes it fall. Seen by one GM for all. */
function downed(actor, why) {
  if (!isLeadGM() || !fallsOn() || !actor) return;
  const record = recordOf(actor);
  if (record?.step === "falling" || (record?.doneAt && Date.now() - record.doneAt < SETTLING)) return;
  const token = actor.token ?? actor.getActiveTokens(true, true).find((one) => heightOf(one) > 0);
  if (token && heightOf(token) > 0) void startFall(token, why);
}

const givesFlight = (item) => (item.system?.rules ?? []).some((rule) => rule.key === "BaseSpeed" && /^fly(-speed)?$/.test(rule.selector ?? ""));

/** Every fall on this scene that is still news: [{ actor, token, record, result }]. */
export function falls(now = Date.now()) {
  if (!fallsOn() || !canvas.ready) return [];
  return canvas.tokens.placeables.flatMap(({ document: token, actor }) => {
    const record = recordOf(actor);
    if (!record?.id || record.token !== token.id || record.scene !== token.parent.id || now - record.at > MAX_AGE || (actor.isDead && record.step === "falling")) return [];
    return [{ actor, token, record, result: resultOf(actor, record) }];
  });
}

const isWorn = (item) => !item.isOfType?.("physical") || (item.isEquipped && item.isInvested !== false);
const canAct = (actor) => !CANNOT.some((slug) => actor.hasCondition?.(slug));

/** What softens this creature's fall, its own and what was used against this one: [{ name, less, half, none, … }]. */
export function helpsOf(actor, record) {
  const items = [...(actor.items ?? [])].filter(isWorn);
  const found = items.flatMap((item) => {
    const help = Object.hasOwn(SOFTENS, slugOf(item)) ? SOFTENS[slugOf(item)] : null;
    if (!help || (help.hand && !(actor.handsFree > 0)) || (help.acts && !canAct(actor))) return [];
    return [{ name: item.name, ...help }];
  });
  const rune = items.find((item) => item.system?.runes?.property?.includes?.(RUNE));
  if (rune) found.push({ name: rune.name, less: 10 });
  const feat = items.find((item) => item.type === "feat" && slugOf(item) === "cat-fall");
  const boots = items.find((item) => CAT_FALLS.has(slugOf(item)));
  if (feat) {
    const shorter = catFall(true, Math.min(4, (actor.skills?.acrobatics?.rank ?? 0) + (boots ? 1 : 0)));
    found.push({ name: feat.name, ...(Number.isFinite(shorter) ? { less: shorter } : { none: true }) });
  } else if (boots) found.push({ name: boots.name, less: 10 });
  // One of a name: two of the same don't add up.
  const all = [...found, ...(record.helps ?? []).map(({ slug, name }) => ({ name, ...SAVES[slug] }))];
  return all.filter(({ name }, at) => all.findIndex((one) => one.name === name) === at);
}

/** What a fall comes to as it stands. `soft`: if it ends in water or snow. */
export const resultOf = (actor, record, soft = record.soft) => fallOf({ feet: record.feet, helps: helpsOf(actor, record), check: record.check, soft });

/** What this creature has to use against this fall: feats and worn items. Spells count as they are cast. */
export function savesOf(actor, record) {
  if (!canAct(actor)) return [];
  const used = new Set((record.helps ?? []).map(({ slug }) => slug));
  return [...(actor.items ?? [])].filter((item) => {
    const slug = slugOf(item);
    if (!Object.hasOwn(SAVES, slug) || SAVES[slug].others || item.type === "spell" || item.type === "effect" || used.has(slug) || !isWorn(item)) return false;
    return record.feet >= (SAVE_FROM[slug] ?? 0) && item.system.frequency?.value !== 0;
  }).map((item) => ({ id: item.id, slug: slugOf(item), name: item.name, free: Boolean(SAVES[slugOf(item)].free) }));
}

/** Uses one of them. What it does to the fall comes with its card in the chat. */
export async function saveWith(actor, id, event) {
  const item = actor.items.get(id);
  if (!item) return;
  if (item.type === "feat") await useItemAction(actor, id, event);
  else await pay(actor, { type: SAVES[slugOf(item)].free ? "free" : "reaction" }, { label: item.name }, () => item.toMessage(event));
}

/** Something against falling came up in the chat: it counts for its user, or for whoever a spell was cast at. */
function noteSave(message) {
  if (!isLeadGM() || !fallsOn()) return;
  const { context, origin } = message.flags?.[game.system.id] ?? {};
  if (!origin?.uuid || (context?.type && context.type !== "spell-cast")) return;
  let item = null;
  try {
    ({ item } = message);
  } catch {
    // It has been deleted since.
  }
  const slug = item && slugOf(item);
  if (!slug || !Object.hasOwn(SAVES, slug)) return;
  const falling = falls().filter(({ record }) => record.step === "falling");
  const own = falling.find(({ actor }) => actor === item.actor);
  const aimed = falling.find(({ token }) => [...(message.author?.targets ?? [])].some((target) => target.document === token));
  const fall = SAVES[slug].others ? aimed ?? own ?? (falling.length === 1 ? falling[0] : null) : own;
  if (fall && !(fall.record.helps ?? []).some((one) => one.slug === slug)) void keep(fall.actor, { helps: [...(fall.record.helps ?? []), { slug, name: item.name }] });
}

const damageRoll = (damage) => new (CONFIG.Dice.rolls.find(({ name }) => name === "DamageRoll"))(`${damage}[bludgeoning]`);
const rolled = new Map();
/** A damage roll of so much: there is nothing in it to roll. */
function rollOf(damage) {
  if (!rolled.has(damage)) rolled.set(damage, damageRoll(damage).evaluateSync({ strict: false }));
  return rolled.get(damage);
}

/** What taking it does to the creature, as foresee() in ui/dealt.js has it. */
export function foreseeFall(actor, damage) {
  const what = expectedLoss(actor, rollOf(damage), new Set([FALL_DAMAGE]));
  const hp = hpAfter(actor, what.total);
  return { ...what, hp, life: hp && foreseeLife(actor, { hp, loss: what.total }) };
}

/** The reactions this creature has against a fall: [{ slug, statistic, mod, dc }]. */
export function catches(actor, record) {
  if (record.check || CANNOT.some((slug) => actor.hasCondition?.(slug))) return [];
  const [best] = [["reflex", actor.saves?.reflex?.mod], ["acrobatics", actor.skills?.acrobatics?.mod]].filter(([, mod]) => Number.isFinite(mod)).sort((a, b) => b[1] - a[1]);
  if (!best) return [];
  const [statistic, mod] = best;
  return [{ slug: "grab-an-edge", dc: record.dc }, ...(flySpeed(actor) > 0 ? [{ slug: "arrest-a-fall", dc: ARREST_DC }] : [])].map((one) => ({ ...one, statistic, mod }));
}

/** Rolls one of them, as the reaction it is. Null when the roll window was closed. */
export async function catchWith(actor, slug, event) {
  const way = catches(actor, recordOf(actor)).find((one) => one.slug === slug);
  if (!way) return null;
  const [done] = (await useBasicAction(actor, slug, event, way.statistic, undefined, undefined, { difficultyClass: { value: way.dc } })) ?? [];
  if (!done?.outcome) return null;
  const message = game.messages.contents.findLast((one) => one.actor === actor && contextOf(one)?.options?.includes(`action:${slug}`));
  await keep(actor, { check: { slug, outcome: done.outcome, total: done.roll?.total ?? null, message: message?.id ?? null } });
  return true;
}

/** The GM knows better how far it is, or how hard to hold on. */
export const setFeet = (actor, by) => keep(actor, { feet: feetOf(recordOf(actor).feet + by) });
export const setEdge = (actor, by) => keep(actor, { dc: Math.max(5, Math.min(50, recordOf(actor).dc + by)) });
/** It didn't fall after all. */
export const callOff = (actor) => actor.unsetFlag(MODULE_ID, FLAG);

/** Lands: the damage, and Prone with it. `mark`: what the card's choices about dying are kept under. */
export async function land(actor, token, { soft = false, mark }) {
  const record = recordOf(actor);
  if (record?.step !== "falling") return;
  const { damage, prone, holds } = resultOf(actor, record, soft);
  await keep(actor, { step: "done", soft, holds, doneAt: Date.now() });
  let taken = null;
  if (damage) {
    const since = game.messages.size;
    expectLife(actor, { loss: foreseeFall(actor, damage).total, message: mark });
    await actor.applyDamage({ damage: rollOf(damage), token, rollOptions: new Set([FALL_DAMAGE]) });
    taken = game.messages.contents.slice(since).findLast((message) => message.flags?.[game.system.id]?.appliedDamage?.uuid === actor.uuid) ?? null;
  }
  // What it resisted in full didn't hurt it.
  const falls = prone && (!taken || lost([taken]) > 0 || !actor.hitPoints?.value) && !actor.hasCondition("prone");
  if (falls && foreseeFall(actor, damage).total > 0) await actor.increaseCondition("prone");
  await keep(actor, { taken: taken?.id ?? null, prone: falls });
}

/** Back in the air, as before. */
export async function undoFall(actor, token) {
  const record = recordOf(actor);
  if (record?.step !== "done") return;
  const taken = game.messages.get(record.taken);
  await keep(actor, { step: "falling", taken: null, prone: false, soft: false, doneAt: Date.now() });
  if (taken) await undoDamage({}, { token, taken: [taken] });
  if (record.prone) await actor.decreaseCondition("prone", { forceRemove: true });
}

/** The token follows: down when it lands, up again when that is undone. */
function follow(actor, change, userId) {
  if (!change.flags?.[MODULE_ID]?.[FLAG]?.step) return;
  if (game.users.activeGM ? !isLeadGM() : userId !== game.user.id) return;
  const record = recordOf(actor);
  const token = game.scenes.get(record?.scene)?.tokens.get(record.token);
  if (!token) return;
  const elevation = record.step === "done" && !record.holds ? record.to : record.from;
  // Nobody walks or flies there: no reaction to it, and no cost.
  if (token.elevation !== elevation) void token.move({ elevation, action: "displace" }, { showRuler: false });
}

export function registerFalling() {
  Hooks.on("moveToken", noteFlight);
  Hooks.on(`${MODULE_ID}.flew`, (actor) => void noteFly(actor));
  Hooks.on("createChatMessage", noteSave);
  Hooks.on("updateActor", (actor, change, _options, userId) => follow(actor, change, userId));
  // The system says a turn ends on one computer.
  Hooks.on("pf2e.endTurn", (combatant, combat) => {
    const { actor, token } = combatant;
    if (!fallsOn() || !actor?.isOwner || !token || actor.isDead) return;
    const round = combatant.flags?.[game.system.id]?.roundOfLastTurnEnd ?? combat.round;
    if (dropsAtEnd(factsOf(combatant, round))) void startFall(token, "turn");
  });
  Hooks.on("createItem", (item) => {
    if (item.type === "condition" && DOWNS.has(slugOf(item)) && flySpeed(item.actor) > 0) downed(item.actor, "down");
  });
  // Once the creature has been worked out without it.
  Hooks.on("deleteItem", (item) => {
    const { actor } = item;
    if (actor && givesFlight(item)) setTimeout(() => !flySpeed(actor) && downed(actor, "lost"), 100);
  });
}
