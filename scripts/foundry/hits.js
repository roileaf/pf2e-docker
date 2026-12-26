// The d20 rolls that hit a creature, and the ones it saves on, for the hover tag and the creature card.
import { acAgainst, needed } from "../domain/bar.js";
import { bestSpellcasting } from "./actor-data.js";
import { readBlasts } from "./blasts.js";
import { rangeCheck } from "./range-finder.js";

const isFist = (strike) => ["fist", "basic-unarmed"].includes(strike.slug ?? strike.item?.slug);
const values = (list) => [...(list?.values?.() ?? list ?? [])];
const bonusIn = (label) => Number(String(label ?? "").replace("−", "-").match(/[+-]?\d+/)?.[0]);
const reachOf = (actor, weapon) => actor.getReach?.({ action: "attack", ...(weapon ? { weapon } : {}) }) ?? 5;

// "+1 Striking Longsword" beside a roll reads as more numbers, so it is just the Longsword.
const strikeName = (strike) => (/^\+\d/.test(strike.label) && strike.item?._source?.name) || strike.label;

/** How a strike reaches the target: { penalty }, or null when it doesn't. */
function reaches(from, target, item, actionIndex) {
  const check = rangeCheck(from, { item, ...(actionIndex === undefined ? {} : { actionIndex }) }, target);
  if (check) return check.inRange ? { penalty: Math.abs(check.penalty) || 0 } : null;
  return from.distanceTo(target) <= reachOf(from.actor, item) ? { penalty: 0 } : null;
}

/** Strikes in hand, thrown and other usages too, weapons before fists. */
function strikesOn(from, target, attacks) {
  return values(from.actor.system?.actions).map((strike, index) => ({ strike, index }))
    // Starfinder's Area Fire has a DC instead of an attack roll.
    .filter(({ strike }) => strike?.type === "strike" && strike.variants?.length && strike.ready !== false)
    .sort((a, b) => Number(isFist(a.strike)) - Number(isFist(b.strike)))
    .flatMap(({ strike, index }) => [{ usage: strike, index }, ...values(strike.altUsages).filter((alt) => alt?.variants?.length && alt.ready !== false).map((usage) => ({ usage }))]
      .flatMap(({ usage, index: at }) => {
        const reach = reaches(from, target, usage.item, at);
        if (!reach) return [];
        const mod = bonusIn(usage.variants[Math.min(attacks, usage.variants.length - 1)].label);
        return [{ label: strikeName(strike), mod: mod - reach.penalty, ranged: usage.item?.isRanged }];
      }));
}

/** Whether a spell can be cast now: a slot, a use or a focus point is left, or it needs none. */
function castable(actor, entry, spell) {
  const slots = entry.system?.slots ?? {};
  if (entry.isPrepared && !entry.isFlexible) return Object.values(slots).some((slot) => values(slot?.prepared).some((p) => p?.id === spell.id && !p.expended));
  if (spell.isCantrip || spell.atWill) return true;
  if (entry.isFocusPool || spell.isFocusSpell) return actor.system?.resources?.focus?.value > 0;
  if (entry.isInnate) return (spell.system?.location?.uses?.value ?? 1) > 0;
  const signature = Boolean(spell.system?.location?.signature) || entry.isFlexible;
  return Object.entries(slots).some(([key, slot]) => {
    const rank = Number(key.replace("slot", ""));
    return slot?.value > 0 && (rank === spell.rank || (signature && rank > spell.rank));
  });
}

/** Every attack spell that reaches. They share an attack bonus, so they are one entry, named after them all in `names`. */
function spellsOn(from, target, attacks, name) {
  const { actor } = from;
  return values(actor.spellcasting?.regular).filter((entry) => entry?.statistic).flatMap((entry) => values(entry.spells)
    .filter((spell) => spell?.isAttack && castable(actor, entry, spell))
    .flatMap((spell) => {
      const check = rangeCheck(from, { item: spell }, target);
      const mod = Number((spell.statistic ?? entry.statistic)?.check?.mod);
      return check?.inRange ? [{ label: name, names: [spell.name], mod: mod - 5 * Math.min(2, attacks), ranged: !spell.isMelee }] : [];
    }));
}

/** A kineticist's blasts, up close or from afar. */
function blastsOn(from, target, attacks) {
  const distance = from.distanceTo(target);
  return readBlasts(from.actor).filter((blast) => blast.ready).flatMap((blast) => blast.ways.flatMap((way) => {
    const { max, increment } = blast.reach ?? {};
    if (way.ranged ? !(distance <= max) : !(distance <= reachOf(from.actor))) return [];
    const penalty = way.ranged && increment ? 2 * Math.max(0, Math.ceil(distance / increment) - 1) : 0;
    return [{ label: blast.label, mod: bonusIn(way.variants[Math.min(attacks, way.variants.length - 1)]?.label) - penalty, ranged: way.ranged }];
  }));
}

const foes = (from, target) => Boolean(from?.actor && target?.actor && target.actor.alliance !== (from.actor.alliance ?? "party"));

/**
 * [{ label, need, names? }] for every attack that reaches `target`, easiest first, each name once. `ac` is what this user
 * may know (`rangedAc` without flanking), `attacks` how many were made this turn, `spellName` what spell attacks are called.
 */
export function hitList(from, target, { ac, rangedAc = ac, attacks = 0, spellName = "Spell attack" } = {}) {
  if (!Number.isFinite(ac) || !foes(from, target)) return [];
  const best = new Map();
  for (const { label, names, mod, ranged } of [...strikesOn(from, target, attacks), ...spellsOn(from, target, attacks, spellName), ...blastsOn(from, target, attacks)]) {
    if (!Number.isFinite(mod)) continue;
    const need = needed(mod, acAgainst({ ac, rangedAc }, ranged));
    const had = best.get(label);
    const all = names || had?.names ? { names: [...new Set([...(had?.names ?? []), ...(names ?? [])])] } : {};
    best.set(label, { label, need: had && parseInt(had.need, 10) <= parseInt(need, 10) ? had.need : need, ...all });
  }
  return [...best.values()].sort((a, b) => parseInt(a.need, 10) - parseInt(b.need, 10));
}

/** The DC a creature saves against: the best spell DC, or a kineticist's class DC. Null for allies and for anyone without. */
export function saveDcOn(from, target) {
  if (!foes(from, target)) return null;
  const { actor } = from;
  const spell = Number(bestSpellcasting(actor)?.statistic.dc?.value) || 0;
  const impulse = readBlasts(actor).length ? Number(actor.classDC?.dc?.value ?? actor.system?.attributes?.classDC?.value) || 0 : 0;
  return Math.max(spell, impulse) || null;
}
