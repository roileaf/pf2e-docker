// Health states: the word a player reads about a creature whose hit points they may not know.
// `from`: the percentage each starts at. The last is for 0 hit points. The GM can set their own (ui/health-states.js).
// Full, nearly dead and down stand out from their neighbours; the rest take the ring's colour.
export const DEFAULT_COLOURS = Object.freeze({ 100: "#1f7a3a", 1: "#8f1d1d", 0: "#141414" });

export const DEFAULT_STATES = Object.freeze([
  { from: 100, key: "unharmed", color: DEFAULT_COLOURS[100] },
  { from: 75, key: "scratched" },
  { from: 50, key: "hurt" },
  { from: 25, key: "bloodied" },
  { from: 1, key: "nearDeath", color: DEFAULT_COLOURS[1] },
  { from: 0, key: "down", color: DEFAULT_COLOURS[0] },
]);

/** A colour as "#rrggbb", or null: it goes into a style, so nothing else gets through. */
export const hexColour = (value) => (/^#[0-9a-f]{6}$/i.test(String(value ?? "").trim()) ? String(value).trim().toLowerCase() : null);

/** The colour a state wears: the GM's, else the usual one for its percentage, else none (the ring's). */
const colourFor = (from, saved) => hexColour(saved) ?? DEFAULT_COLOURS[from] ?? null;
const withColour = (state, saved) => {
  const color = colourFor(state.from, saved);
  return color ? { ...state, color } : state;
};

/** A dark colour lightened until it reads as a word on the dark panel; a light one as it is. */
export function textShade(hex) {
  const parts = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (rgb) => rgb.reduce((sum, c, i) => sum + (c / 255) * [0.2126, 0.7152, 0.0722][i], 0);
  let rgb = parts;
  for (let mix = 0; lum(rgb) < 0.45 && mix <= 1; mix += 0.05) rgb = parts.map((c) => Math.round(c + (255 - c) * mix));
  return `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export const MAX_LABEL = 30;

/** The states in order, the highest first, from what the GM saved: { from, label } for each. Anything unusable is left out. */
export function healthStates(saved) {
  const byFrom = new Map();
  for (const state of Array.isArray(saved) ? saved : []) {
    const from = Math.min(100, Math.trunc(Number(state?.from)));
    const label = String(state?.label ?? "").trim().slice(0, MAX_LABEL);
    if (label && from >= 0 && !byFrom.has(from)) byFrom.set(from, withColour({ from, label }, state.color));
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

/** The style attribute for a state's word in its own colour, lightened to read; "" for one without. */
export const stateStyle = (state) => (state?.color ? ` style="color: ${textShade(state.color)}"` : "");

/** `tr` has the usual words, under Band. */
export const stateLabel = (state, tr) => state.label ?? tr(`Band.${state.key}`);

/** What to store for these rows: nothing while they are the usual ones; a colour only where it isn't the usual. */
export function statesToSave(rows, tr) {
  const states = healthStates(rows).map((state) => {
    const kept = { from: state.from, label: stateLabel(state, tr) };
    return state.color && state.color !== DEFAULT_COLOURS[state.from] ? { ...kept, color: state.color } : kept;
  });
  const usual = states.length === DEFAULT_STATES.length && DEFAULT_STATES.every((state, i) => state.from === states[i].from && stateLabel(state, tr) === states[i].label && !states[i].color);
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
