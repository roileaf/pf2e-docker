// The rules of a recovery check: what each result does to the dying value, and what is left to decide. Pure.

const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];
const CHANGE = { criticalFailure: 2, failure: 1, success: -1, criticalSuccess: -2 };

export const outcomeOf = (degree) => DEGREES[degree] ?? null;
export const worsens = (outcome) => CHANGE[outcome] > 0;

/** Where a result leaves a dying creature: { to, ended }, `ended`: "stable", "dead" or null while it goes on. */
export function resultOf(outcome, { dying, max }) {
  const to = Math.min(max, Math.max(0, dying + (CHANGE[outcome] ?? 0)));
  return { to, ended: to === 0 ? "stable" : to >= max ? "dead" : null };
}

/** The outcome of a flat check: 10 off either way is critical, and a 1 or a 20 moves it by one. */
function flat(die, dc) {
  const degree = die >= dc + 10 ? 3 : die >= dc ? 2 : die <= dc - 10 ? 0 : 1;
  return DEGREES[Math.min(3, Math.max(0, degree + (die === 20 ? 1 : die === 1 ? -1 : 0)))];
}

/** What each roll does, lowest first: [{ low, high, to, ended }]. Rolls that come to the same are one. */
export function odds({ dc, dying, max }) {
  const spans = [];
  for (let die = 1; die <= 20; die++) {
    const result = resultOf(flat(die, dc), { dying, max });
    const last = spans.at(-1);
    if (last?.to === result.to) last.high = die;
    else spans.push({ low: die, high: die, ...result });
  }
  return spans;
}

/** Whether a result waits for the player: it gets worse, and Hero Points could still change it. */
export const waits = (outcome, heroPoints) => worsens(outcome) && heroPoints > 0;
