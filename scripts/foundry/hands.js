// A character's hands. PF2e's own Draw, Pick Up and Change Grip don't look at what is held already, so a sword, a shield
// and a bow can end up in hand together. Before that happens the player is asked what gives way: see ui/full-hands.js.
// Monsters swap by themselves, as many have more than two hands: see npc-weapons.js.
import { setting } from "../settings.js";

const traitsOf = (item) => item.system?.traits?.value ?? [];
const handsOn = (item) => Number(item.handsHeld) || 0;

/** Whether a held thing leaves its hand free for another: a gauntlet, a buckler, a boss on a shield that is held anyway. */
const leavesFree = (item) => Boolean(item.isBuckler) || traitsOf(item).some((trait) => trait === "free-hand" || trait.startsWith("attached-to-"));

const filling = (actor, but) => [...(actor.items?.values?.() ?? [])].filter((item) => item !== but && item.isHeld && handsOn(item) > 0 && !leavesFree(item));

/** How many hands have to come free before `item` can be held in `hands`; 0 when it fits, and for all but characters. */
export function handsShort(actor, item, hands) {
  if (actor?.type !== "character" || !item || leavesFree(item) || hands <= (item.isHeld ? handsOn(item) : 0)) return 0;
  const most = Number(actor.system?.hands?.max?.value) || 2;
  return Math.max(0, filling(actor, item).reduce((sum, held) => sum + handsOn(held), 0) + hands - most);
}

/**
 * What can give way: [{ item, how, frees }]. `how`: "loosen" keeps one hand on it, "away" and "drop" let it go.
 * `gone`: what was chosen already, as Map of item to how. Loosening is only offered when that one hand is enough.
 */
export function waysToFree(actor, item, short, gone = new Map()) {
  return filling(actor, item).filter((held) => !gone.has(held)).flatMap((held) => [
    ...(short === 1 && handsOn(held) === 2 ? [{ item: held, how: "loosen", frees: 1 }] : []),
    // The bag it comes out of stays until it is out.
    ...(item.container === held ? [] : ["away", "drop"].map((how) => ({ item: held, how, frees: handsOn(held) }))),
  ]);
}

const putAway = (gone) => [...gone.values()].filter((how) => how === "away").length;

/** What taking `item` in hand is: "grip" for a second hand on it, "pickUp" from the ground, "takeOut" of a bag, else "draw". */
export function takingOf(item) {
  if (item.isHeld) return "grip";
  if (item.container) return "takeOut";
  return item.system?.equipped?.carryType === "dropped" ? "pickUp" : "draw";
}
const isDrawn = (item) => takingOf(item) === "draw";

/** Whether the next thing put away for `item` is a swap: one for one, and only when drawing. */
export const isSwap = (item, gone) => isDrawn(item) && !putAway(gone);

/**
 * The cost with what is put away on the way: an Interact each, letting go is free. Drawing one thing in place of another
 * is a single Interact, a swap, so then the first costs nothing.
 */
export function costWith(cost, gone, item) {
  const away = putAway(gone);
  return cost?.type === "action" ? { ...cost, value: cost.value + (isDrawn(item) ? Math.max(0, away - 1) : away) } : cost;
}

const CARRIED = {
  loosen: { carryType: "held", handsHeld: 1, inSlot: false },
  away: { carryType: "worn", handsHeld: 0, inSlot: false },
  drop: { carryType: "dropped", handsHeld: 0, inSlot: false },
};

/** Lets go of what was chosen, unless it left the hand by itself meanwhile. */
export async function freeHands(actor, gone) {
  for (const [item, how] of gone) if (item.isHeld) await actor.changeCarryType(item, CARRIED[how]);
}

// Asks what gives way, then goes on with the answer: ui/full-hands.js, once the dock is there.
let ask = (_actor, _wanted, use) => use(new Map());
export const askForRoomWith = (how) => { ask = how; };

/**
 * Runs `use(cost, free)` once `item` fits in `hands`: at once when it does, else after asking. `free` lets go of what was
 * chosen, for `use` to call when it is paid for. Null when the question was closed: nothing happened.
 */
export function withRoom(actor, { item, hands, cost, anchor = null }, use) {
  const short = handsShort(actor, item, hands);
  if (!short || !setting("fullHands")) return use(cost, async () => {});
  return ask(actor, { item, hands, cost, short, anchor }, (gone) => use(costWith(cost, gone, item), () => freeHands(actor, gone)));
}
