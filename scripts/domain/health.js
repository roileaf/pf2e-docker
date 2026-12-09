// Health bands for what a player may see about a creature they don't own.
export const DEFAULT_BANDS = Object.freeze([
  { min: 1, key: "unharmed" },
  { min: 0.75, key: "scratched" },
  { min: 0.5, key: "hurt" },
  { min: 0.25, key: "bloodied" },
  { min: 0.0001, key: "nearDeath" },
  { min: 0, key: "down" },
]);

export function hpRatio({ value = 0, max = 0 } = {}) {
  if (!max) return 0;
  return Math.max(0, Math.min(1, value / max));
}

export function healthBand(hp, bands = DEFAULT_BANDS) {
  const ratio = hpRatio(hp);
  return bands.find((band) => ratio >= band.min)?.key ?? "down";
}

/** "good", "warn" or "bad", for the colour of an HP bar or ring. */
export function healthTone(hp) {
  const ratio = hpRatio(hp);
  if (ratio > 0.66) return "good";
  if (ratio > 0.33) return "warn";
  return "bad";
}
