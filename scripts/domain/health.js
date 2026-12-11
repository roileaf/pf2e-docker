// Health states: the word a player reads about a creature whose hit points they may not know.
// `from`: the percentage each starts at. The last is for 0 hit points. The GM can set their own (ui/health-states.js).
export const DEFAULT_STATES = Object.freeze([
  { from: 100, key: "unharmed" },
  { from: 75, key: "scratched" },
  { from: 50, key: "hurt" },
  { from: 25, key: "bloodied" },
  { from: 1, key: "nearDeath" },
  { from: 0, key: "down" },
]);

export const MAX_LABEL = 30;

/** The states in order, the highest first, from what the GM saved: { from, label } for each. Anything unusable is left out. */
export function healthStates(saved) {
  const byFrom = new Map();
  for (const state of Array.isArray(saved) ? saved : []) {
    const from = Math.min(100, Math.trunc(Number(state?.from)));
    const label = String(state?.label ?? "").trim().slice(0, MAX_LABEL);
    if (label && from >= 0 && !byFrom.has(from)) byFrom.set(from, { from, label });
  }
  const zero = byFrom.get(0) ?? DEFAULT_STATES.at(-1);
  byFrom.delete(0);
  const living = byFrom.size ? [...byFrom.values()].sort((a, b) => b.from - a.from) : DEFAULT_STATES.slice(0, -1);
  return [...living, zero];
}

/** How full the ring is for someone who only knows the state: one look for all of it, full for the highest. */
export function ringFor(from, all) {
  if (!from) return 0;
  const above = all.filter((other) => other > from);
  return above.length ? (from + (Math.min(...above) - from) * 0.3) / 100 : 1;
}

/** The state these hit points are in: { key or label, ring, tone, full }. */
export function healthState({ value = 0, max = 0 } = {}, states = DEFAULT_STATES) {
  const living = states.slice(0, -1);
  // Whoever has a hit point left is never down, also below the lowest percentage.
  const state = value > 0 && max > 0 ? living.find(({ from }) => value * 100 >= from * max) ?? living.at(-1) : states.at(-1);
  const ring = ringFor(state.from, states.map(({ from }) => from));
  return { ...state, ring, tone: toneOf(ring), full: state.from === 100 };
}

/** `tr` has the usual words, under Band. */
export const stateLabel = (state, tr) => state.label ?? tr(`Band.${state.key}`);

/** What to store for these rows: nothing while they are the usual ones. */
export function statesToSave(rows, tr) {
  const states = healthStates(rows).map((state) => ({ from: state.from, label: stateLabel(state, tr) }));
  const usual = states.length === DEFAULT_STATES.length && DEFAULT_STATES.every((state, i) => state.from === states[i].from && stateLabel(state, tr) === states[i].label);
  return usual ? [] : states;
}

/** Where one more state fits best: the middle of the widest gap, or null when every percentage is taken. */
export function newFrom(taken) {
  const all = [...new Set([101, ...taken, 0])].sort((a, b) => b - a);
  let best = null;
  for (let i = 1; i < all.length; i++) {
    const room = all[i - 1] - all[i];
    if (room > (best?.room ?? 1)) best = { room, from: Math.round((all[i - 1] + all[i]) / 2) };
  }
  return best?.from ?? null;
}

export function hpRatio({ value = 0, max = 0 } = {}) {
  if (!max) return 0;
  return Math.max(0, Math.min(1, value / max));
}

/** "good", "warn" or "bad", for the colour of an HP bar or ring. */
export const healthTone = (hp) => toneOf(hpRatio(hp));

export function toneOf(ratio) {
  if (ratio > 0.66) return "good";
  if (ratio > 0.33) return "warn";
  return "bad";
}
