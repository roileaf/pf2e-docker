// Creatures without a turn of their own. An eidolon shares its summoner's turn; a companion, summoned creature or
// familiar acts in its master's.

const traitsOf = (actor) => [...(actor?.system?.traits?.value ?? [])];

/** "eidolon", "minion", or null for a creature that takes its own turns. */
function kindOf(actor) {
  const traits = traitsOf(actor);
  if (traits.includes("eidolon")) return "eidolon";
  return actor?.type === "familiar" || traits.includes("minion") ? "minion" : null;
}

/**
 * Whose turn a creature acts in: { kind, owner }, or null. Only a familiar names its master. For the others it is
 * the character in the encounter that the same player runs; null when that could be more than one.
 */
export function bondOf(actor, combat = globalThis.game?.combat) {
  const kind = kindOf(actor);
  if (!kind) return null;
  if (actor.type === "familiar") return actor.master ? { kind, owner: actor.master } : null;
  const users = [...(globalThis.game?.users ?? [])].filter((user) => !user.isGM && actor.testUserPermission?.(user, "OWNER"));
  const owners = [...new Set([...(combat?.turns ?? [])].map((c) => c.actor))]
    .filter((a) => a?.type === "character" && !kindOf(a) && users.some((user) => a.testUserPermission?.(user, "OWNER")));
  const assigned = owners.filter((a) => users.some((user) => user.character && (user.character === a || user.character.uuid === a.uuid)));
  const owner = assigned.length === 1 ? assigned[0] : owners.length === 1 ? owners[0] : null;
  return owner ? { kind, owner } : null;
}
