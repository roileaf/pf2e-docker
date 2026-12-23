// How long something made with Quick Alchemy stays potent. It is only said, never enforced: the item stays until its
// owner removes it. A combat here is { id, round, turn, order }, `order` its combatants' ids in turn order.
const ROUND = 6;

/**
 * What to keep on the item. `until`: "start" (of its maker's next turn), "nextEnd" (the end of that turn) or "end" (of
 * the turn it is made in). `own` is the maker's combatant, `time` the world's clock, for outside a fight.
 */
export function potency(until, { combat = null, own = null, time = 0 } = {}) {
  const mine = combat ? combat.order.indexOf(own) : -1;
  if (mine < 0) return { until, time };
  if (until === "end") return { until, time, combat: combat.id, round: combat.round, who: combat.order[combat.turn] };
  return { until, time, combat: combat.id, round: mine > combat.turn ? combat.round : combat.round + 1, who: own };
}

/** Whether that is over. `combat` is the fight it was made in, null once that is gone. */
export function isExpired(kept, { combat = null, time = 0 } = {}) {
  if (!kept) return false;
  if (!kept.combat || combat?.id !== kept.combat) return time - kept.time >= (kept.until === "nextEnd" ? 2 * ROUND : ROUND);
  if (combat.round !== kept.round) return combat.round > kept.round;
  const at = combat.order.indexOf(kept.who);
  return kept.until === "start" ? combat.turn >= at : combat.turn > at;
}
