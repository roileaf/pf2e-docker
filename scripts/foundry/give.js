// Giving something to another of the party, the system's way: dropped on a sheet with Shift, it asks how many, and the
// other player whether they take it. Coins are things like any other.
import { partyMembers } from "../ui/party.js";

const CARRIERS = new Set(["character", "npc"]);

/** Whom `actor` can give to: [{ actor, ready }]. `ready`: someone is here to take it. The party's own stash comes last. */
export function receivers(actor) {
  if (!CARRIERS.has(actor?.type) || !actor.isOwner) return [];
  const { user } = game;
  const others = partyMembers().filter((other) => CARRIERS.has(other.type) && other.uuid !== actor.uuid)
    .map((other) => ({ actor: other, ready: user.isGM || other.isOwner || game.users.some((u) => u.active && !u.isSelf && other.testUserPermission(u, "OWNER")) }));
  const stash = game.actors.party;
  return stash?.isLootableBy?.(user) ? [...others, { actor: stash, ready: true }] : others;
}

export const coinsOf = (actor) => (actor?.itemTypes?.treasure ?? []).filter((item) => item.isCurrency && item.quantity > 0);

export async function give(actor, item, other) {
  // The system's drop onto a sheet, without the dragging. Shift makes it a gift, not a trade.
  const drop = { shiftKey: true, target: document.createElement("div") };
  await actor.sheet.moveItemBetweenActors(drop, item, other);
}
