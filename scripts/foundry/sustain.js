// Sustained spells, with the system. It doesn't keep track of them: the list is noted on the caster as a spell is cast in
// a fight, by whoever casts it, and gone over as the caster's turn ends.
import { MODULE_ID } from "../constants.js";
import { mostTurns, toSustain, turnOver, withCast, withSustained, without } from "../domain/sustain.js";
import { isCast, rollersOf } from "./incoming.js";
import { runUntracked } from "./untracked.js";
import { useBasicAction } from "./use.js";

const FLAG = "sustained";

const listOf = (actor) => actor?.getFlag?.(MODULE_ID, FLAG) ?? [];
const keep = (actor, entries) => actor.setFlag(MODULE_ID, FLAG, entries);
const fightOf = (actor) => (game.combat?.started && game.combat.combatants.some((c) => c.actor === actor) ? game.combat : null);
/** The one user who writes for a creature, so it is done once. */
const writes = (actor) => (rollersOf(actor)[0] ?? game.users.activeGM) === game.user;

/** Notes a sustained spell as this user casts it. */
export async function noteSustained(message) {
  const { item, actor } = message;
  if (item?.type !== "spell" || !item.system.duration?.sustained || !isCast(message) || !actor?.isOwner) return;
  const combat = fightOf(actor);
  if (!combat) return;
  const id = message.flags[game.system.id].origin.uuid;
  await keep(actor, withCast(listOf(actor), { id, name: item.name, img: item.img, left: mostTurns(item.system.duration.value) }, { combat: combat.id, own: combat.combatant?.actor === actor }));
}

/** Whoever acts now, when `mine` and with spells to sustain: { id, actor, token, lines }, or null. */
export function sustainCard(mine) {
  const { combat } = game;
  const { actor, token } = combat?.started ? combat.combatant ?? {} : {};
  if (!actor || !token || !mine(actor)) return null;
  const lines = toSustain(listOf(actor), combat.id);
  return lines.length ? { id: `${combat.id}-${combat.round}-${combat.combatant.id}`, actor: actor.uuid, token, lines } : null;
}

/** Sustains one, for an action. `untracked`: without counting it. */
export async function sustain(card, line, { event = null, untracked = false } = {}) {
  const { actor } = card.token;
  const use = () => useBasicAction(actor, "sustain", event);
  if ((await (untracked ? runUntracked(actor, use) : use())) === null) return;
  await keep(actor, withSustained(listOf(actor), line.id));
}

export const letGo = (card, line) => keep(card.token.actor, without(listOf(card.token.actor), line.id));

/** Goes over a creature's spells as its turn ends. Returns the names of those that ended for want of Sustaining. */
export async function sustainTurnOver(combatant, changes) {
  const { actor } = combatant;
  if (!Number.isFinite(foundry.utils.getProperty(changes, `flags.${game.system.id}.roundOfLastTurnEnd`))) return [];
  if (!listOf(actor).length || !writes(actor)) return [];
  const { kept, lost } = turnOver(listOf(actor), combatant.combat?.id);
  await keep(actor, kept);
  return lost.map(({ name }) => name);
}
