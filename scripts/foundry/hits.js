// The d20 roll that hits a creature with what is in hand, for the hover tag and the creature card.
import { acAgainst, needed } from "../domain/bar.js";
import { rangeCheck } from "./range-finder.js";

const isFist = (strike) => ["fist", "basic-unarmed"].includes(strike.slug ?? strike.item?.slug);

/** How a strike reaches the target: { penalty }, or null when it doesn't. */
function reaches(from, target, strike, actionIndex) {
  const check = rangeCheck(from, { item: strike.item, actionIndex }, target);
  if (check) return check.inRange ? { penalty: Math.abs(check.penalty) || 0 } : null;
  const reach = from.actor.getReach?.({ action: "attack", weapon: strike.item }) ?? 5;
  return from.distanceTo(target) <= reach ? { penalty: 0 } : null;
}

/**
 * { label, need } for the first strike that reaches `target`, weapons before fists, or null. `ac` is what this
 * user may know (`rangedAc` without flanking), `attacks` how many were made this turn.
 */
export function nextHit(from, target, { ac, rangedAc = ac, attacks = 0 } = {}) {
  const foe = target?.actor;
  if (!from?.actor || !foe || !Number.isFinite(ac) || foe.alliance === (from.actor.alliance ?? "party")) return null;
  const strikes = [...(from.actor.system?.actions ?? [])].map((strike, index) => ({ strike, index }))
    // Starfinder's Area Fire has a DC instead of an attack roll.
    .filter(({ strike }) => strike?.type === "strike" && strike?.variants?.length && strike.ready !== false)
    .sort((a, b) => Number(isFist(a.strike)) - Number(isFist(b.strike)));
  for (const { strike, index } of strikes) {
    const reach = reaches(from, target, strike, index);
    if (!reach) continue;
    const variant = strike.variants[Math.min(attacks, strike.variants.length - 1)];
    const mod = Number(String(variant.label ?? "").replace("−", "-").match(/[+-]?\d+/)?.[0]);
    if (Number.isFinite(mod)) return { label: strike.label, need: needed(mod - reach.penalty, acAgainst({ ac, rangedAc }, strike.item?.isRanged)) };
  }
  return null;
}
