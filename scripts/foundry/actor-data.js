// Reads a PF2e actor into the plain view data the dock draws. No writes happen here.
import { battleMarker, treatMarker } from "./medicine.js";

// A marker that fails to work out stays off; it never takes the dock down with it.
const safely = (fn) => { try { return fn(); } catch (error) { console.warn("pf2e-docker |", error); return null; } };
import { I18N, VALUED_CONDITIONS } from "../constants.js";
import { actionGlyph, consumableGlyph, itemCost, spellCost } from "../domain/glyphs.js";
import { healthTone, hpRatio } from "../domain/health.js";
import { abilityArt, isStockArt, strikeArt } from "../domain/strike-art.js";
import { barFor } from "../ui/hotbar.js";
import { activationList } from "./activations.js";
import { alchemyData, hasExpired } from "./alchemy.js";
import { handsNeeded, npcReload, strikeAuxiliaries, strikeReady } from "./npc-weapons.js";
import { rechargeOf } from "./recharge.js";
import { resourceList } from "./resources.js";
import { blastList, readBlasts } from "./blasts.js";
import { ownConditions } from "./creature.js";
import { gearData } from "./gear.js";
import { aidPrepares } from "./held-actions.js";
import { heroActionData } from "./hero-actions.js";
import { turnEntry } from "./moment.js";
import { systemFlags } from "./system.js";

const SAVES = ["fortitude", "reflex", "will"];
const loc = (key) => globalThis.game?.i18n?.localize?.(key) ?? key;
/**
 * The entries of a collection, an array or a plain object keyed by id: PF2e gives a modular weapon's options as an
 * object keyed by value ({ "0": { value, label, selected } }).
 */
export function values(collection) {
  if (!collection || typeof collection !== "object") return [];
  const list = collection.contents ?? collection;
  return typeof list[Symbol.iterator] === "function" ? [...list] : Object.values(list);
}
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

export function signed(value) {
  const n = num(value);
  return n >= 0 ? `+${n}` : `${n}`;
}

/** Seconds an effect still lasts; null when it has no end of its own. */
const remainingTime = (effect) => (effect.remainingDuration?.expired === false && effect.system?.duration?.unit !== "unlimited" ? effect.remainingDuration?.remaining ?? null : null);

/** An effect the GM keeps unidentified: players aren't told of it, even on their own character. */
export const keptSecret = (item) => item?.type !== "condition" && item?.system?.unidentified === true && !globalThis.game?.user?.isGM;

/** An effect that only gives a condition its time, as addTimedCondition (use.js) makes them. */
const isTimer = (effect) => effect.system?.tokenIcon?.show === false && effect.system?.rules?.length === 1 && effect.system.rules[0].key === "GrantItem";

const ownConditionItems = (actor) => ownConditions(values(actor.conditions?.active ?? actor.itemTypes?.condition));
const granterId = (item) => systemFlags(item).grantedBy?.id;

export function conditionList(actor) {
  const timers = new Map(values(actor.itemTypes?.effect).filter(isTimer).map((effect) => [effect.id, effect]));
  return ownConditionItems(actor)
    .map((condition) => {
      const slug = condition.slug ?? condition.system?.slug;
      const value = condition.value ?? condition.system?.value?.value ?? null;
      const timer = timers.get(granterId(condition));
      return {
        id: condition.id,
        slug,
        // The system names valued conditions "Clumsy 1"; the dock shows the value on its own.
        label: value ? String(condition.name).replace(new RegExp(`\\s*${value}$`), "") : condition.name,
        value: value ?? null,
        valued: VALUED_CONDITIONS.includes(slug),
        img: condition.img,
        remaining: timer && !keptSecret(timer) ? remainingTime(timer) : null,
      };
    });
}

// Effects on the creature (spell effects, stances, auras…). Counter badges carry a value; the rest a duration.
// One that only times a condition shows on that condition instead.
export function effectList(actor) {
  const granters = new Set(ownConditionItems(actor).map(granterId));
  return values(actor.itemTypes?.effect)
    .filter((effect) => !effect.isExpired && !(isTimer(effect) && granters.has(effect.id)) && !keptSecret(effect))
    .map((effect) => {
      const badge = effect.badge ?? effect.system?.badge;
      return {
        id: effect.id,
        label: effect.name,
        img: effect.img,
        value: badge?.type === "counter" ? num(badge.value, null) : null,
        counter: badge?.type === "counter",
        remaining: remainingTime(effect),
      };
    });
}

// "Spell Effect: Bless", "Stance: Crane Stance": the card has no room for what kind it is.
const PREFIXED = /^(?:spell-effect|effect|stance)-/;
const ENGLISH_PREFIX = /^(?:Spell Effect|Effect|Stance):/;

/**
 * The effects and afflictions on a creature for its card: { id, name, label (without the system's prefix), img, value,
 * remaining }. Someone who may not read the creature gets those its token shows.
 */
export function cardEffects(actor, { known = false } = {}) {
  const afflictions = values(actor?.itemTypes?.affliction).filter((item) => !item.isExpired).map((item) => ({ id: item.id, label: item.name, img: item.img, value: null, remaining: null }));
  return [...effectList(actor ?? {}), ...afflictions].flatMap((entry) => {
    const item = [...values(actor.itemTypes.effect), ...values(actor.itemTypes.affliction)].find(({ id }) => id === entry.id);
    if (!known && item.system?.tokenIcon?.show === false) return [];
    const { id, label: name, img, value, remaining } = entry;
    return [{ id, name, label: PREFIXED.test(item.slug ?? item.system?.slug ?? "") || ENGLISH_PREFIX.test(name) ? name.replace(/^[^:]+:\s*/, "") : name, img, value, remaining }];
  });
}

// The sheet's checkboxes: roll-option toggles from rule elements ("Torch is lit", "Hunker Down"…).
export function toggleList(actor) {
  return Object.values(actor.synthetics?.toggles ?? {})
    .flatMap((byOption) => Object.values(byOption ?? {}))
    .filter((toggle) => toggle?.option && !toggle.alwaysActive)
    .map((toggle) => ({
      domain: toggle.domain,
      option: toggle.option,
      itemId: toggle.itemId ?? "",
      label: loc(toggle.label ?? toggle.option),
      checked: Boolean(toggle.checked),
      enabled: toggle.enabled !== false,
      suboptions: values(toggle.suboptions).map((s) => ({ value: s.value, label: loc(s.label ?? s.value), selected: Boolean(s.selected) })),
    }));
}

/** The spellcasting entry with the highest DC, or null. */
export function bestSpellcasting(actor) {
  const entries = values(actor.spellcasting?.regular ?? actor.spellcasting).filter((e) => e?.statistic);
  return entries.reduce((top, e) => (num(e.statistic.dc?.value) > num(top?.statistic.dc?.value, -99) ? e : top), null);
}

// The best spellcasting entry's DC and attack, class DC, and immunities/weaknesses/resistances.
export function heroExtras(actor) {
  const best = bestSpellcasting(actor);
  const attrs = actor.system?.attributes ?? {};
  const iwr = [
    ...values(attrs.immunities).map((x) => ({ kind: "immunity", label: x.label ?? x.type })),
    ...values(attrs.weaknesses).map((x) => ({ kind: "weakness", label: x.label ?? `${x.type} ${x.value}` })),
    ...values(attrs.resistances).map((x) => ({ kind: "resistance", label: x.label ?? `${x.type} ${x.value}` })),
  ].filter((x) => x.label);
  return {
    // The system gives NPCs one too, but nothing uses it.
    classDC: actor.type === "character" ? num(actor.classDC?.dc?.value ?? attrs.classDC?.value, 0) || null : null,
    spellDC: best ? num(best.statistic.dc?.value) : null,
    spellAttack: best ? num(best.statistic.check?.mod ?? best.statistic.mod) : null,
    iwr,
    // The DCs others roll against: saves for spells, Perception for Feint/Create a Diversion, Stealth and
    // Athletics for Seek and maneuvers.
    defenses: [
      ["fortitude", actor.saves?.fortitude], ["reflex", actor.saves?.reflex], ["will", actor.saves?.will],
      ["perception", actor.perception], ["stealth", actor.skills?.stealth], ["athletics", actor.skills?.athletics],
    ].filter(([, s]) => Number.isFinite(s?.dc?.value)).map(([slug, s]) => ({ slug, label: s.label ?? slug, dc: s.dc.value })),
    languages: values(actor.system?.details?.languages?.value).map((slug) => game.i18n.localize(CONFIG.PF2E?.languages?.[slug] ?? slug)),
    senses: values(actor.perception?.senses?.contents ?? actor.perception?.senses).map((s) => s?.label).filter(Boolean),
  };
}

// Damage and critical formulas for a strike, as text ("1d8+4 slashing"); null when the system can't say.
async function damageFormulas(strike) {
  const formula = async (fn) => {
    try {
      const value = await fn?.call(strike, { getFormula: true });
      return typeof value === "string" ? value.replace(/<[^>]*>/g, "") : null;
    } catch {
      return null;
    }
  };
  if (typeof strike?.damage !== "function") return null;
  return { damage: await formula(strike.damage), critical: await formula(strike.critical) };
}

async function addDamageFormulas(actor, strikes) {
  const source = values(actor.system?.actions);
  for (const s of strikes) {
    const strike = source[s.index];
    s.formulas = await damageFormulas(strike);
    for (const alt of s.altUsages ?? []) alt.formulas = await damageFormulas(values(strike?.altUsages)[alt.index]);
  }
  return strikes;
}

/** Dying, wounded and doomed, plus rest and daily preparations (characters only). */
function lifeData(actor) {
  if (actor?.type !== "character") return null;
  const a = actor.system?.attributes ?? {};
  return {
    dying: num(a.dying?.value) ?? 0,
    maxDying: num(a.dying?.max) ?? 4,
    wounded: num(a.wounded?.value) ?? 0,
    doomed: num(a.doomed?.value) ?? 0,
    dailies: game.modules?.get?.("pf2e-dailies")?.active === true,
  };
}

export function conditionValue(actor, slug) {
  return Math.max(0, ...conditionList(actor).filter((c) => c.slug === slug).map((c) => num(c.value ?? 1, 1)));
}

/** The bonus in an attack's label: "+6" from "+6 (MAP -4)", or from an NPC's "Strike +6". */
export const bonusOf = (label) => String(label ?? "").replace(/\s*\(.*\)\s*$/, "").replace(/^[^+\-−\d]+(?=[+\-−]\d)/, "");

// Starfinder fires some weapons at an area: the targets save against a DC, and it takes two actions (a grenade one).
const AREA_KINDS = new Set(["area-fire", "auto-fire"]);

/** Area Fire or Auto-Fire: { kind, label, cost, dc }; null for an ordinary Strike. */
export function areaOf(strike) {
  if (!AREA_KINDS.has(strike?.type)) return null;
  return { kind: strike.type, label: loc(strike.attackRollType ?? ""), cost: strike.item?.baseType === "grenade" ? 1 : 2, dc: num(strike.statistic?.dc?.value) };
}

// The system labels variants "+10 (MAP -4)"; the dock shows the bonus and puts the penalty in the tooltip.
// An area attack has one, "Area Fire (DC 20)": the dock shows the DC.
function variantList(strike) {
  const area = areaOf(strike);
  return values(strike?.variants).map((variant, v) => ({
    index: v,
    label: area ? `DC ${area.dc}` : bonusOf(variant.label),
    title: variant.label,
  }));
}

/** Draw, Sheathe, Drop, Change grip, Raise a Shield… as the system offers them for this weapon right now. */
function auxiliaryList(strike) {
  return strikeAuxiliaries(strike).map((aux, index) => ({
    index,
    label: aux.label,
    annotation: aux.annotation ?? null,
    hands: num(aux.hands),
    glyph: aux.glyph ?? actionGlyph(aux.actions),
    cost: aux.actions ? { type: "action", value: Number(aux.actions) } : null,
    options: values(aux.options).map((option) => ({ value: option.value, label: loc(option.label) })),
  }));
}

function versatileList(strike) {
  const options = values(strike.versatileOptions);
  if (options.length < 2) return [];
  return options.map((option) => ({ value: option.value, label: loc(option.label), glyph: option.glyph, selected: Boolean(option.selected) }));
}

export const altUsageLabel = ({ item }) => loc(item?.isThrown ? "PF2E.TraitThrown" : item?.isRanged ? "PF2E.NPCAttackRanged" : "PF2E.NPCAttackMelee");

// The pictures of the system's weapons by slug, read from its equipment compendium once the world is ready (weapon-art.js).
let weaponArt = new Map();
export const setWeaponArt = (art) => { weaponArt = art; };
// The same for feats, actions and bestiary abilities.
let abilityPictures = new Map();
export const setAbilityArt = (art) => { abilityPictures = art; };

/** A strike's picture: its own, or art found for it when it only has a stock one. */
function strikeImage(strike) {
  const img = strike.item?.img ?? strike.imageUrl ?? "icons/svg/sword.svg";
  return isStockArt(img) ? strikeArt({ slug: strike.slug, label: strike.label }, weaponArt) ?? img : img;
}

/** "Ammo is Built In" on a weapon's sheet: it shoots without ammunition, whatever stack was chosen for it before. */
const ammoBuiltIn = (item) => item?.system?.ammo?.builtIn === true;

/** What is left to shoot or throw: "20" arrows in it, "×3" daggers. "" when it doesn't count. */
function countOf(item, thrown) {
  const ammo = ammoBuiltIn(item) ? null : item?.ammo;
  if (ammo && ammo !== item) return String(ammo.isOfType?.("ammo") && num(ammo.uses?.max, 0) > 1 ? num(ammo.uses.value, 0) : num(ammo.quantity, 0));
  return thrown && num(item?.quantity, 0) > 1 ? `×${num(item.quantity, 0)}` : "";
}

/** How far a strike reaches, in feet: a ranged weapon's range increment, a melee one's reach. */
function reachOf(item, actor) {
  if (item?.isRanged) return num(item.range?.increment, 0) || null;
  return num(actor?.getReach?.({ action: "attack", weapon: item }), 5) || 5;
}

/** Another way to use the same weapon (a thrown dagger, a melee-usable ranged weapon). */
function altUsageList(strike, actor) {
  return values(strike.altUsages).map((alt, index) => {
    const area = areaOf(alt);
    return {
      index,
      label: area ? area.label : altUsageLabel(alt),
      ranged: Boolean(alt.item?.isRanged),
      thrown: Boolean(alt.item?.isThrown),
      reach: reachOf(alt.item, actor),
      variants: variantList(alt),
      // An area attack's damage comes with its own chat card.
      hasDamage: !area && typeof alt.damage === "function",
      area,
    };
  });
}

/** Ammunition for weapons that use it: what is loaded, and what could be. */
function ammoInfo(strike) {
  const ammo = strike.ammunition;
  // An NPC has nothing to load with: it is loaded or it isn't.
  const npc = npcReload(strike);
  if (npc) return { requiresReload: true, glyph: String(npc.cost), capacity: 1, loaded: Number(npc.loaded), selected: null, compatible: [{ id: "", label: "" }] };
  // PF2e lists built-in ammunition as nothing loaded and nothing to load, and shoots all the same.
  if (!ammo || ammoBuiltIn(strike.item)) return null;
  const capacity = num(ammo.capacity, 0);
  return {
    requiresReload: Boolean(ammo.requiresReload),
    glyph: ammo.reloadGlyph ?? "",
    capacity,
    loaded: Math.max(0, capacity - num(ammo.remaining, 0)),
    selected: ammo.selected?.id ?? null,
    compatible: values(ammo.compatible).map((entry) => ({ id: entry.id, label: entry.label })),
  };
}

// Token movement actions and the PF2e speed each one uses.
const MOVE_SPEEDS = { walk: "land", travel: "travel", fly: "fly", swim: "swim", climb: "climb", burrow: "burrow" };

function speedValue(speed) {
  return num(speed?.total ?? speed?.value ?? speed, 0);
}

// Basic actions that need a speed of their own.
const NEEDS_SPEED = { fly: "fly", burrow: "burrow" };

/** The basic actions without the ways of moving this creature doesn't have. */
export function movesWith(actions, actor) {
  const speeds = actor.system?.movement?.speeds ?? {};
  return actions.filter(({ slug }) => !NEEDS_SPEED[slug] || speedValue(speeds[NEEDS_SPEED[slug]]) > 0);
}

/** Aid by what a click on it does now: on one's own turn it gets ready to Aid, for an action; else it is the reaction. */
export const aidNow = (actions, prepares, name) => (prepares ? actions.map((a) => (a.slug === "aid" ? { ...a, name, glyph: "1" } : a)) : actions);

/** The speed for the token's current movement action, and the actions this creature can switch to. */
function movementInfo(actor) {
  const speeds = actor.system?.movement?.speeds ?? {};
  const token = globalThis.canvas?.tokens?.controlled?.find((entry) => entry.actor === actor)?.document
    ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const labelOf = (action) => loc(globalThis.CONFIG?.Token?.movement?.actions?.[action]?.label ?? action);
  const options = Object.entries(MOVE_SPEEDS)
    .map(([action, key]) => ({ action, label: labelOf(action), value: speedValue(speeds[key] ?? (key === "travel" ? speeds.land : null)) }))
    .filter((option) => option.value > 0 && (option.action !== "travel" || token?.movementAction === "travel"));
  const action = token?.movementAction && MOVE_SPEEDS[token.movementAction] ? token.movementAction : "walk";
  const current = options.find((option) => option.action === action) ?? options[0] ?? null;
  return current ? { ...current, options, canChange: Boolean(token?.isOwner) && options.length > 1 } : null;
}

/** It is this creature's turn in a running encounter, or the turn it acts in, and this user may end it. */
export function isOwnTurn(actor) {
  const combat = globalThis.game?.combat;
  if (!combat?.started || !combat.combatant?.isOwner) return false;
  return combat.combatant.actor === actor || turnEntry(actor, combat)?.id === combat.combatant.id;
}

/** Hero points, or the mythic points a mythic character has instead: { key, value, max }. */
export function storyPoints(actor) {
  const { heroPoints, mythicPoints } = actor?.system?.resources ?? {};
  const [key, points] = num(mythicPoints?.max) > 0 ? ["mythicPoints", mythicPoints] : ["heroPoints", heroPoints];
  const max = num(points?.max ?? 3);
  return points && max > 0 ? { key, value: num(points.value), max } : null;
}

/** What the weapon itself is known for (agile, reach 10 feet…): the strike's own traits only name the attack. */
function weaponTraits(strike) {
  const known = globalThis.CONFIG?.PF2E ?? {};
  return values(strike.item?.system?.traits?.value).filter((slug) => slug !== "consumable" && (known.weaponTraits?.[slug] || known.npcAttackTraits?.[slug]))
    .map((slug) => ({ slug, label: loc(known.weaponTraits?.[slug] ?? known.npcAttackTraits[slug]), description: loc(known.traitsDescriptions?.[slug] ?? "") }));
}

export function strikeList(actor) {
  return values(actor.system?.actions)
    .map((strike, index) => ({ strike, index }))
    .filter(({ strike }) => (strike?.type === "strike" || AREA_KINDS.has(strike?.type)) && strike.visible !== false)
    .map(({ strike, index }) => ({
      index,
      slug: strike.slug ?? null,
      label: strike.label,
      mod: num(strike.totalModifier),
      img: strikeImage(strike),
      // This use of it: a dagger's own Strike is melee, its throw is among the other usages.
      thrown: Boolean(strike.item?.isThrown),
      count: countOf(strike.item, [strike, ...values(strike.altUsages)].some((usage) => usage.item?.isThrown)),
      ready: strikeReady(strike),
      // A bomb from Quick Alchemy that is no longer potent.
      expired: Boolean(strike.item) && hasExpired(strike.item),
      hands: handsNeeded(strike),
      ranged: Boolean(strike.item?.isRanged),
      reach: reachOf(strike.item, actor),
      agile: values(strike.traits).some((trait) => (trait.name ?? trait) === "agile"),
      weaponTraits: weaponTraits(strike),
      traits: values(strike.traits).map((trait) => ({ slug: trait.name ?? String(trait), label: trait.label ?? trait.name ?? String(trait), description: loc(trait.description ?? "") })),
      variants: variantList(strike),
      hasDamage: !areaOf(strike) && typeof strike.damage === "function",
      area: areaOf(strike),
      auxiliary: auxiliaryList(strike),
      versatile: versatileList(strike),
      altUsages: altUsageList(strike, actor),
      ammo: ammoInfo(strike),
    }));
}

/** The character's exploration activities and which are active (system.exploration holds their ids). */
function explorationList(actor) {
  if (actor.type !== "character") return [];
  const active = new Set(values(actor.system?.exploration));
  return values(actor.itemTypes?.action)
    .filter((item) => values(item.system?.traits?.value).includes("exploration"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => ({ id: item.id, name: item.name, img: item.img, active: active.has(item.id) }));
}

/** What it can do. A familiar's abilities are all here, also those that are always on. */
export function actionList(actor) {
  return values(actor.itemTypes?.action)
    .concat(values(actor.itemTypes?.feat).filter((feat) => itemCost(feat)))
    .map((item) => ({ item, cost: itemCost(item) }))
    .filter(({ cost }) => cost || actor.type === "familiar")
    .sort((a, b) => a.item.name.localeCompare(b.item.name))
    .map(({ item, cost }) => ({
      id: item.id,
      slug: item.slug ?? item.system?.slug ?? null,
      name: item.name,
      img: isStockArt(item.img) ? abilityArt({ slug: item.slug ?? item.system?.slug, name: item.name }, abilityPictures) ?? item.img : item.img,
      glyph: actionGlyph(cost),
      cost,
      frequency: item.system?.frequency?.max ? { value: num(item.system.frequency.value), max: num(item.system.frequency.max) } : null,
      recharge: rechargeOf(actor, item),
      attack: values(item.system?.traits?.value).includes("attack"),
      medicine: (item.slug ?? item.system?.slug) === "battle-medicine" ? safely(() => battleMarker(actor)) : null,
    }));
}

/** A monster's abilities that are always on, auras first (with how far they reach), then by name. A familiar lists them among its abilities; a character's are its feats. */
export function passiveList(actor) {
  if (actor.type !== "npc") return [];
  return values(actor.itemTypes?.action)
    // Exploration and downtime activities have no cost either, but aren't always on.
    .filter((item) => !itemCost(item) && !values(item.system?.traits?.value).some((trait) => trait === "exploration" || trait === "downtime"))
    .map((item) => {
      const aura = values(item.system?.traits?.value).includes("aura");
      const radius = Number(values(item.system?.rules).find((rule) => rule?.key === "Aura")?.radius);
      return {
        id: item.id,
        slug: item.slug ?? item.system?.slug ?? null,
        name: item.name,
        img: isStockArt(item.img) ? abilityArt({ slug: item.slug ?? item.system?.slug, name: item.name }, abilityPictures) ?? item.img : item.img,
        aura,
        radius: aura && Number.isFinite(radius) && radius > 0 ? radius : null,
      };
    })
    .sort((a, b) => Number(b.aura) - Number(a.aura) || a.name.localeCompare(b.name));
}

const SAVE_STATS = ["fortitude", "reflex", "will", "unarmed"];

/** The skills (and perception) an action rolls, from the system's action registry. */
function actionStatistics(action) {
  return [action.statistic].flat().filter((stat) => stat && !SAVE_STATS.includes(stat));
}

function actionEntry(action) {
  const traits = values(action.traits);
  return {
    slug: action.slug,
    name: loc(action.name),
    img: action.img,
    glyph: actionGlyph(action.cost),
    // Exploration and downtime activities have no action cost; the dock names their kind instead.
    kind: action.cost ? "" : traits.includes("downtime") ? "downtime" : traits.includes("exploration") ? "exploration" : "",
    attack: traits.includes("attack"),
    secret: traits.includes("secret"),
    // What it rolls against: "will", "reflex"... A fixed DC or a function says nothing about the target.
    dc: typeof action.difficultyClass === "string" ? action.difficultyClass : null,
  };
}

function registryActions() {
  const registry = globalThis.game?.pf2e?.actions;
  return registry ? values(registry) : [];
}

// One roll counts for every skill, so it isn't repeated under each of them.
const EVERY_SKILL = "recall-knowledge";

/** Actions that roll no skill of their own: Aid, Interact, Take Cover, Raise a Shield and the like. */
export function basicActionList(actions = registryActions()) {
  return actions
    .filter((action) => action.cost && (action.slug === EVERY_SKILL || !actionStatistics(action).length))
    .map(actionEntry)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** skill slug → its actions, e.g. athletics → Climb, Force Open, Grapple… */
export function skillActionMap(actions = registryActions()) {
  const map = {};
  for (const action of actions) {
    if (action.slug === EVERY_SKILL) continue;
    for (const stat of actionStatistics(action)) (map[stat] ??= []).push(actionEntry(action));
  }
  // Encounter actions first, then exploration, then downtime.
  const order = (entry) => (entry.glyph ? 0 : entry.kind === "exploration" ? 1 : 2);
  for (const list of Object.values(map)) list.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  return map;
}

// The system offers these to everyone; only a feat lets you use them.
const NEEDS_FEAT = new Set(["encouraging-words", "divine-disharmony"]);

/** A skill's actions without those this creature lacks the feat for. */
export function skillActionsFor(actor, actions) {
  return actions.filter(({ slug }) => !NEEDS_FEAT.has(slug) || values(actor.itemTypes?.feat).some((feat) => (feat.slug ?? feat.system?.slug) === slug));
}

function skillList(actor) {
  const actions = skillActionMap();
  return Object.entries(actor.skills ?? {})
    .map(([slug, skill]) => ({
      slug, label: skill.label ?? slug, mod: num(skill.mod), rank: num(skill.rank, 0), lore: Boolean(skill.lore), actions: skillActionsFor(actor, actions[slug] ?? []),
      // NPCs list every skill; only the ones in their stat block are "proficient".
      trained: actor.type === "npc" ? skill.proficient !== false : true,
    }))
    .sort((a, b) => Number(a.lore) - Number(b.lore) || a.label.localeCompare(b.label));
}

export function perceptionActions() {
  return skillActionMap().perception ?? [];
}

/** What a spell rolls: the save it calls for and its DC, or the spell attack. */
function spellRoll(spell, entry) {
  const statistic = spell.statistic ?? entry.statistic;
  const save = spell.system?.defense?.save?.statistic ?? null;
  return {
    save,
    saveLabel: save ? loc(globalThis.CONFIG?.PF2E?.saves?.[save] ?? save) : "",
    dc: num(statistic?.dc?.value, null),
    attack: Boolean(spell.isAttack),
    ranged: !spell.isMelee,
    mod: num(statistic?.check?.mod ?? statistic?.mod, null),
  };
}

/** How an entry casts ("prepared", "flexible", "spontaneous", "innate", "focus"…), its spell DC and attack. */
export const entryStats = (entry) => ({
  kind: entry?.isFlexible ? "flexible" : entry?.system?.prepared?.value ?? null,
  dc: maybe(entry?.statistic?.dc?.value),
  mod: maybe(entry?.statistic?.check?.mod),
});
const maybe = (value) => (value == null ? null : num(value, null));

// getSheetData per spellcasting entry is the slowest part of a dock redraw, and combat, token and time changes
// redraw the dock without touching spells. Kept per actor until it or one of its items changes, or the sidebar actor
// an unlinked token takes them from: nothing says that the token's own actor changed along with it.
const spellCache = new WeakMap();
const spellChanges = new WeakMap();
const changesBehind = (actor) => spellChanges.get((actor.isToken && actor.token?.baseActor) || actor) ?? 0;

export function spellEntries(actor) {
  const changes = changesBehind(actor);
  const kept = spellCache.get(actor);
  if (kept?.changes === changes) return kept.entries;
  const entries = readSpellEntries(actor);
  spellCache.set(actor, { entries, changes });
  entries.catch(() => forgetSpellEntries(actor));
  return entries;
}

export function forgetSpellEntries(actor) {
  if (!actor) return;
  spellCache.delete(actor);
  spellChanges.set(actor, (spellChanges.get(actor) ?? 0) + 1);
}

/** Drops an actor's spells whenever the actor, one of its items or its token's own data changes. */
export function watchSpellEntries() {
  Hooks.on("updateActor", (actor) => forgetSpellEntries(actor));
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, (item) => forgetSpellEntries(item.parent));
  Hooks.on("updateToken", (token, change) => {
    if ("delta" in change || "actorLink" in change) forgetSpellEntries(token.actor);
  });
}

async function readSpellEntries(actor) {
  const { regular, ritual } = actor.spellcasting ?? {};
  const entries = [...values(regular), ...(ritual ? [ritual] : [])];
  const out = [];
  for (const entry of entries) {
    const data = await entry.getSheetData?.().catch(() => null);
    if (!data?.groups) continue;
    out.push({
      id: entry.id,
      name: entry.name,
      ritual: entry === ritual,
      ...entryStats(entry),
      groups: data.groups.map((group) => ({
        id: String(group.id),
        label: loc(group.label),
        // Spontaneous and flexible ranks keep a slot count on the entry; focus spells share the actor's focus pool.
        // Prepared ranks report a max but no value: their spells are the slots, each expended on its own.
        uses: group.uses?.max && group.uses.value !== undefined ? {
          value: num(group.uses.value),
          max: num(group.uses.max),
          kind: entry.isFocusPool ? "focus" : "slot",
          rank: group.number ?? null,
        } : null,
        spells: values(group.active).map((active, slot) => {
          if (!active?.spell) return null;
          const cost = spellCost(active.spell);
          return {
            id: active.spell.id,
            name: active.spell.name,
            img: active.spell.img,
            slot,
            rank: active.castRank ?? group.number ?? null,
            // The system calls an innate spell without a count expended, also one that never runs out.
            expended: Boolean(active.expended) && !active.spell.atWill,
            uses: active.uses?.max ? { value: num(active.uses.value), max: num(active.uses.max) } : null,
            prepared: Boolean(entry.isPrepared) && group.id !== "cantrips",
            glyph: actionGlyph(cost) || (active.spell.system?.time?.value ?? ""),
            cost,
            ...spellRoll(active.spell, entry),
          };
        }).filter(Boolean),
      })).filter((group) => group.spells.length),
    });
  }
  return out.filter((entry) => entry.groups.length);
}

/** Whether the system rolls healing for it. Void heals only the undead; what an unidentified item does stays a secret. */
export function healsWhenUsed(item) {
  const { kind, type } = item.system?.damage ?? {};
  return kind === "healing" && type !== "void" && item.isIdentified !== false;
}

/** The consumables on their own, for the bar and the search; the tab shows everything (gear.js). */
function inventoryList(actor) {
  return values(actor.itemTypes?.consumable).map((item) => ({
    id: item.id,
    name: item.name,
    img: item.img,
    quantity: num(item.quantity ?? item.system?.quantity, 1),
    uses: item.uses?.max > 1 ? { value: num(item.uses.value), max: num(item.uses.max) } : null,
    glyph: consumableGlyph(item),
    heals: healsWhenUsed(item),
    expired: hasExpired(item),
  }));
}

/**
 * Everything the dock shows for one actor. `record` is the resolved turn record. `formulas`: also the damage of each
 * strike and blast, which takes the system as long as all the rest. `brewing`: also what Quick Alchemy can make.
 */
export async function dockData(actor, { record, budget, paid = null, trackActions = true, hotbar = false, formulas = false, brewing = false } = {}) {
  const hpData = actor.system?.attributes?.hp ?? {};
  const hp = { value: num(hpData.value), max: num(hpData.max), temp: num(hpData.temp) };
  const shield = actor.attributes?.shield ?? actor.system?.attributes?.shield;
  // PF2e 8.x keeps speeds under system.movement.speeds; older data used attributes.speed.
  const speed = actor.system?.movement?.speeds?.land ?? actor.system?.attributes?.speed;
  const data = {
    name: actor.name,
    img: actor.img,
    levelLabel: actor.type === "character"
      ? `${actor.class?.name ?? ""} ${actor.level ?? ""}`.trim()
      : globalThis.game?.i18n?.format?.("PF2E.LevelN", { level: actor.level ?? "" }) ?? `Level ${actor.level ?? ""}`,
    isNpc: actor.type === "npc",
    // The GM's switches beside an NPC's stats: its side and elite/weak.
    sides: actor.type === "npc" && globalThis.game?.user?.isGM ? { alliance: actor.alliance ?? null, adjustment: actor.system?.attributes?.adjustment ?? null } : null,
    isFamiliar: actor.type === "familiar",
    hp: { ...hp, ratio: hpRatio(hp), tone: healthTone(hp) },
    ac: num(actor.armorClass?.value ?? actor.system?.attributes?.ac?.value),
    shieldRaised: Boolean(shield?.raised),
    shield: shield?.itemId ? {
      id: shield.itemId, name: shield.name, img: shield.icon, ac: num(shield.ac), hardness: num(shield.hardness),
      hp: num(shield.hp?.value), max: num(shield.hp?.max), bt: num(shield.brokenThreshold ?? shield.hp?.brokenThreshold),
      raised: Boolean(shield.raised), broken: Boolean(shield.broken), destroyed: Boolean(shield.destroyed),
    } : null,
    perception: num(actor.perception?.mod ?? actor.system?.perception?.mod),
    speed: num(speed?.total ?? speed?.value),
    movement: movementInfo(actor),
    saves: SAVES.map((slug) => ({ slug, label: actor.saves?.[slug]?.label ?? slug, short: loc(`PF2E.Saves${slug[0].toUpperCase()}${slug.slice(1)}Short`), mod: num(actor.saves?.[slug]?.mod) })),
    heroPoints: storyPoints(actor),
    conditions: conditionList(actor),
    effects: effectList(actor),
    extras: heroExtras(actor),
    life: lifeData(actor),
    toggles: toggleList(actor),
    strikes: formulas ? await addDamageFormulas(actor, strikeList(actor)) : strikeList(actor),
    blasts: formulas ? await blastList(actor) : readBlasts(actor),
    actions: actionList(actor),
    // Treat Wounds' marks on its card and chip: the target, and who is immune.
    treatWounds: safely(() => treatMarker(actor)),
    passives: passiveList(actor),
    heroActions: heroActionData(actor, storyPoints(actor)?.value ?? null),
    basicActions: aidNow(movesWith(basicActionList(), actor), safely(() => aidPrepares(actor)), loc(`${I18N}.Held.Prepare`)),
    exploration: explorationList(actor),
    endTurn: isOwnTurn(actor),
    skills: skillList(actor),
    perceptionActions: perceptionActions(),
    spells: await spellEntries(actor),
    activations: activationList(actor, { roll: spellRoll, stats: entryStats }),
    caster: values(actor.spellcasting?.regular).length > 0,
    inventory: inventoryList(actor),
    gear: gearData(actor),
    alchemy: await alchemyData(actor, { open: brewing }),
    economy: trackActions ? { budget, spent: record?.spent ?? 0, reactionUsed: Boolean(record?.reactionUsed), attacks: record?.attacks ?? 0, paid: paid && { ...paid, label: game.i18n.localize("PF2E.ConditionTypeStunned") } } : null,
  };
  data.resources = safely(() => resourceList(actor, { brews: Boolean(data.alchemy) })) ?? [];
  data.hotbar = hotbar ? barFor(actor, data) : null;
  return data;
}
