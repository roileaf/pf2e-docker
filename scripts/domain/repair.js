// Repair: how many Hit Points each result gives an item back, and which numbers on the die get there. Pure.
import { degreeOf } from "./aid.js";

/** What a critical failure does to the item, less its Hardness. */
export const REPAIR_HARM = "2d6";

/** The Hit Points a result restores, by the proficiency rank in Crafting. */
export function repairAmount(outcome, rank = 0) {
  return outcome === "criticalSuccess" ? 10 + rank * 10 : outcome === "success" ? 5 + rank * 5 : 0;
}

/** What each roll does, lowest first: [{ low, high, harm, heal }]. */
export function repairOdds({ mod, dc, rank = 0 }) {
  const spans = [];
  for (let die = 1; die <= 20; die++) {
    const outcome = degreeOf(die, mod, dc);
    const last = spans.at(-1);
    if (last?.outcome === outcome) last.high = die;
    else spans.push({ low: die, high: die, outcome, harm: outcome === "criticalFailure", heal: repairAmount(outcome, rank) });
  }
  return spans;
}

/** Whether an item can be repaired: damaged, and not destroyed. `hp`: { value, max }. */
export const isRepairable = (hp) => Boolean(hp) && hp.max > 0 && hp.value > 0 && hp.value < hp.max;

/** Where a result leaves an item that had `from` Hit Points. `harm`: the damage rolled, before Hardness. */
export function repairedTo({ from, max, heal = 0, harm = 0, hardness = 0 }) {
  return Math.max(0, Math.min(max, from + heal - Math.max(0, harm - hardness)));
}
