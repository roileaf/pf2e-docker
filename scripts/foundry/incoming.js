// Saves asked of targeted creatures, with the system: reads them from the chat, and rolls and takes damage the way the
// chat's own buttons do. What the messages add up to is in domain/incoming.js, the cards are in ui/incoming.js.
import { MODULE_ID } from "../constants.js";
import { SAVE_TYPES, dealtOf, hitsOf, incomingCards } from "../domain/incoming.js";
import { pressPrompt, promptFact } from "./afflictions.js";
import { endCards } from "../domain/end-turn.js";
import { struck } from "./dealt.js";
import { endedTurns, flatFact, persistentFact } from "./end-turn.js";
import { isTracking, readRecord } from "./economy-store.js";
import { runUntracked } from "./untracked.js";
import { pay } from "./use.js";

const TOOLBELT = "pf2e-toolbelt";
const LOOK_BACK = 60;
const MAX_AGE = 10 * 60 * 1000;
// The system marks a chat card from actually casting with this, not one that only shows the spell.
const CAST = "origin:action:slug:cast-a-spell";
// Kept in the roll's options, so a Hero Point's reroll still belongs to its card.
const FOR_CARD = "docker:save-for:";
const FOR_DAMAGE = "docker:damage-from:";
// The system's mark on a reroll that cost a point.
const REROLLED = "check:reroll:";
const ASKS = /spell-save|@Check\[|inline-check/;
// Class features by which a legendary save takes half damage on a failure.
const SPARING = new Set(["TuL0UfqH14MtqYVh", "XFcCeBYqeXgfiA84", "rpLPCkTXCZlQ51SR", "BTpL6XvMk4jvVYYJ", "syEkISIi0F9946zo", "Kj59CmXnMJDKXKWx", "mRobjNNsABQdUUZq", "Hw6Ji7Fgx0XkVkac", "5LOARurr4qWkfS9K", "i3qjbhL7uukg9I80"]
  .map((id) => `Compendium.pf2e.classfeatures.Item.${id}`));

const PHYSICAL = new Set(["bludgeoning", "piercing", "slashing"]);
const BLOCK = "shield-block";

const flagsOf = (message) => message.flags?.[game.system.id] ?? {};
const after = (options, prefix) => [...(options ?? [])].find((option) => option.startsWith(prefix))?.slice(prefix.length) ?? null;
const tokenAt = (uuid) => (typeof uuid === "string" ? fromUuidSync(uuid, { strict: false }) : null);

/** Whether a message is a spell being cast, not only shown. */
export const isCast = (message) => Boolean(flagsOf(message).origin?.rollOptions?.includes(CAST));

/** Keeps whom the author targets on a message that asks for a save. */
export function keepTargets(message) {
  if (message.author?.id !== game.user.id || message.rolls?.length || !ASKS.test(message.content ?? "")) return;
  const targets = [...(game.user.targets ?? [])].map((token) => token.document?.uuid).filter(Boolean);
  if (targets.length) message.updateSource({ [`flags.${MODULE_ID}.targets`]: targets });
}

/**
 * An area placed for a spell or the like: whoever is in it is whom it is about, instead of those targeted before.
 * Toolbelt picks them in a window of its own where its Target Helper is on.
 */
export async function targetArea(region) {
  const message = game.messages.get(region.flags?.[game.system.id]?.messageId);
  if (!message || message.rolls?.length || helperOf(message) || !message.canUserModify(game.user, "update") || !savesOf(message).length) return;
  const inside = region.parent.tokens.filter((token) => token.actor && !token.actor.isDead && token.testInsideRegion(region));
  await message.setFlag(MODULE_ID, "targets", inside.map((token) => token.uuid));
}

// The saves each message asks for, read off the page: only there are inline checks worked out.
const asked = new Map();

/** Reads the saves off a message as it is drawn. True when it asks for any. */
export function readSaves(message, html) {
  const found = [];
  const add = (type, dc, basic) => {
    if (SAVE_TYPES.includes(type) && Number.isFinite(dc) && !found.some((save) => save.type === type && save.dc === dc)) found.push({ type, dc, basic });
  };
  if (!message.rolls?.length) {
    const spell = message.item?.type === "spell" ? message.item : null;
    for (const button of html.querySelectorAll?.('[data-action="spell-save"]') ?? []) add(button.dataset.save, Number(button.dataset.dc || NaN), Boolean(spell?.system.defense?.save?.basic));
    // A spell's text can name its save again: the button counts.
    if (!found.length) for (const link of html.querySelectorAll?.(".message-content .inline-check[data-pf2-check]") ?? []) {
      const { pf2Check, pf2Dc, pf2Adjustment, pf2RollOptions, against, itemUuid, rollerRole, pf2Roller } = link.dataset;
      if (rollerRole === "origin" || pf2Roller === "self") continue;
      const dc = pf2Dc ? Number(pf2Dc) : against && itemUuid ? fromUuidSync(itemUuid, { strict: false })?.actor?.getStatistic?.(against)?.dc?.value : NaN;
      add(pf2Check, Number(dc) + (Number(pf2Adjustment) || 0), (pf2RollOptions ?? "").split(",").includes("damaging-effect"));
    }
  }
  if (found.length) asked.set(message.id, found);
  else asked.delete(message.id);
  return found.length > 0;
}

/** Toolbelt's Target Helper keeps its own targets, saves and taken damage on the message. */
const helperOf = (message) => (game.modules.get(TOOLBELT)?.active ? message.flags?.[TOOLBELT]?.targetHelper ?? null : null);

const sparesFailure = (actor, type, unadjusted) => unadjusted === "failure" && actor?.type === "character" && actor.saves?.[type]?.rank === 4
  && actor.itemTypes.feat.some((feat) => SPARING.has(feat.sourceId));

const HELPER_REROLLS = { hero: "hero-points", mythic: "mythic-points" };

function helperSave(helper, token) {
  for (const { statistic, saves } of Object.values(helper?.saveVariants ?? {})) {
    const save = saves?.[token.id];
    if (save) return { type: statistic, total: save.value, outcome: save.success, rerolled: Boolean(save.rerolled), rerolledWith: HELPER_REROLLS[save.rerolled?.type] ?? null, spared: sparesFailure(token.actor, statistic, save.unadjustedOutcome), message: null, helper: true };
  }
  return null;
}

/** The saves a message asks for: as read off the page, or as Toolbelt has them where it draws its own card. */
const savesOf = (message) => asked.get(message.id) ?? Object.values(helperOf(message)?.saveVariants ?? {}).map(({ statistic, dc, basic }) => ({ type: statistic, dc, basic: Boolean(basic) }));

/** Whom a message is about, one row for each creature, with the saves Toolbelt has for them. */
function targetsOf(message, uuids) {
  const { item, actor: caster } = message;
  const heals = item?.type === "spell" && Object.values(item.system.damage ?? {}).some((part) => [...(part.kinds ?? [])].includes("healing"));
  const seen = new Set();
  return uuids.map(tokenAt).filter((token) => {
    const actor = token?.actor;
    if (!actor?.saves || seen.has(actor.uuid)) return false;
    seen.add(actor.uuid);
    // Heal and the like: only those it harms save against it.
    return !(heals && caster && actor.alliance === caster.alliance);
  }).map((token) => ({ actor: token.actor.uuid, token, save: helperSave(helperOf(message), token) }));
}

function cardFact(message) {
  const { origin } = flagsOf(message);
  const { item } = message;
  // A spell only shown in the chat asks nothing of anyone.
  const shown = item?.type === "spell" && !isCast(message);
  const helper = helperOf(message);
  const uuids = helper?.targets?.length ? helper.targets : message.getFlag(MODULE_ID, "targets") ?? [];
  const parts = item?.type === "spell" ? Object.values(item.system.damage ?? {}) : [];
  const caster = message.actor;
  const targets = shown ? [] : targetsOf(message, uuids);
  return {
    kind: "card", id: message.id, message, item: origin?.uuid ?? null, name: item?.name ?? "", img: item?.img ?? caster?.img ?? null,
    caster, casterToken: message.token ?? null, saves: savesOf(message), targets, damaging: parts.length > 0,
  };
}

/** The creature an attack's physical damage is about to land on, or null. */
function hitOf(message) {
  const { context } = flagsOf(message);
  if (context?.sourceType !== "attack") return null;
  const token = tokenAt(context.target?.token);
  const roll = message.rolls[0];
  if (!token?.actor || !roll?.instances?.some((instance) => !instance.persistent && PHYSICAL.has(instance.type))) return null;
  return { actor: token.actor.uuid, token, message, damage: { message }, total: roll.total, name: message.item?.name ?? "", img: message.item?.img ?? message.actor?.img ?? null, caster: message.actor, casterToken: message.token ?? null };
}

/** An attack's damage and the creatures it is about, for the GM. Null for anything else. */
function dealtFact(message, helper) {
  const { context } = flagsOf(message);
  if (!game.user.isGM || context?.sourceType !== "attack" || typeof message.rolls[0]?.alter !== "function") return null;
  const tokens = (uuids) => (uuids ?? []).map(tokenAt).filter(Boolean);
  const rows = struck(message, { target: tokenAt(context.target?.token), targets: tokens(helper?.targets), splashed: tokens(helper?.splashTargets), applied: helper?.applied });
  if (!rows.length) return null;
  return { message, damage: { message }, total: message.rolls[0].total, name: message.item?.name ?? "", img: message.item?.img ?? message.actor?.img ?? null, caster: message.actor, casterToken: message.token ?? null, rows };
}

function factOf(message) {
  if (message.isContentVisible === false) return null;
  const end = persistentFact(message) ?? flatFact(message);
  if (end) return end;
  const prompt = promptFact(message);
  if (prompt) return prompt;
  const { context, origin } = flagsOf(message);
  const item = origin?.uuid ?? null;
  const actor = message.actor?.uuid ?? null;
  if (context?.type === "saving-throw") {
    const type = SAVE_TYPES.find((save) => context.domains?.includes(save)) ?? null;
    const card = after(context.options, FOR_CARD);
    return { kind: "save", id: message.id, message, actor, type, item, card, trait: Boolean(context.options?.some((option) => option.startsWith("item:trait:"))), total: message.rolls[0]?.total, outcome: context.outcome ?? null, rerolled: Boolean(context.isReroll), rerolledWith: after(context.options, REROLLED), spared: sparesFailure(message.actor, type, context.unadjustedOutcome) };
  }
  if (context?.type === "damage-taken") {
    // Taken back: as if it never landed.
    if (flagsOf(message).appliedDamage?.isReverted) return null;
    return { kind: "taken", actor, item, message, damage: after(context.options, FOR_DAMAGE) };
  }
  if (message.isDamageRoll && context?.type !== "damage-taken") {
    const helper = helperOf(message);
    const done = Object.entries(helper?.applied ?? {}).filter(([, rolls]) => rolls?.[0]).map(([id]) => id);
    // Toolbelt moves its targets and saves from the spell's card to the damage.
    const targets = targetsOf(message, helper?.targets ?? []);
    const dealt = dealtFact(message, helper);
    return { kind: "damage", id: message.id, message, item, targets, hit: hitOf(message), dealt, applied: targets.filter(({ token }) => done.includes(token.id)).map(({ actor }) => actor) };
  }
  // What asks for no save matters too: the item used again on nobody.
  return message.rolls?.length || !item && !savesOf(message).length ? null : cardFact(message);
}

/** What lately came at creatures, oldest first: { cards, hits, dealt, ends }: saves asked for, attacks to block, attacks' damage for the GM, turns' ends. */
export function incoming(now = Date.now()) {
  const recent = game.messages.contents.slice(-LOOK_BACK).filter((message) => now - message.timestamp < MAX_AGE);
  const facts = recent.map(factOf).filter(Boolean);
  return { cards: incomingCards(facts), hits: hitsOf(facts), dealt: dealtOf(facts), ends: endCards(facts, endedTurns(MAX_AGE)) };
}

const blockItem = (actor) => actor?.items?.find((item) => (item.type === "feat" || item.type === "action") && (item.slug ?? game.pf2e.system.sluggify(item.name)) === BLOCK) ?? null;

/** The shield a creature could Shield Block with right now, or null: raised, whole, and it knows how. */
export function blockingShield(actor) {
  const shield = actor?.attributes?.shield;
  if (!shield?.raised || shield.broken || shield.destroyed || !blockItem(actor)) return null;
  return { name: shield.name, hardness: shield.hardness, hp: shield.hp.value, bt: shield.brokenThreshold };
}

export const reactionSpent = (actor) => isTracking(actor) && Boolean(readRecord(actor).reactionUsed);

/** Takes a hit on the shield, which uses the reaction. `untracked`: without counting it. */
export function shieldBlock(hit, { untracked = false } = {}) {
  const { actor } = hit.token;
  const use = () => pay(actor, { type: "reaction" }, { label: blockItem(actor)?.name ?? "" }, () => takeDamage(hit, hit, 1, { block: true }));
  return untracked ? runUntracked(actor, use) : use();
}

/** Whether this user may see DCs and degrees, going by the system's settings. */
export const seesDc = (card) => Boolean(game.user.isGM || game.pf2e.settings.metagame.dcs || card.caster?.hasPlayerOwner);
export const seesDegree = () => Boolean(game.user.isGM || game.pf2e.settings.metagame.results);

/** Whoever used it, by the name this user may know. */
export function casterName(card) {
  const token = card.casterToken;
  if (!game.user.isGM && token && game.pf2e.settings.tokens.nameVisibility && !token.playersCanSeeName) return "";
  return token?.name ?? card.caster?.name ?? "";
}

/** The players who roll for a creature: the one it is assigned to, else all who own it. Only those here now. */
export function rollersOf(actor) {
  const players = game.users.filter((user) => user.active && !user.isGM);
  const own = players.filter((user) => user.character && (user.character === actor || user.character.familiar === actor));
  return own.length ? own : players.filter((user) => actor.testUserPermission(user, "OWNER"));
}

/**
 * Which of Toolbelt's rows with a creature's name is its own, as the rows don't say: they are sorted with this user's
 * first, and those of one name stay in the order they were targeted. `targets`: { uuid, name, players, own }.
 */
export function helperRow(targets, uuid) {
  const self = targets.find((target) => target.uuid === uuid);
  if (!self) return -1;
  const twins = targets.filter((target) => target.name === self.name);
  // Creatures of players come after the GM's own, and before others' for a player.
  const rank = (target) => (game.user.isGM ? Number(target.players) : 2 * Number(!target.own) + Number(!target.players));
  return twins.sort((a, b) => rank(a) - rank(b)).indexOf(self);
}

/** Toolbelt's own button for this target, so the save or damage is kept where its chat card looks for it. */
function helperButton(message, token, selector) {
  const helper = message && helperOf(message);
  if (!helper) return null;
  const targets = [...(helper.targets ?? []), ...(helper.splashTargets ?? [])].map(tokenAt).filter(Boolean)
    .map((target) => ({ uuid: target.uuid, name: target.name, players: Boolean(target.hasPlayerOwner), own: Boolean(target.isOwner) }));
  const at = helperRow(targets, token.uuid);
  if (at < 0) return null;
  for (const log of [ui.chat?.element, ui.chat?.popout?.element]) {
    const rows = [...(log?.querySelectorAll(`[data-message-id="${message.id}"] .target-row`) ?? [])].filter((row) => row.querySelector(".name")?.textContent.trim() === token.name);
    const button = rows[at]?.querySelector(selector);
    if (button) return button;
  }
  return null;
}

/** The one roll of its damage a card's message offers, where this user sees it: { button, formula }, or null. */
export function damageRoller(card) {
  for (const log of [ui.chat?.element, ui.chat?.popout?.element, document.querySelector("#chat-notifications")]) {
    const message = log?.querySelector(`[data-message-id="${card.id}"]`);
    const spell = message?.querySelector('[data-action="spell-damage"]');
    if (spell) return { button: spell, formula: "" };
    const links = [...(message?.querySelectorAll("a.inline-roll[data-damage-roll]:not([data-persistent])") ?? [])];
    // Several are for the reader to pick from.
    if (links.length === 1) return { button: links[0], formula: links[0].textContent.trim() };
  }
  return null;
}

export const rollDamage = (card, shiftKey = false) => {
  const roller = damageRoller(card);
  return roller && press(roller.button, shiftKey);
};

const press = (button, shiftKey = false) => button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey }));
/** The card itself, then the damage: Toolbelt moves its rows there. */
const helperSaveButton = (card, token, action) => helperButton(card.message, token, `[data-action="${action}"]`) ?? helperButton(card.damage?.message, token, `[data-action="${action}"]`);

/** Rolls a save. `quick`: without the system's window for modifiers. */
export async function rollSave(card, row, save, { event = null, quick = false } = {}) {
  // Shift turns the roll window around: it skips one only for who has them on.
  if (card.affliction) return void pressPrompt(card.message, quick ? game.user.settings?.showCheckDialogs !== false : Boolean(event?.shiftKey));
  const button = helperSaveButton(card, row.token, "roll-save");
  if (button) return void press(button, Boolean(event?.shiftKey));
  const statistic = row.token.actor?.saves?.[save.type];
  await statistic?.check.roll({
    ...(event ? { event } : {}),
    ...(quick ? { skipDialog: true } : {}),
    dc: { value: save.dc },
    item: card.message.item ?? null,
    origin: card.caster ?? null,
    token: row.token,
    extraRollOptions: [`${FOR_CARD}${card.id}`, ...(save.basic ? ["damaging-effect"] : [])],
  });
}

/** What `share` of the damage comes to, before resistances and weaknesses. Null when this user can't see the roll. */
export function damageOf(card, share) {
  const roll = card.damage?.message.rolls[0];
  return typeof roll?.alter === "function" ? roll.alter(share, 0).total : null;
}

/** What an attack's damage is applied with, as the chat's damage buttons do: { clone, rollOptions }. */
export function applyOptions(message, token) {
  const { actor } = token;
  const options = [...(flagsOf(message).context?.options ?? [])];
  const origin = options.filter((option) => option.startsWith("self:")).map((option) => option.replace(/^self/, "origin"));
  if (actor.alliance && message.actor) origin.push(`origin:${actor.alliance === message.actor.alliance ? "ally" : "enemy"}`);
  const own = message.item?.isOfType?.("affliction", "condition", "effect") ? message.item.getRollOptions("item") : [];
  const clone = actor.getContextualClone(origin, []);
  return { clone, rollOptions: new Set([...options.filter((option) => !/^(?:self|target)(?::|$)/.test(option)), ...own, ...origin, ...clone.getSelfRollOptions(), `${FOR_DAMAGE}${message.id}`]) };
}

/** Takes `share` of the card's damage, as the chat's damage buttons do. `index`: which of the message's rolls, as splash is one of its own. */
export async function takeDamage(card, row, share, { block = false, index = 0 } = {}) {
  const { message } = card.damage;
  const button = helperButton(message, row.token, `${index ? `[data-target-roll-index="${index}"] ` : ""}[data-multiplier="${share}"]`);
  if (button) {
    // It reads the chat's own Shield Block switch as it is clicked.
    CONFIG.PF2E.chatDamageButtonShieldToggle = block;
    press(button);
    CONFIG.PF2E.chatDamageButtonShieldToggle = false;
    return;
  }
  const { actor } = row.token;
  const roll = message.rolls[index];
  if (!actor?.isOwner || typeof roll?.alter !== "function") return;
  const { clone, rollOptions } = applyOptions(message, row.token);
  await clone.applyDamage({
    damage: roll.alter(share, 0),
    token: row.token,
    item: message.item,
    rollOptions,
    shieldBlockRequest: block,
    outcome: flagsOf(message).context?.outcome,
  });
}

const REROLLS = { "hero-points": "heroPoints", "mythic-points": "mythicPoints" };

/** What this user can still reroll a save with: [{ resource, left }]. */
export function rerollsOf(row) {
  const { actor } = row.token;
  if (row.fixed || !(row.save?.helper || row.save?.message?.isAuthor) || row.save.rerolled || actor?.type !== "character") return [];
  return Object.entries(REROLLS).map(([resource, key]) => ({ resource, left: actor.system.resources?.[key]?.value ?? 0 })).filter(({ left }) => left > 0);
}

export function reroll(card, row, resource) {
  if (row.save.message) return game.pf2e.Check.rerollFromMessage(row.save.message, { resource });
  // Toolbelt asks in a window of its own which reroll it is.
  const button = helperSaveButton(card, row.token, "reroll-save");
  return button ? void press(button) : undefined;
}
