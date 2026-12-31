// What a creature carries: where each thing is, and moving, investing and counting it through the PF2e system.
import { gearKind } from "../domain/gear-filter.js";
import { consumableGlyph } from "../domain/glyphs.js";
import { hasExpired } from "./alchemy.js";
import { isActing } from "./economy-store.js";
import { withRoom } from "./hands.js";
import { itemHp, mayRepair, needsRepair } from "./repair.js";
import { pay } from "./use.js";

const COINS = ["pp", "gp", "sp", "cp", "credits", "upb"];
const COUNTED = ["consumable", "ammo", "treasure"];
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const equipped = (item) => item.system?.equipped ?? {};
const usage = (item) => item.system?.usage ?? {};
const isContainer = (item) => item.type === "backpack";
const isCredstick = (item) => item.type === "treasure" && item.system?.category === "credstick";

/** Worn, not just carried along: in its slot when it has one. */
function isWorn(item) {
  if (equipped(item).carryType === "implanted") return true;
  return equipped(item).carryType === "worn" && usage(item).type === "worn" && (!usage(item).where || Boolean(equipped(item).inSlot));
}

function placeOf(item) {
  const { carryType } = equipped(item);
  if (carryType === "dropped") return "dropped";
  if (carryType === "held") return "held";
  if (isWorn(item)) return "worn";
  return item.type === "consumable" ? "consumables" : "carried";
}

function damaged(item) {
  const hp = itemHp(item);
  return hp && hp.value < hp.max ? { value: hp.value, max: hp.max } : null;
}

export function itemView(item, actor) {
  const quantity = num(item.quantity ?? item.system?.quantity, 1);
  const investable = actor.type === "character" && item.traits?.has?.("invested") && !item.isStowed && item.isIdentified !== false;
  const filled = isContainer(item) && item.contents?.size > 0;
  return {
    id: item.id,
    name: item.name,
    img: item.img,
    kind: gearKind(item.type, item.system?.category),
    unknown: item.isIdentified === false,
    // Whether there is time to identify it.
    identify: item.isIdentified === false && mayRepair(actor),
    usable: item.type === "consumable",
    glyph: item.type === "consumable" ? consumableGlyph(item) : "",
    quantity,
    // A number to change where it makes sense: one sword needs none.
    countable: !filled && !isCredstick(item) && (COUNTED.includes(item.type) || quantity !== 1),
    uses: item.uses?.max > 1 ? { value: num(item.uses.value), max: num(item.uses.max) } : null,
    bulk: item.bulk && !item.bulk.isNegligible ? String(item.bulk) : "",
    carry: equipped(item).carryType ?? "worn",
    hands: num(item.handsHeld),
    invested: investable ? Boolean(item.isInvested) : null,
    broken: Boolean(item.isBroken || item.isDestroyed),
    // Its Hit Points once it is damaged, and whether there is time to repair it.
    hp: damaged(item),
    mend: needsRepair(item) && mayRepair(actor),
    // Made with Quick Alchemy and no longer potent.
    expired: hasExpired(item),
  };
}

const GROUPS = ["held", "worn", "consumables", "carried"];

/** Everything the Inventory tab shows. Bulk and investiture are a character's. */
export function gearData(actor) {
  const { inventory } = actor;
  const items = [...(inventory?.contents ?? [])].filter((item) => !item.isCurrency).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const view = (list) => list.map((item) => itemView(item, actor));
  const loose = items.filter((item) => !item.isInContainer);
  const at = (kind) => ({ kind, items: view(loose.filter((item) => placeOf(item) === kind)) });
  const containers = items.filter(isContainer).map((box) => ({
    kind: "container",
    id: box.id,
    name: box.name,
    capacity: box.capacity ? `${box.capacity.value} / ${box.capacity.max}` : "",
    items: view(items.filter((item) => item.isInContainer && item.container?.id === box.id)),
  }));
  const coins = inventory?.coins ?? {};
  const bulk = actor.type === "character" ? inventory?.bulk : null;
  const invested = actor.type === "character" ? inventory?.invested : null;
  return {
    coins: COINS.map((unit) => ({ unit, value: num(coins[unit]) })).filter((coin) => coin.value > 0),
    bulk: bulk ? { value: String(bulk.value), limit: num(bulk.encumberedAfter), max: num(bulk.max), encumbered: Boolean(bulk.isEncumbered), over: Boolean(bulk.isOverMax) } : null,
    invested: invested ? { value: num(invested.value), max: num(invested.max), over: num(invested.value) > num(invested.max) } : null,
    groups: [...GROUPS.map(at), ...containers, at("dropped")].filter((group) => group.items.length),
  };
}

/** Whether `box` is `item` or is somewhere inside it. */
function isWithin(box, item) {
  for (let at = box; at; at = at.container) if (at.id === item.id) return true;
  return false;
}

/**
 * What moving an item takes, as the system charges for a weapon: an Interact, two to get something out of a worn
 * backpack, nothing to let go. Null for armor, which takes minutes.
 */
export function carryCost(item, to) {
  if (item.type === "armor" && usage(item).type === "worn" && ["wear", "carry"].includes(to)) return null;
  if (to === "attached") return null;
  if (item.isHeld && (to === "dropped" || (to === "held:1" && item.handsHeld === 2))) return { type: "free" };
  const box = item.container;
  const closed = box && !box.isHeld && (usage(box).type === "held" || usage(box).where === "backpack");
  return { type: "action", value: closed ? 2 : 1 };
}

/** The ways this creature can carry an item: { value, current, cost, name } with the container's name for stowing. */
export function carryOptions(actor, item) {
  const { carryType } = equipped(item);
  const use = usage(item);
  const loose = !item.isInContainer;
  const wearable = use.type === "worn";
  const option = (value, current, extra = {}) => ({ value, current: Boolean(current), cost: carryCost(item, value), ...extra });
  const boxes = [...(actor.inventory?.contents ?? [])].filter((box) => isContainer(box) && !isWithin(box, item));
  return [
    ...(item.isAttachable ? [option("attached", false)] : []),
    option("held:1", item.isHeld && item.handsHeld === 1),
    option("held:2", item.isHeld && item.handsHeld === 2),
    ...(use.type === "implanted" ? [option("implanted", carryType === "implanted")] : []),
    ...(wearable ? [option("wear", loose && isWorn(item))] : []),
    // Worn things without a slot are either worn or put somewhere else.
    ...(!wearable || use.where ? [option("carry", loose && carryType === "worn" && !isWorn(item))] : []),
    ...boxes.map((box) => option(`stow:${box.id}`, item.isInContainer && item.container?.id === box.id, { name: box.name })),
    option("dropped", carryType === "dropped"),
  ];
}

/** Move an item to one of its carryOptions. On your own turn in a fight it takes its actions. */
export async function setCarry(actor, itemId, to, anchor = null) {
  const item = actor?.items.get(itemId);
  const option = item && carryOptions(actor, item).find((entry) => entry.value === to);
  if (!option || option.current) return;
  const [kind, detail] = to.split(/:(.*)/s);
  const box = kind === "stow" ? actor.items.get(detail) : null;
  const carry = {
    held: { carryType: "held", handsHeld: Number(detail), inSlot: false },
    wear: { carryType: "worn", handsHeld: 0, inSlot: true },
    carry: { carryType: "worn", handsHeld: 0, inSlot: false },
  }[kind] ?? { carryType: kind, handsHeld: 0, inSlot: false };
  // Sorting your pack while others act isn't a reaction.
  const move = (cost, free = async () => {}) => pay(actor, isActing(actor) ? cost : null, { label: item.name, kind: "interact" }, async () => {
    await free();
    return box ? actor.stowOrUnstow(item, box) : actor.changeCarryType(item, carry);
  });
  await (kind === "held" ? withRoom(actor, { item, hands: carry.handsHeld, cost: option.cost, anchor }, move) : move(option.cost));
}

/** Invest an item, or stop: the system's own toggle, which also puts it on. */
export async function toggleInvested(actor, itemId) {
  if (actor?.type === "character" && actor.items.has(itemId)) await actor.toggleInvested(itemId);
}

/** Set how many there are. Anything but a number leaves it as it is. */
export async function setQuantity(actor, itemId, value) {
  const item = actor?.items.get(itemId);
  const text = String(value ?? "").trim();
  if (!item || !text || !Number.isFinite(Number(text))) return;
  const next = Math.max(0, Math.trunc(Number(text)));
  if (next !== num(item.quantity)) await item.update({ "system.quantity": next });
}
