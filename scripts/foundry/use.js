// Runs what a dock button asks for through the PF2e system's own rolls and actions.
import { I18N } from "../constants.js";
import { costSpend, spellCost, itemCost } from "../domain/glyphs.js";
import { mapIndex, spend } from "../domain/economy.js";
import { setting } from "../settings.js";
import { budgetFor, readRecord, writeRecord } from "./economy-store.js";

const say = (key, data) => globalThis.game?.i18n?.format?.(`${I18N}.${key}`, data) ?? key;

/**
 * Check the turn can pay, run it, then spend the cost. A run that returns exactly null was cancelled
 * (the roll dialog was closed), so nothing is spent. Warns and skips the run when the turn can't pay.
 * With the tracker or auto-spend off, it just runs.
 */
async function pay(actor, cost, { attack = false, label = "" } = {}, run = async () => undefined) {
  if (!setting("actionTracker") || !setting("actionAutoSpend")) return run();
  const check = spend(readRecord(actor), { ...costSpend(cost), attack }, budgetFor(actor));
  if (!check.ok) {
    ui.notifications.warn(say(check.reason === "reaction" ? "Warn.NoReaction" : "Warn.NoActions", { name: label }));
    return null;
  }
  const result = await run();
  if (result === null) return result;
  // Read again: the record may have changed while a dialog was open.
  const after = spend(readRecord(actor), { ...costSpend(cost), attack }, budgetFor(actor));
  if (after.ok) await writeRecord(actor, after.record);
  return result;
}

/** The strike at `index`, or one of its alternate usages (thrown, melee) when `alt` is a number. */
function strikeAt(actor, index, alt) {
  const strike = actor.system?.actions?.[index];
  return Number.isInteger(alt) ? strike?.altUsages?.[alt] : strike;
}

export async function rollStrike(actor, index, variant, event, alt) {
  const strike = strikeAt(actor, index, alt);
  if (!strike?.variants?.[variant]) return;
  await pay(actor, { type: "action", value: 1 }, { attack: true, label: strike.label }, () => strike.variants[variant].roll({ event }));
}

export async function rollDamage(actor, index, critical, event, alt) {
  const strike = strikeAt(actor, index, alt);
  await (critical ? strike?.critical : strike?.damage)?.call(strike, { event });
}

/** Draw, Sheathe, Drop, Change grip and the like, through the system's own auxiliary action. */
export async function useAuxiliary(actor, index, auxIndex, selection = null) {
  const strike = actor.system?.actions?.[index];
  const aux = strike?.auxiliaryActions?.[auxIndex];
  if (!aux) return;
  const cost = aux.actions ? { type: "action", value: Number(aux.actions) } : null;
  await pay(actor, cost, { label: aux.label }, () => aux.execute({ selection }));
}

/** Load one piece of ammunition, the way the sheet's reloader does, paying the weapon's reload cost. */
export async function reloadWeapon(actor, index, ammoId) {
  const strike = actor?.system?.actions?.[index];
  const weapon = strike?.item;
  const ammo = actor?.items?.get(ammoId);
  if (!weapon?.attach || !ammo) return;
  if ((strike.ammunition?.remaining ?? 1) <= 0) {
    ui.notifications.info(game.i18n.format(`${I18N}.Warn.Loaded`, { weapon: weapon.name }));
    return;
  }
  const reload = weapon.system?.traits?.value?.includes("repeating") ? 3 : Number(weapon.reload);
  const cost = reload > 0 ? { type: "action", value: reload } : null;
  await pay(actor, cost, { label: game.i18n.localize("PF2E.Actions.Interact.Reload.Title") }, async () => {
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
  for (const loaded of strike?.ammunition?.loaded ?? []) {
    await weapon?.subitems?.get(loaded.id)?.detach?.({ skipConfirm: true });
  }
}

/** Weapons with reload 0 (bows, slings) shoot from the chosen stack. */
export async function selectAmmo(actor, index, ammoId) {
  const weapon = actor?.system?.actions?.[index]?.item;
  if (weapon) await weapon.update({ "system.selectedAmmoId": weapon.system.selectedAmmoId === ammoId ? null : ammoId });
}

/** Turn an exploration activity on or off, as the character sheet's toggle does. */
export async function toggleExploration(actor, itemId) {
  if (!actor?.items?.has(itemId)) return;
  const list = (actor.system?.exploration ?? []).filter((id) => actor.items.has(id));
  const next = list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId];
  await actor.update({ "system.exploration": next });
}

const RAISED_EFFECT = /raise-a-shield/;
const RAISE_EFFECT_UUID = "Compendium.pf2e.equipment-effects.Item.2YgXoHvJfrDHucMr";

/** Raise through the shield's own auxiliary action when the system offers one, else apply the system's effect. */
async function raiseShield(actor) {
  const strikes = actor.system?.actions ?? [];
  for (let index = 0; index < strikes.length; index++) {
    const auxIndex = (strikes[index]?.auxiliaryActions ?? []).findIndex((aux) => aux.action === "raise-a-shield");
    if (auxIndex >= 0) return useAuxiliary(actor, index, auxIndex);
  }
  await pay(actor, { type: "action", value: 1 }, { label: game.i18n.localize("PF2E.Actions.RaiseAShield.Title") }, async () => {
    const effect = await fromUuid(RAISE_EFFECT_UUID);
    if (!effect) return null;
    await actor.createEmbeddedDocuments("Item", [{ ...effect.toObject(), _id: null }]);
    return true;
  });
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
  await actor.saves?.[slug]?.roll({ event });
}

export async function rollPerception(actor, event) {
  await actor.perception?.roll({ event });
}

export async function rollSkill(actor, slug, event) {
  await actor.skills?.[slug]?.roll({ event });
}

export async function useItemAction(actor, itemId, event) {
  const item = actor.items.get(itemId);
  if (!item) return;
  const cost = itemCost(item);
  const attack = (item.system?.traits?.value ?? []).includes("attack");
  // The system's chat card carries its own buttons (self-applied effects, frequency) like a sheet click does.
  await pay(actor, cost, { attack, label: item.name }, () => item.toMessage(event, { create: true }));
}

/** A system action (game.pf2e.actions). `statistic` picks the skill for actions several skills can roll. */
export async function useBasicAction(actor, slug, event, statistic, mapOverride) {
  const action = game.pf2e?.actions?.get?.(slug);
  if (!action) return;
  // Exploration and downtime activities cost nothing from the turn.
  const cost = !action.cost ? null
    : action.cost === "reaction" ? { type: "reaction" } : action.cost === "free" ? { type: "free" } : { type: "action", value: action.cost };
  const attack = [...(action.traits ?? [])].includes("attack");
  // Attack actions (Trip, Grapple, Shove…) take the turn's multiple attack penalty like a Strike does.
  // An override comes from the right-click menu; a negative number is the penalty itself.
  const map = Number.isFinite(mapOverride) ? mapOverride : attack && setting("actionTracker") ? mapIndex(readRecord(actor)) : 0;
  const options = { actors: [actor], event, ...(statistic ? { statistic } : {}), ...(map ? { multipleAttackPenalty: map } : {}) };
  await pay(actor, cost, { attack, label: game.i18n.localize(action.name) }, () => action.use(options));
}

export async function castSpell(actor, entryId, spellId, rank, slot, event) {
  const entry = actor.spellcasting?.get?.(entryId);
  const spell = actor.items.get(spellId);
  if (!entry || !spell) return;
  await pay(actor, spellCost(spell), { label: spell.name },
    () => entry.cast(spell, { rank: Number(rank) || spell.rank, slotId: Number(slot), message: true, event }));
}

export async function useConsumable(actor, itemId) {
  const item = actor.items.get(itemId);
  if (!item) return;
  await pay(actor, { type: "action", value: 1 }, { label: item.name }, () => item.consume());
}

export async function setHeroPoints(actor, value) {
  const points = actor.system?.resources?.heroPoints;
  if (!points) return;
  const next = Math.max(0, Math.min(Number(points.max) || 3, value));
  if (next !== points.value) await actor.update({ "system.resources.heroPoints.value": next });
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
