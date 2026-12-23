// Where an affliction stands, from what PF2e Afflictioner keeps of it. Pure.
const UNITS = [["day", 86400], ["hour", 3600], ["minute", 60], ["round", 6]];

/** Seconds in the largest unit they fill: { n, unit }, rounded up. */
export function spanOf(seconds) {
  const [unit, size] = UNITS.find(([, length]) => seconds >= length) ?? UNITS.at(-1);
  return { n: Math.max(1, Math.ceil(seconds / size)), unit };
}

/** Whether its victim can't tell yet, by Afflictioner's own rule: it has an onset, or a first stage that does nothing. */
export function unnoticed({ onset, stages = [] }) {
  const first = stages[0];
  return Boolean(onset) || Boolean(first && !first.conditions?.length && !first.weakness?.length && !first.damage?.length);
}

/** A stage's text as it reads: a link by its label, a roll by its formula. */
export const plainText = (text) => String(text ?? "").replace(/<[^>]*>/g, "").replace(/@(\w+)\[((?:[^[\]]|\[[^\]]*\])*)\](?:\{([^}]*)\})?/g, (_all, kind, inner, label) => label ?? (kind === "UUID" ? "" : inner.replace(/[[\]]/g, " ").trim())).trim();

/**
 * { stage, stages, onset, first, next, does }. `first`: its first save isn't made yet. `next`: "due", { n, unit } until the
 * next save (or the end of the onset), or null when it isn't known. `round`: the fight's, null out of one.
 */
export function afflictionState(affliction, { round = null, time = 0 } = {}) {
  const { currentStage, needsInitialSave, inOnset, onsetRemaining, nextSaveRound, nextSaveTimestamp, stages = [] } = affliction;
  const first = Boolean(needsInitialSave) || currentStage === -1;
  const onset = !first && Boolean(inOnset);
  const now = !first && !onset ? stages[currentStage - 1] : null;
  let next = null;
  if (first) next = "due";
  else if (onset) next = onsetRemaining > 0 ? spanOf(onsetRemaining) : null;
  else if (round !== null && Number.isFinite(nextSaveRound)) next = nextSaveRound > round ? spanOf((nextSaveRound - round) * 6) : "due";
  else if (Number.isFinite(nextSaveTimestamp) && nextSaveTimestamp > 0) next = nextSaveTimestamp > time ? spanOf(nextSaveTimestamp - time) : "due";
  return { stage: now ? currentStage : null, stages: stages.length, onset, first, next, does: plainText(now?.effects) };
}
