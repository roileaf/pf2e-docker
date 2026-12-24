// A character knocked out moves in the initiative order to directly before the creature whose turn it is, as the rules
// have it: everyone gets a turn before the first recovery check. Taking the damage back puts them where they were.
// PF2e Workbench can do this too; when it does, this stands back.
import { I18N, MODULE_ID } from "../constants.js";
import { reorderInitiative } from "../domain/initiative.js";
import { setting } from "../settings.js";
import { WORKBENCH } from "./end-turn.js";

const FLAG = "dropped";
// Travels with the update, to the GM who sees to the order.
const HP_WAS = "dockerHpWas";
let queue = Promise.resolve();

const priorityOf = (combatant, initiative) => combatant.overridePriority?.(initiative) ?? combatant.flags?.[game.system.id]?.overridePriority?.[initiative] ?? null;
const entry = (combatant) => ({ id: combatant.id, initiative: combatant.initiative, priority: priorityOf(combatant, combatant.initiative) });

function workbenchMoves() {
  if (!game.modules.get(WORKBENCH)?.active) return false;
  try {
    return String(game.settings.get(WORKBENCH, "enableAutomaticMove")).startsWith("reaching0HP");
  } catch {
    return false;
  }
}

/** The whole order with one combatant put directly before another, as reorderInitiative wants it. */
function placedBefore(combat, id, beforeId) {
  const order = combat.turns.filter((combatant) => combatant.id !== id);
  order.splice(order.findIndex((combatant) => combatant.id === beforeId), 0, combat.combatants.get(id));
  return reorderInitiative(order.map(entry), id, combat.turns.map((combatant) => combatant.id));
}

/**
 * One update for the order and the turn. With two, the one who moved could stand where the turn points for a moment,
 * and their turn would start.
 */
async function write(combat, updates, id, flag) {
  const changed = updates.map(({ id: _id, value, overridePriority }) => ({
    _id, initiative: value,
    flags: { [game.system.id]: { overridePriority: { [value]: overridePriority } }, ...(_id === id ? { [MODULE_ID]: { [FLAG]: flag } } : {}) },
  }));
  const place = new Map(updates.map((update) => [update.id, update]));
  // Where the acting creature will be: count those that go before it.
  const acting = combat.combatant;
  const sorted = [...combat.turns].sort((a, b) => {
    const [x, y] = [a, b].map((combatant) => place.get(combatant.id) ?? { value: combatant.initiative, overridePriority: priorityOf(combatant, combatant.initiative) });
    if (x.value !== y.value) return (y.value ?? -Infinity) - (x.value ?? -Infinity);
    const [first, second] = [[x, a], [y, b]].map(([at, combatant]) => at.overridePriority ?? combatant.actor?.initiative?.tiebreakPriority ?? 3);
    return first - second || a.id.localeCompare(b.id);
  });
  await combat.update({ combatants: changed, turn: sorted.indexOf(acting) }, { diff: false });
}

async function move(combat, combatant) {
  const acting = combat.combatant;
  // On their own turn they stay where they are.
  if (!acting || acting === combatant || !Number.isFinite(combatant.initiative) || !Number.isFinite(acting.initiative)) return;
  const updates = placedBefore(combat, combatant.id, acting.id);
  if (!updates) return;
  const next = combat.turns[combat.turns.indexOf(combatant) + 1]?.id ?? null;
  const to = updates.find(({ id }) => id === combatant.id).value;
  await write(combat, updates, combatant.id, { from: combatant.initiative, priority: priorityOf(combatant, combatant.initiative), to, next });
  ui.notifications.info(game.i18n.format(`${I18N}.Dropped.Moved`, { name: combatant.name, before: acting.name }));
}

async function putBack(combat, combatant) {
  const was = combatant.flags?.[MODULE_ID]?.[FLAG];
  // Moved again since: the new place stands.
  if (!was || was.to !== combatant.initiative) return;
  let updates = [{ id: combatant.id, value: was.from, overridePriority: was.priority }];
  // Between equals only the order told them apart, and that was renumbered.
  if (was.from === was.to) updates = combat.combatants.has(was.next) ? placedBefore(combat, combatant.id, was.next) : null;
  if (updates) await write(combat, updates, combatant.id, null);
}

/** What an update to a character's hit points means for the order: "drop", "undo" or null. */
export function hpNews(was, now, undone) {
  if (!Number.isFinite(was) || !Number.isFinite(now)) return null;
  if (was > 0 && now <= 0) return "drop";
  return undone && was <= 0 && now > 0 ? "undo" : null;
}

export function noteHp(actor, change, options) {
  const now = foundry.utils.getProperty(change, "system.attributes.hp.value");
  if (actor.type === "character" && now !== undefined) options[HP_WAS] = actor.system.attributes.hp?.value;
}

export function seeToOrder(actor, change, options) {
  if (actor.type !== "character" || !game.users.activeGM?.isSelf || !setting("dropMoves") || workbenchMoves()) return undefined;
  const news = hpNews(options[HP_WAS], foundry.utils.getProperty(change, "system.attributes.hp.value"), options.damageUndo);
  if (!news) return undefined;
  // One after another: an area can drop several at once.
  queue = queue.then(async () => {
    for (const combat of game.combats.contents.filter(({ started }) => started)) {
      const combatant = combat.combatants.find((one) => one.actor?.uuid === actor.uuid);
      if (combatant) await (news === "drop" ? move : putBack)(combat, combatant);
    }
  }).catch((error) => console.warn(`${MODULE_ID} | moving a dropped character failed`, error));
  return queue;
}

export function registerDropped() {
  Hooks.on("preUpdateActor", noteHp);
  Hooks.on("updateActor", (actor, change, options) => void seeToOrder(actor, change, options));
}
