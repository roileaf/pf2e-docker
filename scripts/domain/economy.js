// The action economy for one creature's turn, as plain data.
// A turn record: { round, spent, attacks, reactionUsed }. `round` is the round of the creature's own turn it belongs to.

/** Actions available at the start of a turn. Stunned and slowed do not stack; the larger one applies. */
export function turnBudget({ base = 3, slowed = 0, stunned = 0, quickened = false } = {}) {
  const lost = Math.max(Number(slowed) || 0, Number(stunned) || 0);
  return Math.max(0, base + (quickened ? 1 : 0) - lost);
}

/** The condition that takes actions from a turn, from a list of { slug, value }; null when none does. */
export function lostActions(conditions = []) {
  const value = (slug) => conditions.find((c) => c.slug === slug && c.value > 0) ?? null;
  const [stunned, slowed] = [value("stunned"), value("slowed")];
  const most = stunned && stunned.value >= (slowed?.value ?? 0) ? stunned : slowed;
  return most && { slug: most.slug, label: most.label, value: most.value };
}

export function freshRecord({ round = null } = {}) {
  return { round, spent: 0, attacks: 0, reactionUsed: false };
}

/** The round a creature last started a turn in: this one if it is acting or has acted, else the one before. */
export function lastTurnRound({ round, turn, index }) {
  return index <= (turn ?? -1) ? round : round - 1;
}

/**
 * The record to show for a creature. Inside combat, actions and the reaction reset when its own turn starts
 * (`lastTurn` is the round of that turn), so a reaction used on someone else's turn stays spent until then.
 * Turns are told apart by round, not by place in the order, which shifts when combatants come and go.
 * Off its own turn there is no multiple attack penalty.
 */
export function resolveRecord(record, { inCombat, ownTurn, lastTurn }) {
  if (!inCombat) return record ?? freshRecord();
  const current = record && (ownTurn ? record.round === lastTurn : (record.round ?? 0) >= lastTurn);
  const shown = current ? record : freshRecord({ round: lastTurn });
  return ownTurn ? shown : { ...shown, attacks: 0 };
}

/**
 * What a use takes from the turn. Off its own turn a creature has only its reaction, so a Strike or a readied
 * action takes that. If the reaction is already used, the use is most likely what it was spent on (the Strike
 * of a Reactive Strike), so nothing more is taken.
 */
export function turnCharge({ actions = 0, reaction = false, attack = false }, { ownTurn, record }) {
  if (ownTurn) return { actions, reaction, attack };
  return { actions: 0, reaction: reaction || (actions > 0 && !record?.reactionUsed), attack: false };
}

/**
 * Spend a cost. Returns { record, over } and never changes the record passed in. `over` names what ran out
 * ("actions" or "reaction"), or is null; the cost is recorded either way.
 */
export function spend(record, { actions = 0, reaction = false, attack = false } = {}, budget = 3) {
  const next = { ...record, spent: record.spent + actions };
  let over = actions > 0 && next.spent > budget ? "actions" : null;
  if (reaction) {
    if (record.reactionUsed) over = "reaction";
    next.reactionUsed = true;
  }
  if (attack) next.attacks = (record.attacks ?? 0) + 1;
  return { record: next, over };
}

/** Set the number of actions spent directly (clicking a glyph). Stops at the budget, or where it already is past it. */
export function setSpent(record, spent, budget = 3) {
  return { ...record, spent: Math.max(0, Math.min(Math.max(budget, record.spent), spent)) };
}

/** Which multiple attack penalty applies to the next attack: 0, 1 (second) or 2 (third and later). */
export function mapIndex(record) {
  return Math.min(2, Math.max(0, record?.attacks ?? 0));
}

const COUNTS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, 1: 1, 2: 2, 3: 3, 4: 4 };

/** Times a capitalised action word is done: "Stride twice" 2, "Stride" 1, none 0. Plurals ("Strides") are triggers, not uses. */
const moves = (text, word) => (new RegExp(`\\b${word} twice\\b`).test(text) ? 2 : new RegExp(`\\b${word}\\b`).test(text) ? 1 : 0);

/**
 * The Strikes, Strides and Steps an action's own text says it makes: "Make two Strikes" (Twin Takedown, Double
 * Slice), "make a melee Strike" (Power Attack), "Stride twice ... make a melee Strike" (Sudden Charge), "Strike
 * twice", "Step". Returns only the kinds it makes, e.g. { stride: 2, strike: 1 }.
 */
export function includedActions(html) {
  const text = String(html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  const twice = /\bStrikes? twice\b/i.test(text) ? 2 : 0;
  const made = /\bmake (a|an|one|two|three|four|[1-4]) (?:[\w-]+ ){0,2}?Strikes?\b/i.exec(text);
  const found = { strike: Math.max(twice, made ? COUNTS[made[1].toLowerCase()] : 0), stride: moves(text, "Stride"), step: moves(text, "Step") };
  return Object.fromEntries(Object.entries(found).filter(([, n]) => n > 0));
}

/**
 * A use of `kind` ("strike", "stride", "step", or null for anything else) after an action that paid for it:
 * `record.covered` says how many of each are left. One that is paid for takes no action (a Strike still counts as
 * an attack); anything else ends what was left. Returns the charge to spend and the record after it.
 */
export function coverUse(record, kind, charge) {
  const covered = record?.covered ?? {};
  const left = kind ? covered[kind] ?? 0 : 0;
  if (left <= 0) return { charge, record: { ...record, covered: {} } };
  return { charge: { ...charge, actions: 0 }, record: { ...record, covered: { ...covered, [kind]: left - 1 } } };
}
