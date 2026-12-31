// Skill actions rolled against someone, read from the chat, and doing what their results say: the condition or effect,
// the damage, letting go. What each action does is in domain/skill-results.js, the cards are in ui/skill-results.js.
// What was done is kept on the creature it was done to, so the GM and its player see the same and can take it back.
import { I18N, MODULE_ID } from "../constants.js";
import { DEGREES } from "../domain/incoming.js";
import { asksForSave, saveEffects } from "../domain/save-effects.js";
import { SKILL_RESULTS, lastingTurns, partsOf, skillActionOf, textParts } from "../domain/skill-results.js";
import { setting } from "../settings.js";
import { readBuff, castAs } from "./buffs.js";
import { nameHidden } from "./creature.js";
import { besides, cleave, readCritSpec } from "./crit-spec.js";
import { lost, undoDamage } from "./dealt.js";
import { holdAgain, holderOf, holdOn, release } from "./escape.js";
import { followUp, holdCard, keepHold, readFollowUp, unkeepHold } from "./follow-ups.js";
import { FOR_CARD, FOR_DAMAGE, REROLLED, after, rollSave, takeShare } from "./incoming.js";
import { burnOf, endBurn, readHelp } from "./persistent-help.js";
import { become, settleStable } from "./recovery.js";
import { damageByAutomations } from "./automations.js";
import { DAMAGE, contextOf, damageFor, rollerOf, targetOf } from "./roll-facts.js";
import { onIt, valueOf, vocabulary } from "./save-results.js";
import { uuidHere } from "./system.js";

const FLAG = "skillGiven";
/** On what is made here: { card, key, by, once, against }. */
const MADE = "skill";
/** The target of a roll the system notes none for: First Aid, Treat Poison. */
const AT = "skillTarget";
const LOOK_BACK = 60;
// Decided there and then: a player's that nobody used is out of the way for the next. The GM's stay.
const MAX_AGE = 3 * 60 * 1000;
const OFF_GUARD = "Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg";
// Those the system has no picture for.
const PICTURES = { "bon-mot": "icons/skills/social/peace-luck-insult.webp", tamper: "icons/tools/hand/wrench-iron-grey.webp", "arcane-slam": "icons/skills/melee/unarmed-punch-fist-white.webp", "whirling-throw": "icons/skills/melee/unarmed-punch-fist-white.webp" };
const MISSED = new Set(["failure", "criticalFailure"]);
const LIFE = ["dying", "wounded", "unconscious"];
const STOP_BLEEDING = "administer-first-aid:stop-bleeding";
// An effect made this long before its spell's message still came from that cast.
const SAME_CAST = 2000;

const say = (key, data) => (data ? game.i18n.format(`${I18N}.SkillResult.${key}`, data) : game.i18n.localize(`${I18N}.SkillResult.${key}`));
const bactrian = (slug) => slug.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");
const level = (actor, slug) => { const [condition] = onIt(actor, slug); return condition ? valueOf(condition) ?? 1 : 0; };

/** A creature's name as everyone may read it, "" when players may not. */
const openName = (token, actor) => (nameHidden(token) ? "" : token?.name ?? actor?.name ?? "");

/** An action's name, without its variant. */
function nameOf(action) {
  const [slug] = action.split(":");
  const key = game.pf2e.actions?.get?.(slug)?.name ?? `PF2E.Actions.${bactrian(slug)}.Title`;
  return game.i18n.localize(key);
}

/** What a feat rolled from its own text does to its target, or null. */
function fromText(message, outcome) {
  const { item } = message;
  if (!["feat", "action"].includes(item?.type)) return null;
  const html = item.system.description?.value;
  if (!html || asksForSave(html)) return null;
  const found = textParts(saveEffects(html, { ...vocabulary(), own: true })[outcome] ?? []);
  return found.length ? found : null;
}

/** A skill action's roll as a card's fact, or null when its result does nothing here: { kind, id, message, action, name, img, outcome, … }. */
/** Their effects as the running system has them. */
const here = (parts) => parts?.map((part) => (part.uuid ? { ...part, uuid: uuidHere(part.uuid) } : part));

function readSkill(message) {
  const context = contextOf(message);
  const { outcome } = context ?? {};
  if (context?.type !== "skill-check" || !DEGREES.includes(outcome)) return null;
  const self = rollerOf(message), roller = self?.actor;
  if (!roller) return null;
  const action = skillActionOf(context.options);
  if (!setting(action === STOP_BLEEDING ? "persistentHelp" : "skillResults")) return null;
  const parts = action
    ? here(partsOf(action, outcome, { str: roller.abilities?.str?.mod ?? 0, level: roller.level ?? 0, scoundrel: context.options.includes("feature:scoundrel") }))
    : fromText(message, outcome);
  if (!parts) return null;
  const sides = { target: targetOf(message, context.target?.token ?? message.flags[MODULE_ID]?.[AT]), self };
  return {
    kind: "skill", id: message.id, message, action, sides, outcome, parts,
    name: action ? nameOf(action) : message.item.name,
    img: (action ? game.pf2e.actions?.get?.(action.split(":")[0])?.img ?? PICTURES[action] : message.item.img) ?? roller.img,
    total: message.rolls[0]?.total, dc: context.dc ?? null,
    rerolled: Boolean(context.isReroll), rerolledWith: after(context.options, REROLLED),
  };
}

/** Every kind of card a message can be, with the setting that shows it. A skill action's has two. */
const READERS = [[readSkill, null], [readFollowUp, "monsterFollowUps"], [readCritSpec, "critSpecialization"], [readBuff, "buffSpells"], [readHelp, "persistentHelp"]];

function readCard(message) {
  if (message.isContentVisible === false) return null;
  for (const [read, key] of READERS) {
    const card = !key || setting(key) ? read(message) : null;
    if (card) return card;
  }
  return null;
}

const other = (card, side) => card.sides[side === "self" ? "target" : "self"];
/** Whose sheet a part goes on: one creature's Off-Guard to another is the other's to use. */
const bearerOf = (card, part) => (part.kind === "guard" ? other(card, part.on) : card.sides[part.on])?.actor ?? null;

const recordsOf = (actor) => (Array.isArray(actor?.flags?.[MODULE_ID]?.[FLAG]) ? actor.flags[MODULE_ID][FLAG] : []);
const recordFor = (card, part) => recordsOf(bearerOf(card, part)).find((record) => record.card === card.id && record.key === part.key) ?? null;
const madeBy = (effect) => effect?.flags?.[MODULE_ID]?.[MADE] ?? null;
const effectsOf = (actor) => actor?.itemTypes?.effect ?? [];
const originOf = (item) => item.system?.context?.origin?.actor ?? null;

/** A part's damage roll: made from the card, or by PF2e Automations before anyone could. */
const damageMessage = (card, part) => damageFor(card.id, part.key) ?? damageByAutomations(card.message, card.sides.self.actor, part.formula);
/** The last save a creature rolled for a card, from its button or from the text in the chat: { total, outcome }, or null. */
function savedFrom(card, part, actor) {
  const { contents } = game.messages;
  const message = contents.slice(contents.indexOf(card.message) + 1).findLast((entry) => {
    const context = contextOf(entry);
    if (context?.type !== "saving-throw" || entry.actor !== actor || !context.domains?.includes(part.save.type)) return false;
    const by = after(context.options, FOR_CARD);
    return by ? by === card.id : entry.item === card.message.item;
  });
  return message ? { message, total: message.rolls[0]?.total, outcome: contextOf(message).outcome } : null;
}
const takenFrom = (message, actor) => game.messages.contents.filter((entry) => {
  const context = contextOf(entry);
  return context?.type === "damage-taken" && entry.actor === actor && after(context.options, FOR_DAMAGE) === message.id && !entry.flags[game.system.id].appliedDamage?.isReverted;
});

const HOLD = /:(?:grabbed|restrained)$/;
/** The same condition from an earlier roll of the same creature, or its other hold: a new one takes its place. */
const earlier = (card, part, actor) => effectsOf(actor).filter((effect) => {
  const made = madeBy(effect);
  return made && made.card !== card.id && (made.key === part.key || (HOLD.test(made.key) && HOLD.test(part.key))) && made.by === card.sides.self.actor.uuid;
});

const madeAt = (effect) => effect._stats?.createdTime ?? 0;
const castAt = (card) => (card.message._stats?.createdTime ?? card.message.timestamp) - SAME_CAST;
/** Whether an effect was there before a spell was cast: from an earlier card, or going by the clock. */
function fromBefore(card, effect) {
  const by = madeBy(effect)?.card;
  if (!by) return madeAt(effect) < castAt(card);
  const { contents } = game.messages;
  return by !== card.id && contents.findIndex(({ id }) => id === by) < contents.indexOf(card.message);
}
/** The same spell's effect from an earlier cast by the same creature: a new one takes its place. */
const lastCast = (card, part, actor) => effectsOf(actor).filter((effect) => effect.sourceId === part.uuid && fromBefore(card, effect) && originOf(effect) === card.sides.self.actor.uuid);
/** Whether an earlier cast left it immune to this one. */
const stillImmune = (card, part, actor) => part.buff && card.parts.some((one) => one.immunity && effectsOf(actor).some((effect) => effect.sourceId === one.uuid && fromBefore(card, effect)));

/** Whether a creature has it already, from elsewhere: another module, or the GM. */
function hasIt(card, part, actor) {
  const { self } = card.sides;
  const effects = effectsOf(actor).filter((effect) => madeBy(effect)?.card !== card.id);
  if (part.kind === "condition") {
    const old = new Set(earlier(card, part, actor));
    return onIt(actor, part.slug).some((condition) => !old.has(condition.appliedBy) && (part.value === null || valueOf(condition) >= part.value));
  }
  const named = (effect, words) => words.test(effect.slug ?? "") || words.test(effect.name ?? "");
  if (part.kind === "immunity") return effects.some((effect) => named(effect, new RegExp(`${card.action}.*immun`, "i")) && (originOf(effect) === self.actor.uuid || String(effect.name).includes(self.token.name)));
  if (part.buff) return effects.some((effect) => effect.sourceId === part.uuid && !fromBefore(card, effect));
  if (part.kind === "persistent") return Boolean(burnOf(actor, part.slug));
  if (part.kind === "effect") return effects.some((effect) => effect.sourceId === part.uuid && !madeBy(effect));
  // Others mark both creatures.
  if (part.kind === "guard") return [actor, card.sides[part.on].actor].some((one) => effectsOf(one).some((effect) => !madeBy(effect) && named(effect, /\bfeint\b/i) && (originOf(effect) === self.actor.uuid || String(effect.name).includes(self.token.name) || String(effect.name).includes(card.sides.target?.token.name))));
  if (part.kind === "stable" || part.kind === "worse") return !level(actor, "dying");
  return false;
}

/** Seen on it once: it isn't offered again when it runs out. */
const had = new Set();

const immuneTo = (actor, types = []) => (actor.system?.attributes?.immunities ?? []).some(({ type }) => types.includes(type));

/** The attack made with an item: its own, or the one a creature's stat block has for it. */
const attackWith = (actor, id) => (actor.system.actions ?? []).map(({ item }) => item).find((item) => item?.id === id || item?.linkedWeapon?.id === id) ?? null;

/** What goes for one held item, for each of them; the one that was dropped since, too. */
function spread(card, part, actor) {
  if (part.kind !== "drop" && !part.weapon) return [part];
  const keyOf = (item) => `${part.key}:${item.id}`;
  return [...(actor.inventory ?? [])]
    .filter((item) => (item.isHeld && !item.parentItem && (!part.weapon || attackWith(actor, item.id))) || recordFor(card, { ...part, key: keyOf(item) }))
    .map((item) => ({ ...part, key: keyOf(item), item: item.id, name: item.name, img: item.img }));
}

/**
 * What a card leaves to do, creature by creature: [{ side, actor, token, parts }]. A part's `state`: "open"; "rolled", its
 * damage is there to take; "given" from the card; "has" it anyway; or "immune". `can`: this user may do it.
 */
export function rowsOf(card) {
  return Object.keys(card.sides).flatMap((side) => {
    const row = card.sides[side];
    if (!row) return [];
    const { actor, token } = row;
    if (!actor) return [];
    const wanted = card.parts.filter((part) => part.on === side && bearerOf(card, part)).flatMap((part) => spread(card, part, actor));
    if (!wanted.length) return [];
    if (side === "target" && immuneTo(actor, SKILL_RESULTS[card.action]?.immune)) return [{ side, actor, token, parts: [{ key: "immune", kind: "none", state: "immune", name: card.name }] }];
    const parts = wanted.map((part) => stateOf(card, part, actor)).filter(Boolean);
    const picked = new Set(parts.filter(({ state }) => state === "given").map(({ pick }) => pick).filter(Boolean));
    const left = parts.filter((part) => part.state === "given" || !picked.has(part.pick));
    const one = (part) => left.filter(({ pick }) => pick === part.pick).length < 2;
    return left.length ? [{ side, actor, token, parts: left.map((part) => (part.pick && one(part) ? { ...part, pick: null } : part)) }] : [];
  });
}

function stateOf(card, wanted, actor) {
  let part = wanted;
  const bearer = bearerOf(card, part);
  const own = Boolean(bearer.isOwner);
  const { self } = card.sides;
  if (part.kind === "follow") return { ...part, state: "open", can: Boolean(self.actor.isOwner) };
  if (part.kind === "keep") return { ...part, state: card.sides[part.on].hold.kept ? "given" : "open", can: own && Boolean(self.actor.isOwner) };
  if (part.kind === "cleave") return { ...part, state: "open", can: game.user.isGM || card.message.isAuthor };
  if (part.kind === "flat") {
    const { total, outcome, ended } = recordFor(card, part) ?? {};
    if (ended !== undefined) return { ...part, rolled: outcome ? { total, outcome } : null, state: ended ? "given" : "spent", can: own };
    const burn = actor.isDead ? null : burnOf(actor, part.slug);
    return burn ? { ...part, burn, state: "open", can: own && (!part.ends || game.user.isGM) } : null;
  }
  if (part.kind === "damage") {
    const message = damageMessage(card, part);
    if (part.bleeds) {
      const burn = burnOf(actor, "bleed");
      if (!message && !burn) return null;
      part = { ...part, burn, formula: burn ? `(${burn.system.persistent.formula})[bleed]` : "" };
    }
    if (!message && actor.isDead) return null;
    if (!message) return { ...part, state: "open", can: game.user.isGM || card.message.isAuthor };
    const taken = takenFrom(message, actor);
    return { ...part, message, taken, total: taken.length ? Math.max(0, lost(taken)) : message.rolls[0]?.total ?? null, state: taken.length ? "given" : "rolled", can: own };
  }
  if (part.save) part = { ...part, rolled: savedFrom(card, part, actor) };
  if (recordFor(card, part)) return { ...part, state: "given", can: own };
  if (part.kind === "release") {
    const hold = holdOn(actor);
    return hold && holderOf(actor, hold)?.actor?.uuid === card.sides.self.actor.uuid ? { ...part, state: "open", can: own } : null;
  }
  if (actor.isDead) return null;
  // It says so on the spell's own effect.
  if (part.immunity && stillImmune(card, part, actor)) return null;
  const key = `${card.id}|${part.key}`;
  if (hasIt(card, part, bearer)) had.add(key);
  const immune = (["condition", "guard"].includes(part.kind) && actor.isImmuneTo?.(part.slug)) || stillImmune(card, part, actor);
  const waits = part.save && !MISSED.has(part.rolled?.outcome) ? (part.rolled ? "saved" : "save") : "open";
  return { ...part, state: had.has(key) ? "has" : immune ? "immune" : waits, can: own };
}

/** The GM's cards since the page loaded: one nobody used waits until they do, or close it. */
const kept = new Set();

/** Every card there is: rolls and spells of late that do something, oldest first, and what the creature that acts holds. */
export function skillCards(now = Date.now()) {
  const { contents } = game.messages, first = contents.length - LOOK_BACK;
  const cards = contents.filter((message, index) => kept.has(message.id) || (index >= first && now - message.timestamp < MAX_AGE)).map(readCard).filter(Boolean);
  if (game.user.isGM) for (const { id } of cards) kept.add(id);
  const held = setting("monsterFollowUps") ? holdCard() : null;
  return held ? [...cards, held] : cards;
}

/** Whether a roll that missed can still be rolled again: it is the last thing its creature rolled. */
export function rerollable(card) {
  if (card.kind !== "skill" || !MISSED.has(card.outcome) || card.rerolled || !card.message.isAuthor) return false;
  const { actor } = card.sides.self;
  return game.messages.contents.findLast((message) => message.rolls?.length && message.actor === actor && contextOf(message)?.type !== "damage-taken") === card.message;
}

/** Rolls it again. What the first result did to this user's creatures is taken back. */
export async function rerollSkill(card, resource) {
  for (const row of rowsOf(card)) if (row.parts.some(({ state, can }) => state === "given" && can)) await takeBack(card, row);
  return game.pf2e.Check.rerollFromMessage(card.message, { resource });
}

/** How long, going by the turns of the card's roller, or of whoever `by` is. */
function timed(lasts, by) {
  const { combat } = game;
  const combatant = combat?.started ? combat.combatants.find(({ actor }) => actor?.uuid === by.actor.uuid) ?? null : null;
  const at = combatant ? combat.turns.indexOf(combatant) : -1;
  const acting = !combatant || combatant === combat.combatant;
  return { duration: { ...lastingTurns(lasts, { acting, acted: at < combat?.turn }), sustained: false }, initiative: acting ? null : combatant.initiative };
}

/** Makes an effect that says whose it is and where it came from. Null when its choice was left open. */
async function make(card, part, bearer, by, data, { lasting = null, origin = {} } = {}) {
  const target = card.sides[part.on];
  const [effect] = await bearer.createEmbeddedDocuments("Item", [foundry.utils.mergeObject(data, {
    type: "effect",
    flags: { [MODULE_ID]: { [MADE]: { card: card.id, key: part.key, by: card.sides.self.actor.uuid, once: Boolean(part.once), against: target.actor.uuid } } },
    system: {
      ...(lasting ? { duration: lasting.duration } : {}),
      context: { origin: { actor: by.actor.uuid, token: by.token.uuid ?? null, item: null, spellcasting: null, rollOptions: [], ...origin }, target: { actor: target.actor.uuid, token: target.token.uuid ?? null }, roll: card.kind === "skill" ? { total: card.total, degreeOfSuccess: DEGREES.indexOf(card.outcome) } : null },
    },
  })]) ?? [];
  // The system counts from whoever's turn it is now.
  if (effect && Number.isFinite(lasting?.initiative)) await effect.update({ "system.start.initiative": lasting.initiative });
  return effect ?? null;
}

const from = (card, by) => { const who = openName(by.token, by.actor); return who ? say("From", { action: card.name, who }) : card.name; };

/** A system effect that asks which weapon, for this one. */
function forWeapon(source, attack, name) {
  source.name = `${source.name} (${name})`;
  const put = (selector) => selector.replace(/\{item\|[^}]*\}/, attack?.id ?? "");
  source.system.rules = source.system.rules.filter(({ key }) => key !== "ChoiceSet").map((rule) => ({ ...rule, selector: Array.isArray(rule.selector) ? rule.selector.map(put) : rule.selector && put(rule.selector) }));
}

/** Takes effects away for the one that comes in their place. What they were, for Undo. */
async function replace(bearer, old) {
  const gone = old.map((effect) => { const { _id, ...source } = effect.toObject(); delete source.flags?.[game.system.id]?.itemGrants; return { source }; });
  if (old.length) await bearer.deleteEmbeddedDocuments("Item", old.map(({ id }) => id));
  return gone;
}

const DOES = {
  async condition(card, part, bearer) {
    const { self, target } = card.sides;
    const by = part.on === "self" && part.pick === "answer" ? target : self;
    if (!part.lasts && !part.time) {
      const loose = onIt(bearer, part.slug).find((condition) => !condition.isLocked);
      const now = loose ? valueOf(loose) ?? 1 : 0;
      if (!loose) await bearer.increaseCondition(part.slug, part.value ? { value: part.value } : {});
      else if (part.value > now) await bearer.increaseCondition(part.slug, { value: part.value - now });
      return { from: now };
    }
    const condition = game.pf2e.ConditionManager.getCondition(part.slug);
    const uuid = condition?.sourceId ?? condition?._stats?.compendiumSource;
    if (!uuid) return null;
    const lasting = part.time ? { duration: { ...part.time, sustained: false } } : timed(part.lasts, by);
    const gone = await replace(bearer, earlier(card, part, bearer));
    const made = await make(card, part, bearer, by, {
      name: `${condition.name} (${from(card, by)})`, img: condition.img,
      system: { tokenIcon: { show: false }, rules: [{ key: "GrantItem", uuid, onDeleteActions: { granter: "cascade" }, ...(part.value ? { alterations: [{ mode: "override", property: "badge-value", value: part.value }] } : {}) }] },
    }, { lasting });
    return made && { gone };
  },
  async immunity(card, part, bearer) {
    const { self } = card.sides;
    return (await make(card, part, bearer, self, { name: [say("ImmuneTo", { action: card.name }), openName(self.token, self.actor)].filter(Boolean).join(": "), img: card.img, system: { slug: `${card.action}-immunity`, tokenIcon: { show: false } } }, { lasting: { duration: { value: 10, unit: "minutes", expiry: "turn-start", sustained: false } } })) && {};
  },
  async effect(card, part, bearer) {
    const source = (await fromUuid(part.uuid))?.toObject();
    if (!source) return null;
    delete source._id;
    source._stats = { ...source._stats, compendiumSource: part.uuid };
    const choice = source.system.rules.find(({ key }) => key === "ChoiceSet");
    // Two results share a number, so the system would name it after the wrong one.
    if (choice && part.choice !== null) Object.assign(choice, { selection: part.choice, adjustName: false });
    if (part.weapon) forWeapon(source, attackWith(bearer, part.item), part.name);
    if (!part.buff) return (await make(card, part, bearer, card.sides.self, source)) && {};
    const { level: rank, origin } = castAs(card);
    if (rank) source.system.level = { value: rank };
    const old = lastCast(card, part, bearer);
    const made = await make(card, part, bearer, card.sides.self, source, { origin });
    return made && { gone: await replace(bearer, old) };
  },
  async guard(card, part, bearer) {
    const open = card.sides[part.on];
    const name = say(part.on === "self" ? "GuardBack" : "Guard", { action: card.name, who: openName(open.token, open.actor) || say("Creature") });
    const rule = { key: "EphemeralEffect", affects: "target", selectors: ["melee-attack-roll", "melee-strike-damage"], predicate: [`target:signature:${open.actor.signature}`], uuid: uuidHere(OFF_GUARD) };
    return (await make(card, part, bearer, card.sides.self, { name, img: card.img, system: { tokenIcon: { show: false }, rules: [rule] } }, { lasting: timed(part.lasts, card.sides.self) })) && {};
  },
  async persistent(_card, part, bearer) {
    const { _id, ...source } = game.pf2e.ConditionManager.getCondition("persistent-damage").toObject();
    source.system.persistent = { formula: part.formula, damageType: part.slug, dc: 15 };
    const [made] = (await bearer.createEmbeddedDocuments("Item", [source])) ?? [];
    return made ? { made: made.id } : null;
  },
  async flat(_card, part, bearer, way) {
    return endBurn(bearer, part.slug, way);
  },
  async release(_card, _part, bearer) {
    return { gone: await release(bearer) };
  },
  async drop(_card, part, bearer) {
    const item = bearer.items.get(part.item);
    if (!item) return null;
    const { carryType, handsHeld = 0, inSlot = false } = item.system.equipped;
    await bearer.changeCarryType(item, { carryType: "dropped" });
    return { item: item.id, carried: { carryType, handsHeld, inSlot } };
  },
  async stable(_card, _part, bearer) {
    const life = Object.fromEntries(LIFE.map((slug) => [slug, level(bearer, slug)]));
    await settleStable(bearer);
    return { life };
  },
  async worse(_card, _part, bearer) {
    const life = Object.fromEntries(LIFE.map((slug) => [slug, level(bearer, slug)]));
    await become(bearer, "dying", life.dying + 1);
    return { life };
  },
};

const keep = (actor, records) => actor.setFlag(MODULE_ID, FLAG, records.filter(({ card }) => game.messages.has(card)));

/** Does one of a row's parts. `way`: whom, or how, for those that ask. */
export async function doPart(card, row, part, event = null, way = null) {
  if (!part.can) return;
  if (part.state === "save") return void (await rollSave({ id: card.id, message: card.message, caster: card.sides.self.actor }, row, part.save, { event }));
  if (part.kind === "follow") return void (await followUp(card, part, event));
  if (part.kind === "keep") return void (part.state === "open" && (await keepHold(card, card.sides[row.side])));
  if (part.kind === "cleave") return void (way && (await cleave(card, part, way)));
  if (part.kind === "damage") {
    if (part.state === "open") await rollDamage(card, row, part, event);
    else if (part.state === "rolled") await takeShare(part.message, row.token, 1);
    return;
  }
  const bearer = bearerOf(card, part);
  if (part.state !== "open" || recordFor(card, part)) return;
  const done = await DOES[part.kind]?.(card, part, bearer, way);
  if (done) await keep(bearer, [...recordsOf(bearer), { card: card.id, key: part.key, kind: part.kind, slug: part.slug, row: row.side, ...done }]);
}

async function rollDamage(card, row, part) {
  const DamageRoll = CONFIG.Dice.rolls.find(({ name }) => name === "DamageRoll");
  // Bleed is only ever persistent to the system: it rolls it when told to.
  const roll = await new DamageRoll(part.formula, {}, part.bleeds ? { evaluatePersistent: true } : {}).evaluate();
  const { actor, token } = card.sides.self;
  const flavor = `<strong>${foundry.utils.escapeHTML(card.name)}</strong>`;
  await roll.toMessage({ speaker: token.object ? ChatMessage.getSpeaker({ actor, token: token.object }) : ChatMessage.getSpeaker({ actor }), flavor, flags: { [MODULE_ID]: { [DAMAGE]: `${card.id}|${part.key}` } } });
}

/** Takes back everything a card did to a row's creature. */
export async function takeBack(card, row) {
  if (card.kind === "hold") return void (await unkeepHold(card.sides[row.side]));
  const bearers = new Set([row.actor, ...(card.sides.target ? [card.sides.target.actor, card.sides.self.actor] : [])]);
  for (const part of row.parts) if (part.kind === "damage" && part.taken?.length) await undoDamage(part.message, { token: row.token, taken: part.taken });
  for (const bearer of bearers) {
    const mine = recordsOf(bearer).filter((record) => record.card === card.id && record.row === row.side);
    if (!mine.length || !bearer.isOwner) continue;
    for (const record of mine.toReversed()) await undoOne(card, bearer, record);
    await keep(bearer, recordsOf(bearer).filter((record) => !mine.some(({ card: id, key }) => id === record.card && key === record.key)));
    for (const { key } of mine) had.delete(`${card.id}|${key}`);
  }
}

async function undoOne(card, bearer, record) {
  const made = effectsOf(bearer).filter((effect) => madeBy(effect)?.card === card.id && madeBy(effect).key === record.key).map(({ id }) => id);
  if (made.length) await bearer.deleteEmbeddedDocuments("Item", made);
  if (record.made && bearer.items.get(record.made)) await bearer.deleteEmbeddedDocuments("Item", [record.made]);
  if (record.burn) await bearer.createEmbeddedDocuments("Item", [record.burn]);
  if (record.gone?.length) await holdAgain(bearer, record.gone);
  if (Number.isFinite(record.from)) await lower(bearer, record.slug, record.from);
  if (record.carried) await bearer.items.get(record.item)?.update({ "system.equipped": record.carried });
  if (record.life) for (const slug of LIFE) await become(bearer, slug, record.life[slug]);
}

/** Down to what it was, never up: it may have gone down on its own since. */
async function lower(actor, slug, to) {
  const loose = onIt(actor, slug).find((condition) => !condition.isLocked);
  if (!loose) return;
  if (!to) await actor.decreaseCondition(loose, { forceRemove: true });
  else for (let now = valueOf(loose) ?? 0; now > to; now--) await actor.decreaseCondition(loose);
}

export { besides };

/** Before a roll is posted: whom it is for, when the system doesn't say. */
export function noteTarget(message) {
  const context = contextOf(message);
  const [target, second] = game.user.targets;
  if (!target || second || context?.type !== "skill-check" || context.target?.token || !skillActionOf(context.options)) return;
  message.updateSource({ [`flags.${MODULE_ID}.${AT}`]: target.document.uuid });
}

/** Off-Guard to the next melee attack only: over once that attack missed, or its damage is rolled. */
export async function noteMelee(message, userId) {
  if (userId !== game.user.id || !message.actor?.isOwner) return;
  const context = contextOf(message);
  const over = context?.type === "damage-roll" || (context?.type === "attack-roll" && MISSED.has(context.outcome));
  if (!over || !context.options?.includes("item:melee")) return;
  const target = context.target?.actor;
  const spent = effectsOf(message.actor).filter((effect) => madeBy(effect)?.once && madeBy(effect).against === target).map(({ id }) => id);
  if (spent.length) await message.actor.deleteEmbeddedDocuments("Item", spent);
}
