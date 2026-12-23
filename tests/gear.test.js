// The Inventory tab: where each thing is carried, and moving, investing and counting it.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { carryCost, carryOptions, gearData, setCarry, setQuantity, toggleInvested } = await import("../scripts/foundry/gear.js");
const { readRecord } = await import("../scripts/foundry/economy-store.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");

const bulk = (label, isNegligible = false) => ({ isNegligible, toString: () => label });

/** A physical item the way PF2e presents one. */
function item(id, type, { carry = "worn", hands = 0, inSlot = false, usage = { type: "held", hands: 1 }, container = null, quantity = 1, invested = null, uses, weight = bulk("1"), category, ...rest } = {}) {
  return {
    id, name: id, img: `${id}.webp`, type, quantity, container, bulk: weight, uses, sort: 0,
    isHeld: carry === "held", handsHeld: hands, carryType: carry, isInvested: invested, isInContainer: Boolean(container),
    isStowed: Boolean(container?.system.stowing),
    traits: new Set(invested === null ? [] : ["invested"]),
    system: { quantity, usage, category, equipped: { carryType: carry, handsHeld: hands, inSlot }, traits: { value: [] } },
    ...rest,
  };
}

function hero(list, { type = "character", ...inventory } = {}) {
  const items = new Map(list.map((i) => [i.id, i]));
  const calls = [];
  return {
    id: "hero", uuid: "Actor.hero", type, isOwner: true, items, calls, conditions: { active: [] }, system: {},
    inventory: { contents: list, coins: { pp: 0, gp: 12, sp: 4, cp: 0 }, bulk: { value: bulk("6"), encumberedAfter: 9, max: 14, isEncumbered: false, isOverMax: false }, invested: type === "character" ? { value: 2, max: 10 } : null, ...inventory },
    changeCarryType: async (i, to) => { calls.push(["carry", i.id, to]); },
    stowOrUnstow: async (i, c) => { calls.push(["stow", i.id, c.id]); },
    toggleInvested: async (id) => { calls.push(["invest", id]); return true; },
  };
}

const backpack = (extra = {}) => item("backpack", "backpack", {
  usage: { type: "worn", where: "backpack" }, inSlot: true, contents: { size: 1 }, capacity: { value: bulk("2"), max: bulk("4") }, ...extra,
  system: { stowing: true, quantity: 1, usage: { type: "worn", where: "backpack" }, equipped: { carryType: "worn", handsHeld: 0, inSlot: true } },
});

/** A running encounter on this creature's turn. */
function fight(actor) {
  const flags = {};
  const combatant = { id: "c", actorId: "hero", actor, isOwner: true, getFlag: (_s, key) => flags[key], setFlag: async (_s, key, value) => { flags[key] = value; } };
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: () => {} } };
  globalThis.game = { combat: { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant }, i18n: { format: (key) => key, localize: (key) => key }, pf2e: {} };
  return () => readRecord(actor).spent;
}

test("gear is grouped by where it is: hands, body, at hand, each container, dropped", () => {
  const pack = backpack();
  const gear = gearData(hero([
    item("sword", "weapon", { carry: "held", hands: 1 }),
    item("armor", "armor", { usage: { type: "worn", where: "armor" }, inSlot: true }),
    item("spare-armor", "armor", { usage: { type: "worn", where: "armor" } }),
    item("ring", "equipment", { usage: { type: "worn" } }),
    item("potion", "consumable", { quantity: 3 }),
    item("torch", "equipment"),
    pack,
    item("rope", "equipment", { carry: "stowed", container: pack }),
    item("elixir", "consumable", { carry: "stowed", container: pack }),
    item("spear", "weapon", { carry: "dropped" }),
    item("gold", "treasure", { isCurrency: true }),
  ]));
  assert.deepEqual(gear.groups.map((g) => [g.kind, g.items.map((i) => i.id)]), [
    ["held", ["sword"]],
    ["worn", ["armor", "ring", "backpack"]],
    ["consumables", ["potion"]],
    ["carried", ["spare-armor", "torch"]],
    ["container", ["rope", "elixir"]],
    ["dropped", ["spear"]],
  ]);
  const inside = gear.groups.find((g) => g.kind === "container");
  assert.deepEqual([inside.name, inside.capacity], ["backpack", "2 / 4"]);
});

test("coins leave out what there is none of; bulk and investiture come from the system", () => {
  const gear = gearData(hero([], { bulk: { value: bulk("10"), encumberedAfter: 9, max: 14, isEncumbered: true, isOverMax: false } }));
  assert.deepEqual(gear.coins, [{ unit: "gp", value: 12 }, { unit: "sp", value: 4 }]);
  assert.deepEqual(gear.bulk, { value: "10", limit: 9, max: 14, encumbered: true, over: false });
  assert.deepEqual(gear.invested, { value: 2, max: 10, over: false });
});

test("monsters have gear and coins, but no bulk limit and nothing to invest", () => {
  const gear = gearData(hero([item("cloak", "equipment", { usage: { type: "worn" }, invested: false })], { type: "npc" }));
  assert.equal(gear.bulk, null);
  assert.equal(gear.invested, null);
  assert.equal(gear.groups[0].items[0].invested, null);
});

test("only things that can be invested where they are say so", () => {
  const pack = backpack();
  const gear = gearData(hero([
    item("ring", "equipment", { usage: { type: "worn" }, invested: true }),
    item("cloak", "equipment", { usage: { type: "worn" }, invested: false }),
    item("torch", "equipment"), pack,
    item("belt", "equipment", { usage: { type: "worn" }, invested: false, carry: "stowed", container: pack }),
  ]));
  const of = Object.fromEntries(gear.groups.flatMap((g) => g.items).map((i) => [i.id, i.invested]));
  assert.deepEqual(of, { ring: true, cloak: false, torch: null, backpack: null, belt: null });
});

test("a number to change only where counting makes sense", () => {
  const gear = gearData(hero([
    item("potion", "consumable"), item("arrows", "ammo", { quantity: 10 }), item("daggers", "weapon", { quantity: 2 }),
    item("sword", "weapon"), backpack(), item("wand", "consumable", { uses: { value: 3, max: 5 } }),
  ]));
  const of = Object.fromEntries(gear.groups.flatMap((g) => g.items).map((i) => [i.id, [i.countable, i.uses]]));
  assert.deepEqual(of, { potion: [true, null], arrows: [true, null], daggers: [true, null], sword: [false, null], backpack: [false, null], wand: [true, { value: 3, max: 5 }] });
});

test("the carry menu offers what fits the item, and marks how it is carried now", () => {
  const pack = backpack();
  const pouch = item("pouch", "backpack", { usage: { type: "worn" }, contents: { size: 0 } });
  const sword = item("sword", "weapon", { carry: "held", hands: 1 });
  const armor = item("armor", "armor", { usage: { type: "worn", where: "armor" }, inSlot: true });
  const ring = item("ring", "equipment", { usage: { type: "worn" } });
  const actor = hero([pack, pouch, sword, armor, ring]);
  const values = (i) => carryOptions(actor, i).map((o) => o.value);
  assert.deepEqual(values(sword), ["held:1", "held:2", "carry", "stow:backpack", "stow:pouch", "dropped"]);
  assert.deepEqual(values(armor), ["held:1", "held:2", "wear", "carry", "stow:backpack", "stow:pouch", "dropped"]);
  assert.deepEqual(values(ring), ["held:1", "held:2", "wear", "stow:backpack", "stow:pouch", "dropped"]);
  const now = (i) => carryOptions(actor, i).filter((o) => o.current).map((o) => o.value);
  assert.deepEqual([now(sword), now(armor), now(ring)], [["held:1"], ["wear"], ["wear"]]);
});

test("a container can't go into itself or into something it holds", () => {
  const pack = backpack();
  const pouch = item("pouch", "backpack", { usage: { type: "worn" }, carry: "stowed", container: pack, contents: { size: 0 } });
  const actor = hero([pack, pouch]);
  assert.equal(carryOptions(actor, pack).some((o) => o.value.startsWith("stow:")), false);
  assert.deepEqual(carryOptions(actor, pouch).filter((o) => o.current).map((o) => o.value), ["stow:backpack"]);
});

test("moving gear costs what the system charges for a weapon", () => {
  const n = (i, to) => { const cost = carryCost(i, to); return cost && (cost.type === "free" ? 0 : cost.value); };
  const held = item("sword", "weapon", { carry: "held", hands: 2 });
  assert.deepEqual([n(held, "held:1"), n(held, "dropped"), n(held, "carry")], [0, 0, 1]);
  const worn = item("sword", "weapon");
  assert.deepEqual([n(worn, "held:1"), n(worn, "stow:x")], [1, 1]);
  assert.equal(n(item("sword", "weapon", { carry: "dropped" }), "held:1"), 1);
  // A worn backpack comes off first; one in hand, or a pouch, is open already.
  assert.equal(n(item("rope", "equipment", { carry: "stowed", container: backpack() }), "held:1"), 2);
  assert.equal(n(item("rope", "equipment", { carry: "stowed", container: { isHeld: true, system: { usage: { type: "held" } } } }), "held:1"), 1);
  assert.equal(n(item("vial", "consumable", { container: { isHeld: false, system: { usage: { type: "worn" } } } }), "held:1"), 1);
  // Armor takes minutes, not actions.
  assert.equal(n(item("armor", "armor", { usage: { type: "worn", where: "armor" }, inSlot: true }), "carry"), null);
});

test("picking a place moves the item and takes its actions from the turn", async () => {
  const pack = backpack();
  const actor = hero([pack, item("potion", "consumable"), item("cloak", "equipment", { usage: { type: "worn", where: "cloak" } }), item("rope", "equipment", { carry: "stowed", container: pack })]);
  const spent = fight(actor);
  await setCarry(actor, "potion", "held:1");
  assert.deepEqual(actor.calls.at(-1), ["carry", "potion", { carryType: "held", handsHeld: 1, inSlot: false }]);
  assert.equal(spent(), 1);
  await setCarry(actor, "cloak", "wear");
  assert.deepEqual(actor.calls.at(-1), ["carry", "cloak", { carryType: "worn", handsHeld: 0, inSlot: true }]);
  await setCarry(actor, "potion", "stow:backpack");
  assert.deepEqual(actor.calls.at(-1), ["stow", "potion", "backpack"]);
  assert.equal(spent(), 3);
  // A container that has gone since the menu opened.
  await setCarry(actor, "potion", "stow:gone");
  assert.equal(actor.calls.length, 3);
  assert.equal(spent(), 3);
});

test("rearranging gear while others act takes neither actions nor the reaction", async () => {
  const actor = hero([item("potion", "consumable")]);
  const spent = fight(actor);
  game.combat.turns = [{ id: "foe", actorId: "foe", actor: { uuid: "Actor.foe" } }, game.combat.combatant];
  game.combat.combatant = game.combat.turns[0];
  await setCarry(actor, "potion", "held:1");
  assert.equal(actor.calls.length, 1);
  assert.deepEqual([spent(), readRecord(actor).reactionUsed], [0, false]);
});

test("a quantity is a whole number from 0; clearing the box changes nothing", async () => {
  const updates = [];
  const potion = item("potion", "consumable", { quantity: 3, update: async (change) => { updates.push(change["system.quantity"]); } });
  const actor = hero([potion]);
  for (const value of ["", "abc", "3"]) await setQuantity(actor, "potion", value);
  assert.deepEqual(updates, []);
  for (const value of ["5", "2.7", "-4"]) await setQuantity(actor, "potion", value);
  assert.deepEqual(updates, [5, 2, 0]);
});

test("investing goes through the system, for characters only", async () => {
  const actor = hero([item("ring", "equipment", { usage: { type: "worn" }, invested: false })]);
  await toggleInvested(actor, "ring");
  assert.deepEqual(actor.calls, [["invest", "ring"]]);
  await toggleInvested({ ...actor, type: "npc" }, "ring");
  assert.equal(actor.calls.length, 1);
});

const pane = (gear) => dockHtml({ name: "Kael", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear }, { tab: "inventory" });
const row = (html, id) => html.split('<div class="docker-item').find((part) => part.includes(`data-id="${id}"`)) ?? "";

test("the tab: consumables are used, everything else opens the carry menu", () => {
  const html = pane(gearData(hero([item("potion", "consumable", { quantity: 3 }), item("ring", "equipment", { usage: { type: "worn" }, invested: false }), item("sword", "weapon", { carry: "held", hands: 2 })])));
  assert.match(row(html, "potion"), /class="docker-card[^>]*data-action="consumable"/);
  assert.match(row(html, "potion"), /<input[^>]*docker-qty-input[^>]*value="3"/);
  assert.match(row(html, "sword"), /class="docker-card[^>]*data-action="carry"/);
  assert.doesNotMatch(row(html, "sword"), /docker-qty-input|data-action="invest"/);
  assert.match(row(html, "ring"), /data-action="invest"[^>]*aria-pressed="false"/);
  // Coins, bulk against the limit, and investiture on top.
  assert.match(html, /docker-purse[\s\S]*12[\s\S]*6[\s\S]*9[\s\S]*2[\s\S]*10/);
});

test("something to use held in two hands shows two fists on its move button, in one hand one", () => {
  const html = pane(gearData(hero([item("bomb", "consumable", { carry: "held", hands: 1 }), item("keg", "consumable", { carry: "held", hands: 2 })])));
  assert.match(row(html, "keg"), /fa-hand-back-fist docker-two-hands"/);
  assert.match(row(html, "bomb"), /fa-hand-back-fist"/);
});

test("too much bulk is marked; only coins says so", () => {
  const heavy = gearData(hero([item("anvil", "equipment")], { bulk: { value: bulk("12"), encumberedAfter: 9, max: 14, isEncumbered: true, isOverMax: false } }));
  assert.match(pane(heavy), /docker-warn[^>]*>[^<]*Gear\.Bulk/);
  assert.match(pane({ coins: [{ unit: "gp", value: 5 }], bulk: null, invested: null, groups: [] }), /Empty\.Inventory/);
});

test("a group takes as many columns as it has things, so small ones share a row", () => {
  const thing = (id) => ({ id, name: id, carry: "worn", hands: 0, uses: null, bulk: "L", invested: null, countable: false, usable: false, quantity: 1 });
  const html = pane({ coins: [], groups: [{ kind: "held", items: [thing("a")] }, { kind: "container", name: "Backpack", capacity: "8L / 4", items: ["b", "c", "d", "e"].map(thing) }] });
  assert.deepEqual([...html.matchAll(/class="docker-gear-group" style="--n: (\d+)"/g)].map((m) => m[1]), ["1", "4"]);
  assert.match(html, /<header><h4>Backpack<\/h4><small>8L \/ 4<\/small><\/header>/, "the name is above them, not in a column of its own");
});
