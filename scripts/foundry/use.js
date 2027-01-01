// Runs what a dock button asks for through the PF2e system's own rolls and actions.
import { I18N, MODULE_ID } from "../constants.js";
import { AID_DC } from "../domain/aid.js";
import { consumableCost, costSpend, spellCost, itemCost } from "../domain/glyphs.js";
import { costInside, coverOf, coverUse, mapIndex, spend, turnCharge } from "../domain/economy.js";
import { includedActions } from "../domain/included.js";
import { isPairOf } from "../domain/paired.js";
import { readyingIndex } from "../domain/weapon.js";
import { setting } from "../settings.js";
import { openCounter } from "../ui/counter-window.js";
import { counteractCurse, counteractWithSpell, CURSE_FEATS } from "../ui/counteract-window.js";
import { openMedicine } from "../ui/medicine-window.js";
import { openTreatCondition } from "../ui/treat-condition-window.js";
import { postRecallCard, recallTracks } from "../ui/recall-card.js";
import { areaOf, storyPoints } from "./actor-data.js";
import { withRoom } from "./hands.js";
import { handsNeeded, npcReload, setLoaded, strikeAuxiliaries, strikeReady } from "./npc-weapons.js";
import { rechargeOf } from "./recharge.js";
import { asChatIs, recallIsSecret, rollFor } from "./secret-rolls.js";
import { combaterRecallOffer, ownAttacks, recallWithCombater, setCombaterReaction, spendInCombater, unreported } from "./combater.js";
import { takeCoverInVisioner } from "./visioner.js";
import { hasLinkedMacro, useActionable } from "./actionable.js";
import { COUNTER_SLUGS } from "./counter.js";
import { openPair } from "./paired.js";
import { isUntracked } from "./untracked.js";
import { isDisrupted, withFlatCheck } from "./flat-check.js";
import { budgetFor, isActing, isTracking, liveTurn, ownRecord, readRecord, turnFor, writeRecord } from "./economy-store.js";
import { scoutModifiers } from "./exploring.js";
import { untilPosted } from "./posted.js";
import { uuidHere } from "./system.js";

const say = (key, data) => globalThis.game?.i18n?.format?.(`${I18N}.${key}`, data) ?? key;

/**
 * Run a use, then take its cost from the turn. A run that returns exactly null didn't happen (the roll dialog
 * was closed, no spell slot was left), so nothing is spent. Going past what the turn has only warns: free
 * actions inside activities, extra reactions and GM rulings are beyond what the dock can know.
 * Out of combat, or with the tracker or auto-spend off, it just runs. `includes`: what the
 * use pays for (Sudden Charge's { stride: 2, strike: 1 }), so the uses of that `kind` after it take no more actions.
 */
export async function pay(actor, cost, { attack = false, label = "", kind = null, includes = null } = {}, run = async () => undefined) {
  if (!isTracking(actor) || !setting("actionAutoSpend")) return run();
  // Alt-click: used, not counted.
  if (isUntracked(actor)) {
    const result = await run();
    if (result !== null && (cost || attack)) ui.notifications.info(say("Dock.Untracked", { name: label }));
    return result;
  }
  const turn = turnFor(actor);
  const ownTurn = isActing(actor, turn);
  const before = liveTurn(actor, turn);
  const result = await run();
  if (result === null) return result;
  if (before) {
    await reportToCombater(actor, turn, before, turnCharge({ ...costSpend(cost), attack }, { ownTurn, record: readRecord(actor, turn) }), label, kind);
    return result;
  }
  const budget = budgetFor(actor, turn);
  const read = readRecord(actor, turn);
  const asked = turnCharge({ ...costSpend(cost), attack }, { ownTurn, record: read });
  // What the action before it already paid for; another action ends what that one had left.
  const { charge, record, inside } = ownTurn ? coverUse(read, kind, asked) : { charge: asked, record: read, inside: false };
  // A minion has no reactions.
  const after = spend(record, turn.kind === "minion" ? { ...charge, reaction: false } : charge, budget);
  if (includes && Object.keys(includes).length && ownTurn) {
    after.record.covered = inside ? { ...record.covered, ...includes } : includes;
    after.record.worth = Math.max(costSpend(cost).actions, inside ? record.worth ?? 1 : 1);
  }
  await writeRecord(actor, after.record, turn);
  if (after.over === "reaction") ui.notifications.warn(say("Warn.OverReaction", { name: label }));
  else if (after.over) ui.notifications.warn(say("Warn.OverActions", { name: label, spent: after.record.spent, budget }));
  return result;
}

/** PF2e Combater keeps the count: add only what it didn't see for itself, and warn past the budget. */
async function reportToCombater(actor, turn, before, charge, label, kind) {
  const { combatant } = turn;
  const missing = unreported(charge, before, liveTurn(actor, turn));
  // Part of the action before it, but nothing in the chat that Combater knows (drawing a weapon): noted here, once each.
  const { covers } = before;
  if (missing.actions && covers) {
    const own = ownRecord(actor, turn);
    const used = own.inside?.id === covers.id ? own.inside.used : {};
    const use = coverOf(Object.fromEntries(Object.entries(covers.left).map(([key, n]) => [key, n - (used[key] ?? 0)])), kind);
    if (use) {
      missing.actions = costInside(missing.actions, covers.worth);
      charge = { ...charge, actions: missing.actions };
      await writeRecord(actor, { ...own, inside: { id: covers.id, used: { ...used, [use]: (used[use] ?? 0) + 1 } } }, turn);
    }
  }
  if (missing.actions) await spendInCombater(combatant, missing.actions);
  if (missing.attack) {
    const own = ownRecord(actor, turn);
    await writeRecord(actor, { ...own, turnKey: before.turnKey, attacks: ownAttacks(own, before.turnKey) + 1 }, turn);
  }
  if (missing.reaction) await setCombaterReaction(combatant, true);
  const spent = Math.max(liveTurn(actor, turn)?.spent ?? 0, before.spent + missing.actions);
  if (charge.reaction && before.reaction?.used) ui.notifications.warn(say("Warn.OverReaction", { name: label }));
  else if (charge.actions > 0 && spent > before.total) ui.notifications.warn(say("Warn.OverActions", { name: label, spent, budget: before.total }));
}

// Asks whom an attack is for when nobody is targeted, then rolls it: ui/strike-target.js, once the dock is there.
let withTarget = (_actor, _strike, _options, roll) => roll();
export const askTargetsWith = (ask) => { withTarget = ask; };

/** The strike at `index`, or one of its alternate usages (thrown, melee) when `alt` is a number. */
function strikeAt(actor, index, alt) {
  const strike = actor.system?.actions?.[index];
  return Number.isInteger(alt) ? strike?.altUsages?.[alt] : strike;
}

export async function rollStrike(actor, index, variant, event, alt) {
  const strike = strikeAt(actor, index, alt);
  if (!strike?.variants?.[variant]) return;
  // A monster's empty or sheathed weapon: the system would roll it all the same.
  const [first] = strike.item?.type === "melee" && !strikeReady(strike) ? strikeAuxiliaries(strike) : [];
  if (first) return void ui.notifications.warn(game.i18n.format(`${I18N}.Warn.NotReady`, { name: strike.label, action: first.label }));
  // Some NPC attacks stand outside the multiple attack penalty. Starfinder's Area Fire takes two actions, and counts as an attack.
  const attack = strike.item?.system?.subjectToMAP !== false;
  const area = areaOf(strike);
  const value = area?.cost ?? 1;
  const fire = () => strike.variants[variant].roll({ event });
  // The system is done with an Area Fire before its card is in the chat. PF2e Combater counts by the card: without it, both would.
  const posted = async () => (await untilPosted(fire, (message) => message.author?.id === game.user.id && message.flags?.[game.system.id]?.context?.type === area.kind)).result;
  const roll = () => pay(actor, { type: "action", value }, { attack, label: strike.label, kind: value === 1 && attack ? "strike" : null }, () => withFlatCheck(actor, area ? posted : fire));
  // Area Fire is aimed with its template.
  return area ? roll() : withTarget(actor, strike, { index: Number.isInteger(alt) ? undefined : index, anchor: event?.target?.closest?.("button") ?? null }, roll);
}

export async function rollDamage(actor, index, critical, event, alt) {
  const strike = strikeAt(actor, index, alt);
  await (critical ? strike?.critical : strike?.damage)?.call(strike, { event });
}

const TAKES_HANDS = new Set(["draw", "pick-up", "retrieve", "grip"]);

/** Draw, Sheathe, Drop, Change grip and the like, through the system's own auxiliary action. */
export async function useAuxiliary(actor, index, auxIndex, selection = null, anchor = null) {
  const strike = actor.system?.actions?.[index];
  const aux = strikeAuxiliaries(strike)[auxIndex];
  if (!aux) return undefined;
  const cost = aux.actions ? { type: "action", value: Number(aux.actions) } : null;
  const run = (price, free = async () => {}) => pay(actor, price, { label: aux.label, kind: aux.action === "raise-a-shield" ? aux.action : "interact" }, async () => {
    await free();
    return aux.execute({ selection });
  });
  if (!TAKES_HANDS.has(aux.annotation)) {
    await run(cost);
    return undefined;
  }
  // The Strike may be made with a copy of the weapon.
  const weapon = actor.items?.get(strike.item?.id) ?? strike.item;
  // Null when the question was closed: a drawer stays open.
  return (await withRoom(actor, { item: weapon, hands: Number(aux.hands) || 1, cost, anchor }, run)) === null ? null : undefined;
}

/** Which of a strike's buttons gets the weapon in hand, when it isn't ready; -1 when it is, or nothing does. */
export function drawIndex(strike) {
  return strike && !strikeReady(strike) ? readyingIndex(strikeAuxiliaries(strike), handsNeeded(strike)) : -1;
}

/** Load one piece of ammunition, the way the sheet's reloader does, paying the weapon's reload cost. */
export async function reloadWeapon(actor, index, ammoId) {
  const strike = actor?.system?.actions?.[index];
  const weapon = strike?.item;
  const npc = strike ? npcReload(strike) : null;
  if (npc) {
    if (!npc.loaded) await pay(actor, { type: "action", value: npc.cost }, { label: game.i18n.localize("PF2E.Actions.Interact.Reload.Title"), kind: "interact" }, () => setLoaded(strike, true));
    return;
  }
  const ammo = actor?.items?.get(ammoId);
  if (!weapon?.attach || !ammo) return;
  if ((strike.ammunition?.remaining ?? 1) <= 0) {
    ui.notifications.info(game.i18n.format(`${I18N}.Warn.Loaded`, { weapon: weapon.name }));
    return;
  }
  const reload = weapon.system?.traits?.value?.includes("repeating") ? 3 : Number(weapon.reload);
  const cost = reload > 0 ? { type: "action", value: reload } : null;
  // Running Reload pays for its reload.
  await pay(actor, cost, { label: game.i18n.localize("PF2E.Actions.Interact.Reload.Title"), kind: "interact" }, async () => {
    await weapon.attach(ammo, { quantity: 1, stack: true });
    if (game.combat) {
      await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({ actor }),
        content: `<p>${game.i18n.format("PF2E.Actions.Interact.Reload.Description", { actor: actor.name, weapon: weapon.name, ammo: ammo.name })}</p>`,
        style: CONST.CHAT_MESSAGE_STYLES.EMOTE,
      });
    }
    return true;
  });
}

/** Take the loaded ammunition back out of the weapon. */
export async function unloadWeapon(actor, index) {
  const strike = actor?.system?.actions?.[index];
  const weapon = strike?.item;
  if (strike && npcReload(strike)?.loaded) return void (await setLoaded(strike, false));
  for (const loaded of strike?.ammunition?.loaded ?? []) {
    await weapon?.subitems?.get(loaded.id)?.detach?.({ skipConfirm: true });
  }
}

/** Weapons with reload 0 (bows, slings) shoot from the chosen stack. */
export async function selectAmmo(actor, index, ammoId) {
  const weapon = actor?.system?.actions?.[index]?.item;
  if (weapon) await weapon.update({ "system.selectedAmmoId": weapon.system.selectedAmmoId === ammoId ? null : ammoId });
}

/** Choose an exploration activity in place of the one before it, or stop the active one: one at a time. */
export async function toggleExploration(actor, itemId) {
  if (!actor?.items?.has(itemId)) return;
  const list = (actor.system?.exploration ?? []).filter((id) => actor.items.has(id));
  const next = list.includes(itemId) ? list.filter((id) => id !== itemId).slice(-1) : [itemId];
  await actor.update({ "system.exploration": next });
}

const RAISED_EFFECT = /raise-a-shield/;
const RAISE_EFFECT_UUID = "Compendium.pf2e.equipment-effects.Item.2YgXoHvJfrDHucMr";

/**
 * Raise through the shield's own auxiliary action when the system offers one, else apply the system's effect.
 * `free`: raised as part of something else, so no action is spent.
 */
async function raiseShield(actor, { free = false } = {}) {
  const strikes = actor.system?.actions ?? [];
  for (let index = 0; index < strikes.length; index++) {
    const auxIndex = (strikes[index]?.auxiliaryActions ?? []).findIndex((aux) => aux.action === "raise-a-shield");
    if (auxIndex < 0) continue;
    return free ? strikes[index].auxiliaryActions[auxIndex].execute() : useAuxiliary(actor, index, auxIndex);
  }
  const apply = async () => {
    const effect = await fromUuid(uuidHere(RAISE_EFFECT_UUID));
    if (!effect) return null;
    await actor.createEmbeddedDocuments("Item", [{ ...effect.toObject(), _id: null }]);
    return true;
  };
  return free ? apply() : pay(actor, { type: "action", value: 1 }, { label: game.i18n.localize("PF2E.Actions.RaiseAShield.Title"), kind: "raise-a-shield" }, apply);
}

/**
 * A thaumaturge with the shield implement's initiate benefit Raises a Shield for free whenever they Exploit
 * Vulnerability (PF2e adds that to the action's text from level 5). Only with a shield held that isn't up or broken.
 */
export function shieldOnExploit(actor) {
  const shield = actor?.system?.attributes?.shield;
  if (!shield?.itemId || shield.raised || shield.broken || shield.destroyed) return false;
  return Number(actor.level) >= 5 && (actor.itemTypes?.feat ?? []).some((feat) => feat.slug === "initiate-benefit-shield");
}

const EXPLOIT_VULNERABILITY = "exploit-vulnerability";

/** After Exploit Vulnerability: the free Raise a Shield, when the actor has it. A cancelled use (null) raises nothing. */
export async function afterExploit(actor, result) {
  if (result === null || !shieldOnExploit(actor)) return result;
  if ((await raiseShield(actor, { free: true })) !== null) ui.notifications.info(game.i18n.format(`${I18N}.Dock.FreeShield`, { name: actor.name }));
  return result;
}

/** Raise the shield (the system's Raise a Shield action, one action) or lower it again. */
export async function toggleShield(actor) {
  const shield = actor?.system?.attributes?.shield;
  if (!shield?.itemId) return;
  if (!shield.raised) return raiseShield(actor);
  const effects = (actor.itemTypes?.effect ?? []).filter((effect) => RAISED_EFFECT.test(effect.slug ?? ""));
  if (effects.length) await actor.deleteEmbeddedDocuments("Item", effects.map((effect) => effect.id));
}

/** Set the held shield's hit points. */
export async function setShieldHp(actor, value) {
  const shield = actor?.system?.attributes?.shield;
  const item = shield?.itemId ? actor.items.get(shield.itemId) : null;
  if (!item) return;
  const next = Math.max(0, Math.min(Number(shield.hp?.max) || 0, Math.round(Number(value) || 0)));
  if (next !== shield.hp?.value) await item.update({ "system.hp.value": next });
}

/** Pick a versatile damage type. The weapon's own type clears the toggle. */
export async function setVersatile(actor, index, value) {
  const strike = actor.system?.actions?.[index];
  const options = strike?.versatileOptions ?? [];
  const toggles = strike?.item?.system?.traits?.toggles;
  if (!toggles?.update || !options.length) return;
  await toggles.update({ trait: "versatile", selected: value === options[0]?.value ? null : value });
}

export async function rollSave(actor, slug, event) {
  await rollFor({ statistic: slug }, event, (event) => actor.saves?.[slug]?.roll({ event }));
}

export async function rollPerception(actor, event) {
  await rollFor({ statistic: "perception" }, event, (event) => actor.perception?.roll({ event }));
}

export async function rollSkill(actor, slug, event) {
  const skill = actor.skills?.[slug];
  return rollFor({ statistic: slug, lore: Boolean(skill?.lore) }, event, (event) => skill?.roll({ event }));
}

export const MEDICINE_SLUGS = new Set(["treat-wounds", "battle-medicine"]);

/**
 * Treat Wounds and Battle Medicine open the dock's own window, whichever was clicked; Battle Medicine costs an action
 * when it is done, Treat Wounds (10 minutes) none.
 */
async function useMedicine(actor, _cost, _label, _event, slug) {
  const battle = slug === "battle-medicine";
  const label = (on) => game.i18n.localize(`${I18N}.Medicine.${on ? "Battle" : "Treat"}`);
  return openMedicine(actor, { battle, run: (fn, on) => pay(actor, on ? { type: "action", value: 1 } : null, { label: label(on), kind: on ? "battle-medicine" : null }, fn) }) || true;
}

export async function useItemAction(actor, itemId, event) {
  const item = actor.items.get(itemId);
  if (!item) return;
  const cost = itemCost(item);
  if (MEDICINE_SLUGS.has(item.slug) && (await useMedicine(actor, cost, item.name, event, item.slug))) return;
  // Treat Condition (the Medic archetype) opens its own window; its 2 actions are paid when it is done.
  // Not blocked: the table may have a reason.
  const recharging = rechargeOf(actor, item);
  if (recharging) ui.notifications.warn(say(recharging.left === 1 ? "Warn.RechargingOne" : "Warn.Recharging", { name: item.name, n: recharging.left }));
  if (item.slug === "treat-condition" && openTreatCondition(actor, { run: (fn) => pay(actor, { type: "action", value: 2 }, { label: item.name, kind: item.slug }, fn) })) return;
  // Counterspell asks the GM and the player in turn; its reaction is spent when it rolls. A macro of the table's own goes first.
  if (COUNTER_SLUGS.has(item.slug) && !(await hasLinkedMacro(item)) && openCounter(actor, item, {
    run: (fn) => pay(actor, { type: "reaction" }, { label: item.name }, fn),
    spend: ({ entryId, rank, slot, left }) => (slot === undefined ? setSpellUses(actor, { entryId, kind: "slot", rank, value: left - 1 }) : setPreparedExpended(actor, { entryId, rank, slot, expended: true })),
  })) return;
  const attack = (item.system?.traits?.value ?? []).includes("attack");
  // A macro PF2e Toolbelt's Actionable links to the action runs, as from the sheet's Use button.
  const use = () => useActionable(item, () => game.pf2e.rollItemMacro(item.uuid, event));
  if (CURSE_FEATS.has(item.slug) && !(await hasLinkedMacro(item)) && counteractCurse(actor, item, use)) return;
  // Always on: shown in chat, no action spent.
  if (!cost) return use();
  // The system's own "use", as from the sheet or a macro: counts down the frequency, crafts, applies effects.
  // Twin Takedown, Sudden Charge, Doctor's Visitation: the Strikes, Strides and Battle Medicine made for it are paid for.
  // A stance only says what it allows from then on.
  const includes = (item.system?.traits?.value ?? []).includes("stance") ? {} : includedActions(item.system?.description?.value);
  delete includes[item.slug];
  const manipulate = isManipulate(item);
  let lost = false;
  const run = (price) => pay(actor, price, { attack, label: item.name, kind: item.slug, includes }, async () => {
    lost = await isDisrupted(actor, { item, manipulate }, use);
    return lost || use();
  });
  // Flurry of Blows and its like have a card for their Strikes, and are paid for with the first. A macro of the table's own goes first.
  if (cost.type === "action" && isPairOf(item) && !(await hasLinkedMacro(item)) && openPair(actor, item, {
    cost,
    spend: async (more) => ((await run({ ...cost, value: cost.value + more })) === null ? null : !lost),
    pay: (maker, options, fn) => pay(maker, null, options, fn),
  })) return undefined;
  const result = await run(cost);
  if (lost) return result;
  return item.slug === EXPLOIT_VULNERABILITY ? afterExploit(actor, result) : result;
}

/**
 * Skills to pick from when a system action rolls more than one statistic and none was given:
 * Aid takes any skill (its statistic is ""), Recall Knowledge, Escape, Arrest a Fall… list theirs.
 * Null when the action needs no choice. Best modifier first. With `picked`, the skill it was clicked under, it only
 * asks when a save can roll it too (Grab an Edge): saves have no list of their own to click it in.
 */
export function statisticChoices(actor, slug, picked = null) {
  const action = game.pf2e?.actions?.get?.(slug);
  if (!action || typeof action.use !== "function") return null;
  const st = action.statistic;
  if (picked && ![st].flat().some((s) => actor?.saves?.[s])) return null;
  let slugs;
  if (st === "") slugs = ["perception", ...Object.keys(actor?.skills ?? {})];
  else if (Array.isArray(st) && st.length > 1) slugs = st;
  else return null;
  const stat = (s) => (s === "perception" ? actor?.perception : actor?.skills?.[s] ?? actor?.saves?.[s] ?? null);
  const choices = slugs.map((s) => ({ slug: s, stat: stat(s) })).filter((c) => c.stat || c.slug === "unarmed")
    .map((c) => ({ value: c.slug, label: c.stat ? `${c.stat.label} ${c.stat.mod >= 0 ? "+" : ""}${c.stat.mod}` : game.i18n.localize("PF2E.TraitUnarmed"), mod: c.stat?.mod ?? -99, cls: rankClass(c.stat) }));
  choices.sort((a, b) => b.mod - a.mod);
  return choices.length > 1 ? choices : null;
}

const RANK_LETTERS = ["U", "T", "E", "M", "L"];
/** Menu class for a statistic's proficiency rank, in the system's rank colours (none for NPCs). */
export const rankClass = (statistic) => (Number.isInteger(statistic?.rank) ? `docker-rank-item docker-prof-${RANK_LETTERS[statistic.rank] ?? "U"}` : "");

/** Perception and every skill (lores too) an actor can roll initiative with; its default first, then best modifier. */
export function initiativeChoices(actor) {
  const current = actor?.system?.initiative?.statistic ?? "perception";
  const stats = [["perception", actor?.perception], ...Object.entries(actor?.skills ?? {})].filter(([, s]) => s);
  const choices = stats.map(([slug, s]) => ({ value: slug, name: s.label, label: `${s.label} ${s.mod >= 0 ? "+" : ""}${s.mod}`, mod: s.mod, current: slug === current, cls: rankClass(s) }));
  return choices.sort((a, b) => (b.current - a.current) || (b.mod - a.mod));
}

/** Rolls initiative for a combatant with the given statistic (null: the sheet's default), a scout's bonus included. `event`: the click, for its Shift and Ctrl. */
export async function rollInitiativeWith(combatant, slug = null, event = null) {
  const actor = combatant?.actor;
  if (!actor?.initiative) return combatant?.parent?.rollInitiative([combatant.id]);
  const modifiers = scoutModifiers(actor);
  if (!slug || slug === (actor.system?.initiative?.statistic ?? "perception")) return actor.initiative.roll({ combatant, modifiers, event, ...asChatIs() });
  const Initiative = actor.initiative.constructor;
  const initiative = new Initiative(actor, { statistic: slug, tiebreakPriority: actor.initiative.tiebreakPriority });
  return initiative.roll({ combatant, modifiers, event, ...asChatIs() });
}

/** Durations offered for a timed condition. */
export const CONDITION_DURATIONS = [
  { value: "1:rounds", key: "Round1" }, { value: "2:rounds", key: "Round2" }, { value: "3:rounds", key: "Round3" },
  { value: "1:minutes", key: "Minute1" }, { value: "10:minutes", key: "Minute10" }, { value: "1:hours", key: "Hour1" },
  { value: "8:hours", key: "Hour8" }, { value: "1:days", key: "Day1" },
];

/**
 * A condition for a set time: an effect with that duration grants the condition, and the system removes the
 * condition with the effect when it runs out (at the start of the turn it began in, unless `expiry` says otherwise).
 */
export async function addTimedCondition(actor, slug, duration, label, { value: badge = null, expiry = "turn-start", flags = {} } = {}) {
  const condition = game.pf2e?.ConditionManager?.getCondition?.(slug);
  const uuid = condition?.sourceId ?? condition?.flags?.core?.sourceId;
  if (!actor?.isOwner || !uuid) return null;
  const [value, unit] = String(duration).split(":");
  const name = `${game.i18n.localize(CONFIG.PF2E.conditionTypes[slug] ?? slug)} (${label})`;
  return actor.createEmbeddedDocuments("Item", [{
    type: "effect",
    name,
    img: condition.img,
    flags,
    system: {
      tokenIcon: { show: false },
      duration: { value: Number(value), unit, expiry, sustained: false },
      rules: [{ key: "GrantItem", uuid, onDeleteActions: { granter: "cascade" }, ...(badge ? { alterations: [{ mode: "override", property: "badge-value", value: badge }] } : {}) }],
    },
  }]);
}

/** Aid with a Strike: the attack roll against the Aid DC, paid as the reaction Aid is. */
export async function aidWithStrike(actor, index, event, dc = AID_DC) {
  const strike = actor?.system?.actions?.[index];
  const variant = strike?.variants?.[0];
  if (!variant) return undefined;
  return pay(actor, { type: "reaction" }, { label: game.i18n.localize("PF2E.Actions.Aid.Title") }, () => variant.roll({
    event,
    dc: { value: dc, label: game.i18n.localize("PF2E.Actions.Aid.Title") },
    options: ["action:aid", "action:aid:strike"],
  }));
}

/** The kinds of an action that has several (Administer First Aid: stabilize or stop bleeding), null otherwise. */
export function variantChoices(slug) {
  const variants = [...(game.pf2e?.actions?.get?.(slug)?.variants?.values?.() ?? [])];
  return variants.length > 1 ? variants.map((v) => ({ value: v.slug, label: game.i18n.localize(v.name) })) : null;
}

/**
 * A system action (game.pf2e.actions). `statistic` picks the skill for actions several skills can roll, `variant`
 * the kind for actions that come in several. `more`: anything else for the system, such as a DC.
 */
export async function useBasicAction(actor, slug, event, statistic, mapOverride, variant, more = {}) {
  const action = game.pf2e?.actions?.get?.(slug);
  if (!action) return;
  // Exploration and downtime activities cost nothing from the turn.
  const cost = !action.cost ? null
    : action.cost === "reaction" ? { type: "reaction" } : action.cost === "free" ? { type: "free" } : { type: "action", value: action.cost };
  if (MEDICINE_SLUGS.has(slug) && (await useMedicine(actor, cost, game.i18n.localize(action.name), event, slug))) return;
  const attack = [...(action.traits ?? [])].includes("attack");
  // Attack actions (Trip, Grapple, Shove…) take the turn's multiple attack penalty like a Strike does.
  // An override comes from the right-click menu; a negative number is the penalty itself.
  const map = Number.isFinite(mapOverride) ? mapOverride : attack && isTracking(actor) ? mapIndex(readRecord(actor)) : 0;
  const options = { actors: [actor], ...(statistic ? { statistic } : {}), ...(variant ? { variant } : {}), ...(map ? { multipleAttackPenalty: map } : {}), ...more };
  const result = await pay(actor, cost, { attack, label: game.i18n.localize(action.name), kind: slug }, async () => {
    const cover = slug === "take-cover" ? await takeCoverInVisioner(actor) : "unavailable";
    if (cover === "unavailable") {
      const rolledWith = statistic ?? action.variants?.get?.(variant)?.statistic ?? [action.statistic].flat()[0];
      const what = { statistic: rolledWith, action: slug, lore: Boolean(actor.skills?.[rolledWith]?.lore) };
      const results = await rollFor(what, event, (event) => action.use({ ...options, event }));
      // No result for anyone: the roll window was closed.
      return Array.isArray(results) && !results.length ? null : results;
    }
    return cover === "active" ? null : true;
  });
  // Flying 0 feet keeps it up, and nothing moves to show it (foundry/falling.js).
  if (slug === "fly" && result !== null) Hooks.callAll(`${MODULE_ID}.flew`, actor);
  return slug === EXPLOIT_VULNERABILITY ? afterExploit(actor, result) : result;
}

const recallLabel = () => game.i18n.localize(game.pf2e?.actions?.get?.("recall-knowledge")?.name ?? "PF2E.Actions.RecallKnowledge.Title");

/** Recall Knowledge: through Combater when offered, otherwise Docker's one roll. */
export async function recallKnowledge(actor) {
  if (!actor || (await recallInCombater(actor))) return;
  await pay(actor, { type: "action", value: 1 }, { label: recallLabel(), kind: "recall-knowledge" }, () => rollEverySkill(actor));
}

/** Recall Knowledge about no creature, such as a symbol or a place: always the one roll. */
export async function recallSomethingElse(actor) {
  if (actor) await pay(actor, { type: "action", value: 1 }, { label: recallLabel(), kind: "recall-knowledge" }, () => rollEverySkill(actor, []));
}

/** One d20 for every knowledge skill and lore. One eligible NPC enables creature DCs. */
async function rollEverySkill(actor, targets = [...(game.user?.targets ?? [])]) {
  const token = targets.length === 1 ? targets[0] : null;
  const target = token?.actor;
  const known = [game.pf2e?.actions?.get?.("recall-knowledge")?.statistic ?? []].flat();
  // A Starfinder robot can use Computers, but the system action's list omits it.
  if (game.system?.id === "sf2e") known.push("computers");
  const rows = Object.entries(actor.skills ?? {}).filter(([slug, s]) => s && (s.lore || known.includes(slug)))
    .map(([slug, skill]) => ({ slug, lore: skill.lore, skill }));
  const gradeable = recallTracks(target, rows);
  const extraRollOptions = ["action:recall-knowledge", "skill-check"];
  const marks = gradeable ? [...(actor.synthetics?.tokenMarks?.get(token.document?.uuid) ?? [])].map((mark) => `target:mark:${mark}`) : [];
  const skills = rows.map(({ slug, lore, skill }) => {
    const options = gradeable ? { target, extraRollOptions: [...extraRollOptions, `action:recall-knowledge:${slug}`, ...marks] } : { extraRollOptions };
    const mod = Number((skill.withRollOptions?.(options) ?? skill).check?.mod ?? skill.mod);
    return { slug, label: skill.label, rank: skill.rank, lore, mod: Number.isFinite(mod) ? mod : 0 };
  });
  const targetUuids = targets.map((target) => target.document?.uuid);
  const secret = recallIsSecret();
  // A secret die is never thrown by hand or typed in: the player would see it.
  const roll = await new Roll("1d20").evaluate({ allowInteractive: !secret });
  return postRecallCard(actor, { label: recallLabel(), targets: targetUuids, secret, roll, skills });
}

/** Recall Knowledge about the one creature targeted, run by Combater. False when Combater doesn't offer it. */
export async function recallInCombater(actor) {
  const targets = [...(game.user?.targets ?? [])];
  const offer = targets.length === 1 ? combaterRecallOffer(actor, targets[0]) : null;
  if (!offer) return false;
  if (offer.blocked) {
    ui.notifications.warn(offer.hint);
    return true;
  }
  await pay(actor, { type: "action", value: 1 }, { label: recallLabel(), kind: "recall-knowledge" }, async () => (await recallWithCombater(actor, targets[0])) || null);
  return true;
}

const isManipulate = (item) => (item.system?.traits?.value ?? []).includes("manipulate");
const isCastBy = (message, actor) => message.actor?.uuid === actor.uuid && message.flags?.[game.system.id]?.origin?.type === "spell";

export async function castSpell(actor, entryId, spellId, rank, slot, event) {
  const entry = actor.spellcasting?.get?.(entryId) ?? (entryId === "rituals" ? actor.spellcasting?.ritual : null);
  const spell = actor.items.get(spellId);
  if (!entry || !spell) return;
  const castRank = Number(rank) || spell.rank;
  const slotId = Number(slot);
  const attack = Boolean(spell.isAttack);
  const cast = () => pay(actor, spellCost(spell), { attack, label: spell.name, kind: "spell" }, async () => {
    // cast() doesn't say whether a slot or focus point was left, so take it here, the way cast() does.
    const consumes = typeof entry.consume === "function";
    if (consumes && !spell.atWill && !(await entry.consume(spell, castRank, slotId))) return null;
    // PF2e Combater counts the card, so its count is only right once that is there.
    const post = async () => (await untilPosted(() => entry.cast(spell, { rank: castRank, slotId, message: true, event, ...(consumes ? { consume: false } : {}) }), (message) => isCastBy(message, actor))).result;
    // Lost to a flat check: the slot and the actions are spent all the same.
    return (await isDisrupted(actor, { item: spell, manipulate: isManipulate(spell), spell: true }, post)) || post();
  });
  // Dispel Magic, Clear Mind and the like ask what they are for first, and are cast once that is settled.
  return counteractWithSpell(actor, spell, { rank: castRank, entry, cast }) ? undefined : cast();
}

export async function useConsumable(actor, itemId) {
  const item = actor.items.get(itemId);
  if (!item) return;
  // consume() doesn't say whether it worked (a scroll this creature can't cast); the item's count does.
  const count = () => (actor.items.has(itemId) ? `${item.quantity}|${item.uses?.value}` : "gone");
  return pay(actor, consumableCost(item), { attack: Boolean(item.embeddedSpell?.isAttack), label: item.name }, async () => {
    const spell = item.embeddedSpell;
    // Activating anything else takes an Interact. Disrupted, it isn't used up: only the actions are gone.
    if (await isDisrupted(actor, { item, manipulate: spell ? isManipulate(spell) : true, spell: Boolean(spell) }, () => item.consume())) return true;
    const before = count();
    // A wand already used today stays at none left, but is cast all the same (overcharging it).
    const spent = item.uses?.value === 0 && Boolean(actor.spellcasting?.canCastConsumable?.(item));
    await item.consume();
    return count() === before && !spent ? null : true;
  });
}

/** Set the hero points, or the mythic points of a character who has those. */
export async function setHeroPoints(actor, value) {
  const points = storyPoints(actor);
  if (!points) return;
  const next = Math.max(0, Math.min(points.max, value));
  if (next !== points.value) await actor.update({ [`system.resources.${points.key}.value`]: next });
}

/** Set the slots left at a spell rank, or the focus pool. Clamped to what the rank or pool holds. */
export async function setSpellUses(actor, { entryId, kind, rank, value }) {
  if (kind === "focus") {
    const focus = actor.system?.resources?.focus;
    if (!focus) return;
    const next = Math.max(0, Math.min(Number(focus.max) || 0, value));
    if (next !== focus.value) await actor.update({ "system.resources.focus.value": next });
    return;
  }
  const entry = actor.spellcasting?.get?.(entryId);
  const slot = entry?.system?.slots?.[`slot${rank}`];
  if (!slot) return;
  const next = Math.max(0, Math.min(Number(slot.max) || 0, value));
  if (next !== slot.value) await entry.update({ [`system.slots.slot${rank}.value`]: next });
}

/** Mark a prepared slot expended or ready. */
export async function setPreparedExpended(actor, { entryId, rank, slot, expended }) {
  const entry = actor.spellcasting?.get?.(entryId);
  const prepared = entry?.system?.slots?.[`slot${rank}`]?.prepared;
  if (!prepared?.[slot]) return;
  // Write the whole array: a dotted path into one element ("prepared.0.expended") replaces that element
  // and drops the prepared spell's id.
  await entry.update({ [`system.slots.slot${rank}.prepared`]: preparedWithExpended(prepared, slot, expended) });
}

export function preparedWithExpended(prepared, slot, expended) {
  return [...prepared].map((entry, index) => (index === slot ? { ...entry, expended } : { ...entry }));
}

/**
 * Foundry's Dead status (the skull): the creature's tokens get it as their overlay, and in an encounter it is marked
 * defeated too, as the tracker's own button does. `dead`: on or off.
 */
export async function setDead(actor, dead) {
  if (!actor?.isOwner) return;
  const combatant = actor.combatant ?? game.combat?.combatants?.find?.((c) => c.actor === actor) ?? null;
  if (combatant && Boolean(combatant.isDefeated ?? combatant.defeated) !== dead) await combatant.update({ defeated: dead });
  if (Boolean(actor.statuses?.has?.("dead")) !== dead) await actor.toggleStatusEffect?.("dead", { active: dead, overlay: true });
}

export async function changeCondition(actor, slug, up) {
  if (up) await actor.increaseCondition(slug);
  else await actor.decreaseCondition(slug);
}

/** Counter effects go up and down; any other effect is removed by going down. */
export async function changeEffect(actor, id, delta) {
  const effect = actor?.items.get(id);
  if (!effect?.isOwner) return;
  if (delta > 0) await effect.increase?.();
  else await effect.decrease?.();
}

/** A sheet checkbox (roll-option toggle): flip it, or pick one of its choices. */
export async function setRollToggle(actor, { domain, option, itemId, value, suboption = null }) {
  if (!actor?.isOwner) return;
  await actor.toggleRollOption(domain, option, itemId || null, value, suboption);
}
