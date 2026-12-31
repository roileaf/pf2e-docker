// A character's hands are full: asking what gives way before something is drawn, and what that costs.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { askForRoomWith, costWith, handsShort, waysToFree } = await import("../scripts/foundry/hands.js");
const { setCarry } = await import("../scripts/foundry/gear.js");
const { useAuxiliary } = await import("../scripts/foundry/use.js");
const { roomItems } = await import("../scripts/ui/full-hands.js");
const { readRecord } = await import("../scripts/foundry/economy-store.js");

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
const flags = {};
let on = true;

/** Something held in so many hands, or worn with 0. */
const thing = (id, hands = 0, extra = {}) => ({
  id, name: id, type: "weapon", quantity: 1, container: null, traits: new Set(), isHeld: hands > 0, handsHeld: hands,
  system: { usage: { type: "held", hands: 1 }, traits: { value: [] }, equipped: { carryType: hands ? "held" : "worn", handsHeld: hands } }, ...extra,
});

function hero(items, { type = "character", max = 2 } = {}) {
  const calls = [];
  return {
    id: "hero", uuid: "Actor.hero", type, isOwner: true, calls, conditions: { active: [] }, inventory: { contents: items },
    items: new Map(items.map((i) => [i.id, i])), system: { hands: { max: { value: max } }, actions: [] },
    changeCarryType: async (item, { carryType, handsHeld }) => {
      Object.assign(item, { isHeld: carryType === "held", handsHeld });
      Object.assign(item.system.equipped, { carryType, handsHeld });
      calls.push(`${item.id} ${carryType} ${handsHeld}`);
    },
  };
}

/** This creature's turn in a fight; returns what it has spent. */
function fight(actor) {
  for (const key of Object.keys(flags)) delete flags[key];
  const combatant = { id: "c", actorId: "hero", actor, isOwner: true, getFlag: (_s, key) => flags[key], setFlag: async (_s, key, value) => { flags[key] = value; } };
  Object.assign(game, { combat: { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant } });
  return () => readRecord(actor).spent;
}

/** Answers the question with these, by id. */
const answer = (picks) => askForRoomWith((actor, _wanted, use) => use(new Map(Object.entries(picks).map(([id, how]) => [actor.items.get(id), how]))));

beforeEach(() => {
  on = true;
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
  globalThis.game = {
    pf2e: {}, combat: null,
    // Any other setting stays at its default.
    settings: { get: (_m, key) => (key === "fullHands" ? on : true) },
    i18n: { localize: (key) => key, format: (key, data) => key.split(".").slice(1).reduce((at, k) => at?.[k], lang)?.replace(/{(\w+)}/g, (_m, k) => data?.[k]) ?? key },
  };
  askForRoomWith(() => assert.fail("nothing to ask"));
});

test("how many hands are short: what is held counts, what leaves the hand free doesn't", () => {
  const sword = thing("sword", 1), bow = thing("bow");
  assert.equal(handsShort(hero([sword, bow]), bow, 1), 0);
  assert.equal(handsShort(hero([sword, bow]), bow, 2), 1);
  assert.equal(handsShort(hero([sword, thing("shield", 1, { type: "shield" }), bow]), bow, 2), 2, "a shield takes a hand");
  assert.equal(handsShort(hero([sword, thing("buckler", 1, { type: "shield", isBuckler: true }), bow]), bow, 1), 0);
  const gauntlet = thing("gauntlet", 1);
  gauntlet.system.traits.value = ["free-hand"];
  assert.equal(handsShort(hero([sword, gauntlet, bow]), bow, 1), 0);
});

test("a second hand on what is held counts only that hand, and letting go never asks", () => {
  const axe = thing("axe", 1), torch = thing("torch", 1);
  assert.equal(handsShort(hero([axe, torch]), axe, 2), 1);
  assert.equal(handsShort(hero([axe]), axe, 2), 0);
  const both = thing("axe", 2);
  assert.equal(handsShort(hero([both, torch]), both, 1), 0);
});

test("more hands hold more, and monsters aren't asked", () => {
  const sword = thing("sword", 2), bow = thing("bow");
  assert.equal(handsShort(hero([sword, bow], { max: 4 }), bow, 2), 0);
  assert.equal(handsShort(hero([sword, bow], { type: "npc" }), bow, 2), 0);
});

test("one hand short: a two-handed weapon can stay in one hand; two short: it can't", () => {
  const staff = thing("staff", 2), wand = thing("wand");
  const actor = hero([staff, wand]);
  assert.deepEqual(waysToFree(actor, wand, 1).map(({ how }) => how), ["loosen", "away", "drop"]);
  assert.deepEqual(waysToFree(actor, wand, 2).map(({ how }) => how), ["away", "drop"]);
});

test("the bag something comes out of isn't put away for it", () => {
  const bag = thing("bag", 1, { type: "backpack" }), sword = thing("sword", 1), potion = thing("potion", 0, { container: bag });
  assert.deepEqual(waysToFree(hero([bag, sword, potion]), potion, 1).map(({ item, how }) => `${how} ${item.id}`), ["away sword", "drop sword"]);
});

test("drawing: the first thing put away is a swap, each one after it an Interact more; dropping is free", () => {
  const one = { type: "action", value: 1 };
  const cost = (...hows) => costWith(one, new Map(hows.map((how, i) => [i, how])), thing("axe")).value;
  assert.deepEqual([cost(), cost("away"), cost("drop"), cost("loosen"), cost("away", "drop"), cost("away", "away")], [1, 1, 1, 1, 1, 2]);
  assert.equal(costWith(null, new Map([[1, "away"]]), thing("axe")), null);
});

test("only drawing is a swap: with a second hand, a pick-up or a bag, putting something away is an Interact of its own", () => {
  const cost = (item, how, value = 1) => costWith({ type: "action", value }, new Map([[1, how]]), item).value;
  const lying = thing("axe"), packed = thing("potion", 0, { container: thing("bag") });
  lying.system.equipped.carryType = "dropped";
  assert.deepEqual([cost(thing("axe", 1), "away"), cost(lying, "away"), cost(packed, "away", 2)], [2, 2, 3]);
  assert.deepEqual([cost(thing("axe", 1), "drop"), cost(lying, "drop"), cost(packed, "loosen", 2)], [1, 1, 2]);
});

test("a second hand on the axe with a torch in the other: putting the torch away is paid for", async () => {
  const actor = hero([thing("axe", 1), thing("torch", 1)]);
  const spent = fight(actor);
  answer({ torch: "away" });
  await setCarry(actor, "axe", "held:2");
  assert.deepEqual(actor.calls, ["torch worn 0", "axe held 2"]);
  assert.equal(spent(), 2);
});

test("from a bar slot, the question opens at the slot", () => {
  const dock = readFileSync(new URL("../scripts/ui/dock.js", import.meta.url), "utf8");
  assert.match(dock, /this\.strikeAny\(Number\(target\.dataset\.index\), event, altIndex\(target\), target\)/);
  assert.match(dock, /useAuxiliary\(actor, index, draw, null, anchor\)/);
});

test("the menu names the whole move each way, with all it costs in a fight", () => {
  const sword = thing("sword", 1), shield = thing("shield", 1), axe = thing("axe");
  const actor = hero([sword, shield, axe]);
  const wanted = { item: axe, cost: { type: "action", value: 1 }, short: 2 };
  assert.deepEqual(roomItems(actor, wanted, new Map(), { fighting: true }).map(({ label, glyph }) => `${label} ${glyph}`),
    ["Swap with sword 1", "Drop sword, then draw 1", "Swap with shield 1", "Drop shield, then draw 1"], "a swap is one action, the Draw in it");
  assert.deepEqual(roomItems(actor, { ...wanted, short: 1 }, new Map([[sword, "drop"]])).map(({ label }) => label), ["Swap with shield", "Drop shield, then draw"], "one was dropped: the other can still be swapped");
  assert.deepEqual(roomItems(actor, { ...wanted, short: 1 }, new Map([[sword, "away"]]), { fighting: true }).map(({ label, glyph }) => `${label} ${glyph}`),
    ["Put away shield, then draw 2", "Drop shield, then draw 1"], "the second question counts the first answer too");
  const staff = thing("staff", 1), other = thing("shield", 1), grip = hero([staff, other]);
  assert.deepEqual(roomItems(grip, { item: staff, cost: { type: "action", value: 1 }, short: 1 }, new Map(), { fighting: true }).map(({ label, glyph }) => `${label} ${glyph}`),
    ["Put away shield, then change grip 2", "Drop shield, then change grip 1"], "a second hand on the staff isn't a swap");
  const bow = thing("bow", 2), lying = thing("axe"), packed = thing("potion", 0, { container: thing("bag") });
  lying.system.equipped.carryType = "dropped";
  const ways = (item, value) => roomItems(hero([bow, item]), { item, cost: { type: "action", value }, short: 1 }, new Map(), { fighting: true }).map(({ label, glyph }) => `${label} ${glyph}`);
  assert.deepEqual(ways(lying, 1), ["Keep one hand on bow, then pick up 1", "Put away bow, then pick up 2", "Drop bow, then pick up 1"]);
  assert.deepEqual(ways(packed, 2), ["Keep one hand on bow, then take it out 2", "Put away bow, then take it out 3", "Drop bow, then take it out 2"]);
  assert.ok(roomItems(actor, wanted, new Map()).every(({ glyph }) => glyph === ""));
});

test("the Inventory tab lets go first, then takes it in hand, and pays for all of it", async () => {
  const actor = hero([thing("sword", 1), thing("shield", 1), thing("axe")]);
  const spent = fight(actor);
  answer({ sword: "away", shield: "away" });
  await setCarry(actor, "axe", "held:2");
  assert.deepEqual(actor.calls, ["sword worn 0", "shield worn 0", "axe held 2"]);
  assert.equal(spent(), 2);
});

test("closing the question changes and costs nothing", async () => {
  const actor = hero([thing("staff", 2), thing("wand")]);
  const spent = fight(actor);
  askForRoomWith(async () => null);
  await setCarry(actor, "wand", "held:1");
  actor.system.actions = [{ item: actor.items.get("wand"), ready: false, auxiliaryActions: [{ annotation: "draw", hands: 1, actions: 1, execute: () => assert.fail("not drawn") }] }];
  assert.equal(await useAuxiliary(actor, 0, 0), null, "a drawer stays open");
  assert.deepEqual([actor.calls, spent()], [[], 0]);
});

test("with a hand free, or the setting off, nobody is asked", async () => {
  const roomy = hero([thing("sword", 1), thing("wand")]);
  await setCarry(roomy, "wand", "held:1");
  assert.deepEqual(roomy.calls, ["wand held 1"]);
  on = false;
  const full = hero([thing("staff", 2), thing("wand")]);
  await setCarry(full, "wand", "held:1");
  assert.deepEqual(full.calls, ["wand held 1"]);
});

test("a Strike's own Draw asks as well; its Sheathe doesn't", async () => {
  const staff = thing("staff", 2), dagger = thing("dagger");
  const actor = hero([staff, dagger]);
  const aux = (annotation, hands) => ({ label: annotation, annotation, hands, actions: 1, execute: async () => { actor.calls.push(annotation); } });
  actor.system.actions = [{ item: dagger, ready: false, auxiliaryActions: [aux("draw", 1), aux("sheathe", 0)] }];
  const spent = fight(actor);
  answer({ staff: "loosen" });
  await useAuxiliary(actor, 0, 0);
  assert.deepEqual(actor.calls, ["staff held 1", "draw"]);
  assert.equal(spent(), 1);
  askForRoomWith(() => assert.fail("nothing to ask"));
  await useAuxiliary(actor, 0, 1);
  assert.equal(actor.calls.at(-1), "sheathe");
});
