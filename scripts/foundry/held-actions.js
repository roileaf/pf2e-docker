// What a creature got ready on its turn and still holds: a readied action, or Aid prepared for an ally. Noted on its
// combatant, so everyone sees the same, until its next turn starts. With PF2e Combater the readied action is Combater's,
// chosen in its window and used through it, and a prepared Aid is shared with it: nobody is asked twice.
import { I18N, MODULE_ID } from "../constants.js";
import { AID_DC, aidBonus, stands } from "../domain/aid.js";
import { outcomeOf } from "../domain/recovery.js";
import { lastTurnRound, mapIndex } from "../domain/economy.js";
import { combaterHolds, clearInCombater, prepareAidInCombater, readiedInCombater, useReadiedInCombater } from "./combater.js";
import { isTracking, readRecord, turnFor } from "./economy-store.js";
import { aidWithStrike, pay, useBasicAction, useItemAction } from "./use.js";

const AID = "aid";
const READY = "ready";
const QUERY = `${MODULE_ID}.aid`;
const AID_EFFECT = "other-effects.Item.AHMUpMbaVkZ5A1KX";
export const READY_COST = 2;
const say = (key, data) => game.i18n.format(`${I18N}.Held.${key}`, data ?? {});

function flagOf(combatant, key) {
  const record = combatant.flags?.[MODULE_ID]?.[key];
  const { combat } = combatant;
  return stands(record, lastTurnRound({ round: combat.round, turn: combat.turn, index: combat.turns.findIndex(({ id }) => id === combatant.id) })) ? record : null;
}

/** Whose turn it is to get something ready: its combatant, on its own running turn in a counted fight. */
export function preparing(actor) {
  const turn = isTracking(actor) ? turnFor(actor) : null;
  return turn && !turn.kind && game.combat.combatant?.id === turn.combatant.id && turn.combatant.isOwner ? turn.combatant : null;
}

const strikesOf = (actor) => (actor.system?.actions ?? []).filter((strike) => strike?.type === "strike" && strike.variants?.length);
/** What the multiple attack penalty takes off a Strike, or off another attack. */
const penalty = (map, strike) => map * (strike?.item?.traits?.has?.("agile") || strike?.item?.system?.traits?.value?.includes("agile") ? 4 : 5);
const readyStrikes = (actor) => strikesOf(actor).filter((strike) => strike.ready !== false && strike.visible !== false);

/* Aid */

/** Who can be helped, in the order they act from now: [{ actor, token, next }]. */
export function allies(combatant) {
  const { turns, turn } = combatant.combat;
  const from = Math.max(0, turn ?? 0);
  const order = [...turns.slice(from + 1), ...turns.slice(0, from)];
  return order.filter(({ actor, token, hidden }) => actor && token && !actor.isDead && !hidden && actor !== combatant.actor && actor.isAllyOf?.(combatant.actor) && ["character", "npc", "familiar"].includes(actor.type))
    .map(({ actor, token, id }) => ({ actor, token, next: id === order[0]?.id }));
}

/** Prepares to Aid someone, for an action. */
export async function prepareAid(combatant, ally) {
  const { actor } = combatant;
  if ((await pay(actor, { type: "action", value: 1 }, { label: say("Prepare") }, async () => true)) === null) return null;
  await combatant.setFlag(MODULE_ID, AID, { round: combatant.combat.round, at: Date.now(), step: "ready", ally: ally.actor.uuid, name: ally.token.name, dc: AID_DC, total: null, outcome: null, bonus: 0, how: "" });
  await prepareAidInCombater(combatant, { allyUuid: ally.actor.uuid, allyName: ally.token.name });
  ui.notifications.info(say("Prepared", { name: ally.token.name }));
  return true;
}

/** The Aid a creature prepared or gave, or null. Prepared in Combater counts too, and what was let go there is gone. */
export function aidOf(combatant) {
  const own = flagOf(combatant, AID);
  if (own?.step === "done" || !combatant.isOwner || !combaterHolds(combatant)) return own;
  const held = readiedInCombater(combatant);
  if (!held?.aid?.allyUuid) return null;
  if (own?.ally === held.aid.allyUuid) return own;
  return { round: held.round, at: 0, step: "ready", ally: held.aid.allyUuid, name: held.aid.allyName, dc: AID_DC, total: null, outcome: null, bonus: 0, how: "" };
}

/** Every Aid in the running fight that matters now: prepared for whoever acts, or just given. */
export function aids() {
  const { combat } = game;
  if (!combat?.started) return [];
  return combat.combatants.contents.filter(({ actor, token }) => actor && token).map((combatant) => ({ combatant, record: aidOf(combatant) }))
    .filter(({ record }) => record && (record.step === "done" || record.ally === combat.combatant?.actor?.uuid))
    .map((entry) => ({ ...entry, ally: fromUuidSync(entry.record.ally, { strict: false }) })).filter(({ ally }) => ally);
}

/** The checks to Aid with, best first: [{ value, label, mod, rank }]. Perception is the GM's call, so it isn't among them. */
export function aidChecks(actor) {
  const skills = Object.values(actor.skills ?? {}).map((skill) => ({ value: skill.slug, label: skill.label, mod: skill.mod, rank: skill.rank ?? 0 })).sort((a, b) => b.mod - a.mod);
  const all = actor.system?.actions ?? [];
  const strikes = readyStrikes(actor).map((strike) => ({ value: `strike:${all.indexOf(strike)}`, label: strike.label, mod: strike.totalModifier ?? 0, rank: strikeRank(actor, strike), strike: true })).sort((a, b) => b.mod - a.mod);
  return { skills, strikes };
}

const strikeRank = (actor, strike) => Number(actor.system?.proficiencies?.attacks?.[strike?.item?.category]?.rank) || 0;

/** The GM sets another DC. */
export const setAidDc = (combatant, record, dc) => combatant.setFlag(MODULE_ID, AID, { ...record, dc: Math.max(5, Math.min(50, dc)) });

/** Rolls the prepared Aid as the reaction it is, and gives the ally what came of it. Null when it wasn't rolled. */
export async function rollAid(combatant, value, event = null) {
  const record = aidOf(combatant);
  if (!record || record.step === "done") return null;
  const { actor } = combatant;
  const strike = value.startsWith("strike:") ? actor.system.actions[Number(value.slice(7))] : null;
  let result;
  if (strike) {
    const roll = await aidWithStrike(actor, Number(value.slice(7)), event, record.dc);
    result = roll && { outcome: outcomeOf(roll.degreeOfSuccess ?? roll.options?.degreeOfSuccess), total: roll.total };
  } else {
    const [done] = (await useBasicAction(actor, "aid", event, value, undefined, undefined, { difficultyClass: { value: record.dc } })) ?? [];
    result = done && { outcome: done.outcome, total: done.roll?.total ?? null };
  }
  if (!result?.outcome) return null;
  const bonus = aidBonus(result.outcome, strike ? strikeRank(actor, strike) : actor.skills?.[value]?.rank ?? 0);
  await combatant.setFlag(MODULE_ID, AID, { ...record, ...result, step: "done", at: Date.now(), bonus, how: strike?.label ?? actor.skills?.[value]?.label ?? "" });
  if (combaterHolds(combatant)) await clearInCombater(combatant);
  if (bonus) await giveAid(combatant);
  return true;
}

/** PF2e's own effect with its bonus filled in: the system adds it to the next attack roll or skill check, then removes it. */
async function applyAid(combatant) {
  const { ally, bonus, step } = combatant.flags?.[MODULE_ID]?.[AID] ?? {};
  const [actor, effect] = await Promise.all([fromUuid(ally), fromUuid(`Compendium.${game.system.id}.${AID_EFFECT}`)]);
  if (step !== "done" || ![-1, 1, 2, 3, 4].includes(bonus) || !actor || !effect) return false;
  const { _id, ...source } = effect.toObject();
  source.system.rules = source.system.rules.map((rule) => (rule.key === "ChoiceSet" ? { ...rule, selection: bonus } : rule));
  source.system.context = { ...source.system.context, origin: { actor: combatant.actor.uuid, token: combatant.token?.uuid ?? null, item: null, spellcasting: null } };
  return (await actor.createEmbeddedDocuments("Item", [source])).length > 0;
}

async function giveAid(combatant) {
  const ally = await fromUuid(combatant.flags[MODULE_ID][AID].ally);
  const gm = game.users.activeGM;
  let given = false;
  try {
    given = ally?.isOwner ? await applyAid(combatant) : gm ? await gm.query(QUERY, { combat: combatant.combat.id, combatant: combatant.id }) : false;
  } catch (error) {
    console.warn(`${MODULE_ID} | aid`, error);
  }
  if (!given) ui.notifications.warn(say("NotGiven", { name: ally?.name ?? "" }));
}

/** The GM's computer gives the bonus to an ally the helper doesn't own. It reads what was rolled for itself. */
export function registerAid() {
  CONFIG.queries[QUERY] = async ({ combat, combatant }) => {
    const found = game.user.isGM ? game.combats.get(combat)?.combatants.get(combatant) : null;
    return found ? applyAid(found) : false;
  };
}

/* Ready */

const SINGLE = ["stride", "step", "interact", "raise-a-shield", "take-cover", "drop-prone", "leap", "trip", "grapple", "shove", "disarm", "reposition", "demoralize", "feint", "create-a-diversion", "tumble-through", "seek", "hide", "sneak", "point-out", "command-an-animal"];

const isAttack = (slug) => [...(game.pf2e.actions.get(slug)?.traits ?? [])].includes("attack");

/** What can be readied: { strikes, basics, items }, each [{ kind, key, label, img }]. A single action or a free one. */
export function readyChoices(actor) {
  const basics = SINGLE.map((slug) => game.pf2e.actions.get(slug)).filter(Boolean).map((action) => ({ kind: "basic", key: action.slug, label: game.i18n.localize(action.name) }));
  const map = mapIndex(readRecord(actor));
  const items = [...(actor.itemTypes.action ?? []), ...(actor.itemTypes.feat ?? [])].filter((item) => item.system.actionType?.value === "action" && item.system.actions?.value === 1)
    .map((item) => ({ kind: "item", key: item.id, label: item.name, img: item.img }));
  return {
    strikes: readyStrikes(actor).map((strike) => ({ kind: "strike", key: strike.item.id, slug: strike.slug, label: strike.label, img: strike.imageUrl ?? strike.item.img, lost: penalty(map, strike) })),
    basics, items: items.filter((item, i) => items.findIndex(({ label }) => label === item.label) === i),
  };
}

/** Readies an action for 2 of the turn's. The turn is the caller's to end. */
export async function readyAction(combatant, { kind, key, label, slug = "", img = "" }) {
  const { actor } = combatant;
  const map = mapIndex(readRecord(actor));
  if ((await pay(actor, { type: "action", value: READY_COST }, { label: say("Ready") }, async () => true)) === null) return null;
  await combatant.setFlag(MODULE_ID, READY, { round: combatant.combat.round, at: Date.now(), kind, key, slug, label, img, map });
  return true;
}

/** What a creature has readied: { label, img, lost (its attack penalty), strike, at, combater }, or null. */
export function readiedBy(combatant) {
  if (combatant.isOwner && combaterHolds(combatant)) {
    const held = readiedInCombater(combatant);
    if (!held || held.aid) return null;
    const strike = held.strike ? strikesOf(combatant.actor).find(({ slug }) => slug === held.strike) : null;
    return { label: strike?.label ?? held.label, slug: held.strike ?? "", img: strike?.imageUrl ?? strike?.item?.img ?? "", lost: held.strike ? penalty(held.mapIndex, strike) : 0, strike: Boolean(held.strike), at: 0, round: held.round, combater: true };
  }
  const own = flagOf(combatant, READY);
  if (!own) return null;
  const strike = own.kind === "strike";
  const attack = strike || (own.kind === "basic" && isAttack(own.key));
  return { ...own, strike, lost: attack ? penalty(own.map, strike ? strikesOf(combatant.actor).find(({ item }) => item?.id === own.key) : null) : 0 };
}

export const readied = () => (game.combat?.started ? game.combat.combatants.contents.filter(({ actor, token }) => actor && token).map((combatant) => ({ combatant, ready: readiedBy(combatant) })).filter(({ combatant, ready }) => ready && combatant !== game.combat.combatant) : []);

/** Uses it as the creature's reaction. It stays readied when the roll window was closed. */
export async function useReadied(combatant, event = null) {
  if (combaterHolds(combatant)) return useReadiedInCombater(combatant, event);
  const { actor } = combatant;
  const ready = flagOf(combatant, READY);
  if (!ready) return null;
  const { kind, key, slug, label, map } = ready;
  let done;
  if (kind === "strike") {
    const strike = strikesOf(actor).find((entry) => entry.item?.id === key && entry.slug === slug) ?? strikesOf(actor).find((entry) => entry.item?.id === key);
    if (!strike) return void ui.notifications.warn(say("Missing", { name: label }));
    done = await pay(actor, { type: "reaction" }, { label }, () => strike.variants[Math.min(map, strike.variants.length - 1)].roll({ event }));
  } else if (kind === "basic") {
    done = await useBasicAction(actor, key, event, undefined, isAttack(key) ? map : undefined);
  } else if (kind === "item") done = await useItemAction(actor, key, event);
  else done = await pay(actor, { type: "reaction" }, { label }, async () => true);
  if (done !== null) await combatant.unsetFlag(MODULE_ID, READY);
  return done;
}

/** Lets it go. Nothing is spent. */
export const letReadiedGo = (combatant) => (combaterHolds(combatant) ? clearInCombater(combatant) : combatant.unsetFlag(MODULE_ID, READY));
