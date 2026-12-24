// Repair, from the check to the item's Hit Points: PF2e's own amounts, but put on the item right away instead of waiting
// behind a button in the chat. A player can't change what another player's character carries: the GM's computer does.
import { I18N, MODULE_ID } from "../constants.js";
import { levelDC, MAX_DC_LEVEL } from "../domain/dc.js";
import { outcomeOf } from "../domain/recovery.js";
import { isRepairable, REPAIR_HARM, repairAmount, repairedTo } from "../domain/repair.js";
import { setting } from "../settings.js";
import { forgetChoice, noteChoice } from "./break.js";
import { momentOf } from "./moment.js";

const QUERY = `${MODULE_ID}.repair`;
const OPTION = "action:repair";
const KIT = /^repair(?:ers?)?-(?:tool)?kit/;
const say = (key, data) => game.i18n.format(`${I18N}.Repair.${key}`, data ?? {});

/** What this user is repairing, by the card's id. Nobody else needs it: the rolls are in the chat. */
const repairs = new Map();
const rolling = new Set();
const changed = () => Hooks.callAll(`${MODULE_ID}.cards`);

/** An item's Hit Points: { value, max, bt, broken, destroyed }, or null for something that has none. */
export function itemHp(item) {
  const { value, max, brokenThreshold } = item?.system?.hp ?? {};
  return max > 0 ? { value, max, bt: brokenThreshold ?? Math.floor(max / 2), broken: Boolean(item.isBroken), destroyed: Boolean(item.isDestroyed) || value <= 0 } : null;
}

export const needsRepair = (item) => isRepairable(itemHp(item));

/** Repair takes 10 minutes: not in a fight. */
export const mayRepair = (actor) => momentOf(actor) === "explore";

/** What someone carries that can be repaired, the broken first. */
export const damagedItems = (actor) => [...(actor?.inventory?.contents ?? [])].filter(needsRepair).sort((a, b) => Number(b.isBroken) - Number(a.isBroken) || a.name.localeCompare(b.name));

/** The check to repair an item with: { mod, rank, dc, quick, kit }. */
export function repairCheck(actor, item) {
  const level = Math.max(0, Math.min(MAX_DC_LEVEL, item.level ?? 0));
  return {
    mod: actor.skills?.crafting?.mod ?? 0,
    rank: actor.skills?.crafting?.rank ?? 0,
    dc: levelDC(level, { pwol: Boolean(game.pf2e.settings?.variants?.pwol?.enabled) }),
    quick: Boolean(actor.itemTypes?.feat?.some?.((feat) => feat.slug === "quick-repair")),
    kit: Boolean(actor.inventory?.contents?.some?.((owned) => KIT.test(owned.slug ?? ""))),
  };
}

export const repairsNow = () => [...repairs.values()].flatMap((record) => {
  const [actor, item] = [record.actor, record.item].map((uuid) => fromUuidSync(uuid, { strict: false }));
  // Repaired, or damaged more, by other means: what is left to roll follows the item.
  if (!actor || !item || (record.step === "roll" && !needsRepair(item))) return [];
  return [{ record, actor, item }];
});

/** Offers the check on a card above the dock. Without those cards, PF2e's own Repair. */
export function startRepair(actor, item, event = null) {
  if (!actor?.isOwner || !needsRepair(item)) return undefined;
  if (!mayRepair(actor)) return void ui.notifications.warn(say("NotInFight"));
  if (!setting("incomingEnabled") || !setting("incomingShow")) return game.pf2e.actions.repair({ actors: [actor], item, event });
  for (const [id, record] of repairs) if (record.item === item.uuid && record.actor === actor.uuid) repairs.delete(id);
  const id = `repair-${foundry.utils.randomID()}`;
  repairs.set(id, { id, actor: actor.uuid, item: item.uuid, at: Date.now(), step: "roll" });
  return changed();
}

const contextOf = (message) => message?.flags?.[game.system.id]?.context;
const lastRepair = (actor) => game.messages.contents.findLast((message) => contextOf(message)?.options?.includes(OPTION) && message.actor === actor) ?? null;

async function setHp(item, value) {
  if (item.isOwner) return Boolean(await item.update({ "system.hp.value": value }));
  const gm = game.users.activeGM;
  try {
    if (gm && (await gm.query(QUERY, { item: item.uuid, value }))) return true;
  } catch (error) {
    console.warn(`${MODULE_ID} | repair`, error);
  }
  ui.notifications.warn(say("NoGM", { name: item.name }));
  return false;
}

/** The GM's computer changes what the one who repairs doesn't own. */
export function registerRepair() {
  CONFIG.queries[QUERY] = async ({ item: uuid, value }) => {
    const item = game.user.isGM ? await fromUuid(uuid) : null;
    const hp = itemHp(item);
    if (!hp || !item.actor?.hasPlayerOwner || !Number.isFinite(value)) return false;
    await item.update({ "system.hp.value": Math.max(0, Math.min(hp.max, Math.trunc(value))) });
    return true;
  };
}

/** Does what a result says. A reroll starts again from the Hit Points before the first. */
async function settle(record, { outcome, ...result }) {
  const [actor, item] = await Promise.all([fromUuid(record.actor), fromUuid(record.item)]);
  const hp = itemHp(item);
  if (!actor || !hp) return;
  const from = record.step === "done" ? record.from : hp.value;
  const speaker = ChatMessage.implementation.getSpeaker({ actor });
  const heal = repairAmount(outcome, actor.skills?.crafting?.rank ?? 0);
  const hardness = item.system.hardness ?? 0;
  let harm = 0;
  if (outcome === "criticalFailure") {
    const roll = await new Roll(REPAIR_HARM).evaluate();
    harm = roll.total;
    await roll.toMessage({ speaker, flavor: say("DamageTo", { name: item.name }), flags: { [game.system.id]: { suppressDamageButtons: true } } });
  }
  const to = repairedTo({ from, max: hp.max, heal, harm, hardness });
  if (to !== hp.value && !(await setHp(item, to))) return;
  if (to !== from) {
    const text = to > from ? game.i18n.format("PF2E.Actions.Repair.Chat.ItemRepaired", { itemName: item.name, repairedDamage: to - from, afterRepairHitPoints: to, maximumHitPoints: hp.max })
      : game.i18n.format("PF2E.Actions.Repair.Chat.ItemDamaged", { itemName: item.name, damageDealt: from - to, afterDamageHitPoints: to, maximumHitPoints: hp.max });
    await ChatMessage.implementation.create({ content: foundry.utils.escapeHTML(text), speaker });
  }
  repairs.set(record.id, { ...record, ...result, outcome, step: "done", at: Date.now(), from, to, harm, hardness });
  await noteChoice(actor, "repair", { detail: item.name, total: result.total, outcome, gain: to === from ? "" : say("Hp", { n: `${to > from ? "+" : "−"}${Math.abs(to - from)}` }) });
  changed();
}

async function rollThen(record, roll) {
  if (rolling.has(record.actor)) return null;
  rolling.add(record.actor);
  try {
    const result = await roll(await fromUuid(record.actor), await fromUuid(record.item));
    if (result?.outcome) await settle(record, result);
    return result ?? null;
  } finally {
    rolling.delete(record.actor);
  }
}

/** Rolls Crafting against the item's DC and does what it says. Null when the roll window was closed. */
export const rollRepair = (record, event = null) => rollThen(record, async (actor, item) => {
  const roll = await actor.skills.crafting.roll({
    dc: { value: repairCheck(actor, item).dc, visibility: "all" },
    extraRollOptions: [OPTION, ...[...(item.traits ?? [])].map((trait) => `target:trait:${trait}`)],
    label: say("Title", { name: item.name }),
    event,
  });
  return roll && { outcome: outcomeOf(roll.degreeOfSuccess ?? roll.options?.degreeOfSuccess), total: roll.total, message: lastRepair(actor)?.id ?? null, rerolled: false };
});

/** Whether this user may roll it again with a Hero Point. */
export function mayRerollRepair(actor, record) {
  const message = record.message && game.messages.get(record.message);
  return Boolean(message && !record.rerolled && ["failure", "criticalFailure"].includes(record.outcome) && actor.system?.resources?.heroPoints?.value > 0 && (message.isAuthor || game.user.isGM));
}

const fromReroll = (message) => ({ outcome: contextOf(message).outcome, total: message.rolls[0]?.total ?? null, message: message.id, rerolled: true });

export function rerollRepair(record) {
  const old = game.messages.get(record.message);
  if (!old) return undefined;
  return rollThen(record, async (actor) => {
    await game.pf2e.Check.rerollFromMessage(old, { resource: "hero-points" });
    const message = lastRepair(actor);
    return message && message !== old && contextOf(message).isReroll ? fromReroll(message) : null;
  });
}

/** Rerolled from the chat instead: the new result counts too. */
export async function noteRepairRoll(message, userId) {
  const context = contextOf(message);
  if (userId !== game.user.id || !context?.isReroll || !context.options?.includes(OPTION) || rolling.has(message.actor?.uuid)) return;
  const record = [...repairs.values()].findLast((entry) => entry.step === "done" && entry.actor === message.actor?.uuid);
  if (record && !record.rerolled) await settle(record, fromReroll(message));
}

/** Another 10 minutes on the same item. */
export async function againRepair(record) {
  startRepair(await fromUuid(record.actor), await fromUuid(record.item));
}

/** As it was before. */
export async function undoRepair(record) {
  const item = await fromUuid(record.item);
  if (!item || !(await setHp(item, record.from))) return;
  repairs.delete(record.id);
  await forgetChoice(await fromUuid(record.actor), "repair");
  changed();
}
