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
