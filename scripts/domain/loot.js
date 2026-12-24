// Loot the GM hands out: what the defeated carried, which of it the players see, who took what, and the coins split.
// A pile: { id, at, shown, sources: [{ actor, name, coins }], entries: [{ key, actor, item, name, img, type, quantity,
// on, source, to }], coins, coinsTo }. `to` is who has it; `gone` when it was no longer there to take. Pure.

/** In coppers. The other currencies (Starfinder's) don't change into each other. */
const COPPERS = { pp: 1000, gp: 100, sp: 10, cp: 1 };
const LOOSE = ["credits", "upb"];
export const UNITS = [...Object.keys(COPPERS), ...LOOSE];

const count = (value) => Math.max(0, Math.trunc(Number(value) || 0));

/** Only the coins there are: { gp: 3 }. */
export const purse = (coins) => Object.fromEntries(UNITS.map((unit) => [unit, count(coins?.[unit])]).filter(([, n]) => n > 0));

export const hasCoins = (coins) => Object.keys(purse(coins)).length > 0;

export const sumCoins = (list) => purse(Object.fromEntries(UNITS.map((unit) => [unit, list.reduce((sum, coins) => sum + count(coins?.[unit]), 0)])));

const inCoppers = (coins) => Object.entries(COPPERS).reduce((sum, [unit, worth]) => sum + count(coins?.[unit]) * worth, 0);

/** Whether a purse can pay this, changing coins if it must. */
export const covers = (coins, price) => inCoppers(coins) >= inCoppers(price) && LOOSE.every((unit) => count(coins?.[unit]) >= count(price?.[unit]));

/** The same share for each of `n`, in gold and less, and what can't be split. */
export function splitCoins(coins, n) {
  if (!(n > 0)) return { each: {}, rest: purse(coins) };
  const change = (coppers) => ({ gp: Math.floor(coppers / 100), sp: Math.floor((coppers % 100) / 10), cp: coppers % 10 });
  const coppers = inCoppers(coins);
  const loose = (of) => Object.fromEntries(LOOSE.map((unit) => [unit, of(count(coins?.[unit]))]));
  return {
    each: purse({ ...change(Math.floor(coppers / n)), ...loose((all) => Math.floor(all / n)) }),
    rest: purse({ ...change(coppers % n), ...loose((all) => all % n) }),
  };
}

/** Still there to be handed out. */
export const isFree = (entry) => !entry.to && !entry.gone;

/** Which free entries a tick stands for: one creature's, or everyone's. */
export const freeOf = (pile, actor = null) => pile.entries.filter((entry) => isFree(entry) && (!actor || entry.actor === actor));

/** "all", "some" or "none" of them are ticked; null with nothing left to tick. */
export function tickState(entries) {
  if (!entries.length) return null;
  const on = entries.filter((entry) => entry.on).length;
  return on === entries.length ? "all" : on ? "some" : "none";
}

/** A tick for several: all on, unless they all were. */
export const nextTick = (entries) => tickState(entries) !== "all";

/** What the players see. */
export const shownEntries = (pile) => pile.entries.filter((entry) => entry.on);

export const coinsLeft = (pile) => hasCoins(pile.coins) && !pile.coinsTo;

/** Nothing left for a player to take. */
export const allTaken = (pile) => !shownEntries(pile).some(isFree) && !coinsLeft(pile);

export const isWorthwhile = (pile) => pile.entries.length > 0 || hasCoins(pile.coins);

/** The creatures of an encounter to loot, each once: the opponents that went down. */
export function defeated(combatants) {
  const seen = new Set();
  return combatants.filter((combatant) => {
    const { actor } = combatant;
    if (actor?.type !== "npc" || actor.hasPlayerOwner || seen.has(actor.uuid)) return false;
    if (!(combatant.isDefeated || combatant.defeated || actor.isDead)) return false;
    seen.add(actor.uuid);
    return true;
  }).map(({ actor }) => actor);
}
