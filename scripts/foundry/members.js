/** Who is in the party: its members, or without one every player's character. */
export function partyMembers() {
  const party = game.actors?.party?.members;
  if (party?.length) return party.filter((actor) => actor?.type === "character" || actor?.hasPlayerOwner);
  return (game.actors?.contents ?? []).filter((actor) => actor.type === "character" && actor.hasPlayerOwner);
}
