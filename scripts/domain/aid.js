// Aid: what each result gives the ally, and which numbers on the die get there. Pure.

const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];
export const AID_DC = 15;

/** The degree a die gets with `mod` against `dc`: 10 off either way is critical, and a 1 or a 20 moves it by one. */
export function degreeOf(die, mod, dc) {
  const total = die + mod;
  const degree = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  return DEGREES[Math.min(3, Math.max(0, degree + (die === 20 ? 1 : die === 1 ? -1 : 0)))];
}

/** The circumstance bonus a result gives. A critical success is worth more to a master and a legend of the check. */
export function aidBonus(outcome, rank = 0) {
  if (outcome === "criticalSuccess") return Math.max(2, Math.min(4, rank));
  return { success: 1, criticalFailure: -1 }[outcome] ?? 0;
}

/** What each roll gives, lowest first: [{ low, high, bonus }]. */
export function aidOdds({ mod, dc, rank = 0 }) {
  const spans = [];
  for (let die = 1; die <= 20; die++) {
    const bonus = aidBonus(degreeOf(die, mod, dc), rank);
    if (spans.at(-1)?.bonus === bonus) spans.at(-1).high = die;
    else spans.push({ low: die, high: die, bonus });
  }
  return spans;
}

/**
 * Whether something got ready on a creature's turn still stands: until its next turn starts. `lastTurn`: the round of
 * the turn it last started (domain/economy.js).
 */
export const stands = (record, lastTurn) => Boolean(record) && Number.isFinite(record.round) && record.round >= lastTurn;
