// Not your turn: while an encounter runs, a player moves a token only in the turn it acts in. No Foundry here.

/**
 * Whether a token may move now. `token` and `current` (the combatant acting now, null for none) are
 * { combatantId, actorId, masterId?, shares? }: `combatantId` is null for a token with no turn of its own, `masterId`
 * names the creature an eidolon, familiar or minion acts with, and `shares` marks an eidolon, whose turn is its
 * summoner's too. `inCombat`: the actor ids in the encounter.
 */
export function mayMove({ enabled, isGM, started, inCombat = [], token, current }) {
  if (!enabled || isGM || !started || !current || !token) return true;
  // Not in the encounter: neither with a turn of its own nor through a master who is.
  if (!token.combatantId && !(token.masterId && inCombat.includes(token.masterId))) return true;
  if (token.combatantId && token.combatantId === current.combatantId) return true;
  if (token.masterId && token.masterId === current.actorId) return true;
  return Boolean(current.shares && current.masterId && current.masterId === token.actorId);
}

/** The setting's modes, in the order the GM's toggle steps through them. */
export const MOVE_LOCK_MODES = Object.freeze(["off", "warn", "block"]);

/** The setting's value as a mode. Worlds from before the modes kept a switch: on is "block". */
export function moveLockMode(value) {
  if (value === true || value === "true") return "block";
  return MOVE_LOCK_MODES.includes(value) ? value : "off";
}

/** The mode after this one: off, warn, block, and round again. */
export const nextMoveLock = (mode) => MOVE_LOCK_MODES[(MOVE_LOCK_MODES.indexOf(moveLockMode(mode)) + 1) % MOVE_LOCK_MODES.length];

/** What happens to a move: "allow", "warn" (it goes through and the GM hears of it) or "block". Takes mayMove's facts and `mode`. */
export function moveVerdict({ mode, ...facts }) {
  const lock = moveLockMode(mode);
  if (lock === "off" || mayMove({ ...facts, enabled: true })) return "allow";
  return lock;
}
