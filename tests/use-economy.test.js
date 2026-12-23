// The dock's uses against a fake encounter: what gets charged, and what doesn't.
import test from "node:test";
import assert from "node:assert/strict";
import { castSpell, rollStrike, useBasicAction, useConsumable, useItemAction } from "../scripts/foundry/use.js";
import { changeReaction, isTracking, readRecord } from "../scripts/foundry/economy-store.js";
import { reactionBlock } from "../scripts/foundry/combater.js";

function setup({ started = true, round = 1, turn = 0, others = 1 } = {}) {
  const warnings = [];
  const rolls = [];
  const items = new Map();
  const entry = { slots: 1, casts: [], consume: async function () { return this.slots > 0 ? (this.slots--, true) : false; }, cast: async function (spell, options) { this.casts.push(options); } };
  const actor = {
    id: "hero", uuid: "Actor.hero", isOwner: true, conditions: { active: [] }, items,
    system: { actions: [{ label: "Sword", variants: [0, 1, 2].map((v) => ({ roll: async () => { rolls.push(v); return {}; } })) }] },
    spellcasting: { get: () => entry },
  };
  const flags = {};
  const combatant = { id: "c-hero", actorId: "hero", actor, isOwner: true, getFlag: (_s, key) => flags[key], setFlag: async (_s, key, value) => { flags[key] = value; } };
  const turns = [combatant, ...Array.from({ length: others }, (_, i) => ({ id: `c${i}`, actorId: `foe${i}`, actor: { uuid: `Actor.foe${i}` } }))];
  const combat = { started, round, turn, turns, combatants: turns, get combatant() { return this.turns[this.turn]; } };
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = { combat, i18n: { format: (key) => key, localize: (key) => key }, pf2e: {} };
  return { actor, combat, combatant, entry, items, rolls, warnings };
}

test("out of combat nothing is tracked, so nothing runs out", async () => {
  const { actor, rolls, warnings } = setup({ started: false });
  assert.equal(isTracking(actor), false);
  for (let i = 0; i < 5; i++) await rollStrike(actor, 0, 0);
  assert.equal(rolls.length, 5);
  assert.equal(warnings.length, 0);
  assert.equal(readRecord(actor).spent, 0);
});

test("a strike past the budget still rolls, with a warning", async () => {
  const { actor, rolls, warnings } = setup();
  for (let i = 0; i < 4; i++) await rollStrike(actor, 0, 0);
  assert.equal(rolls.length, 4);
  assert.deepEqual(warnings, ["PF2E_DOCKER.Warn.OverActions"]);
  assert.equal(readRecord(actor).spent, 4);
});

test("a strike on someone else's turn takes the reaction, not an action", async () => {
  const { actor, combat, rolls, warnings } = setup();
  for (let i = 0; i < 3; i++) await rollStrike(actor, 0, i);
  combat.turn = 1;
  assert.equal(readRecord(actor).attacks, 0);
  await rollStrike(actor, 0, 0);
  assert.equal(rolls.length, 4);
  assert.equal(warnings.length, 0);
  assert.equal(readRecord(actor).spent, 3);
  assert.equal(readRecord(actor).reactionUsed, true);
});

test("a combatant added above keeps this turn's count", async () => {
  const { actor, combat } = setup();
  await rollStrike(actor, 0, 0);
  combat.turns.unshift({ id: "new", actorId: "new", actor: { uuid: "Actor.new" } });
  combat.turn = 1;
  assert.equal(readRecord(actor).spent, 1);
  assert.equal(readRecord(actor).attacks, 1);
});

test("a spell attack counts as an attack; without a slot nothing is cast or charged", async () => {
  const { actor, entry, items } = setup();
  items.set("ray", { name: "Ray", rank: 1, atWill: false, isAttack: true, system: { time: { value: "2" }, traits: { value: ["attack"] } } });
  await castSpell(actor, "e", "ray", "1", "0");
  assert.equal(entry.casts.length, 1);
  assert.equal(entry.casts[0].consume, false, "the slot was already taken");
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1]);
  await castSpell(actor, "e", "ray", "1", "0");
  assert.equal(entry.casts.length, 1);
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1]);
});

test("a cantrip takes no slot", async () => {
  const { actor, entry, items } = setup();
  entry.slots = 0;
  items.set("light", { name: "Light", rank: 1, atWill: true, system: { time: { value: "2" }, traits: { value: ["cantrip"] } } });
  await castSpell(actor, "e", "light", "1", "0");
  assert.equal(entry.casts.length, 1);
  assert.equal(readRecord(actor).spent, 2);
});

test("a scroll that can't be cast costs nothing; a potion that is drunk costs an action", async () => {
  const { actor, items } = setup();
  items.set("scroll", { name: "Scroll", quantity: 1, uses: { value: 1, max: 1 }, consume: async () => undefined });
  await useConsumable(actor, "scroll");
  assert.equal(readRecord(actor).spent, 0);
  items.set("potion", { name: "Potion", quantity: 2, uses: { value: 1, max: 1 }, async consume() { this.quantity--; } });
  await useConsumable(actor, "potion");
  assert.equal(readRecord(actor).spent, 1);
  items.set("last", { name: "Last", quantity: 1, uses: { value: 1, max: 1 }, consume: async () => { items.delete("last"); } });
  await useConsumable(actor, "last");
  assert.equal(readRecord(actor).spent, 2);
});

test("abilities go through the system's own use, which counts their frequency", async () => {
  const { actor, items } = setup();
  const used = [];
  game.pf2e.rollItemMacro = async (uuid) => { used.push(uuid); return {}; };
  items.set("feat", { uuid: "Actor.hero.Item.feat", name: "Feat", system: { actionType: { value: "action" }, actions: { value: 1 }, traits: { value: [] } } });
  await useItemAction(actor, "feat");
  assert.deepEqual(used, ["Actor.hero.Item.feat"]);
  assert.equal(readRecord(actor).spent, 1);
  // A cancelled formula picker returns null.
  game.pf2e.rollItemMacro = async () => null;
  await useItemAction(actor, "feat");
  assert.equal(readRecord(actor).spent, 1);
});

test("a scroll costs what its spell does, and its spell attack is an attack", async () => {
  const { actor, items } = setup();
  const scroll = (embeddedSpell) => ({ name: "Scroll", quantity: 2, embeddedSpell, async consume() { this.quantity--; } });
  items.set("ray", scroll({ isAttack: true, system: { time: { value: "2" } } }));
  await useConsumable(actor, "ray");
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1]);
  items.set("shield", scroll({ isAttack: false, system: { time: { value: "1" } } }));
  await useConsumable(actor, "shield");
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [3, 1]);
});

test("a wand cast again after today's use costs its actions too; one it can't cast from costs nothing", async () => {
  const { actor, items } = setup();
  items.set("wand", { name: "Wand", quantity: 1, uses: { value: 0, max: 1 }, embeddedSpell: { system: { time: { value: "2" } } }, async consume() {} });
  actor.spellcasting = { canCastConsumable: () => false };
  await useConsumable(actor, "wand");
  assert.equal(readRecord(actor).spent, 0);
  actor.spellcasting = { canCastConsumable: () => true };
  await useConsumable(actor, "wand");
  assert.equal(readRecord(actor).spent, 2);
});

test("closing the roll window of Trip costs nothing and raises no penalty", async () => {
  const { actor } = setup();
  let results = [];
  game.pf2e.actions = new Map([["trip", { name: "Trip", cost: 1, traits: ["attack"], use: async () => results }]]);
  await useBasicAction(actor, "trip");
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [0, 0], "the system gives back no roll");
  results = [{ actor, outcome: "success" }];
  await useBasicAction(actor, "trip");
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [1, 1]);
});

test("an NPC attack outside the multiple attack penalty takes its action without raising it", async () => {
  const { actor } = setup();
  actor.system.actions[0].item = { system: { subjectToMAP: false } };
  await rollStrike(actor, 0, 0);
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [1, 0]);
  actor.system.actions[0].item.system.subjectToMAP = true;
  await rollStrike(actor, 0, 0);
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1]);
});

test("points are set where the character has them; a ritual is cast without a slot", async () => {
  const { setHeroPoints } = await import("../scripts/foundry/use.js");
  const { actor, entry, items } = setup();
  const changes = [];
  actor.update = async (change) => changes.push(change);
  actor.system.resources = { heroPoints: { value: 0, max: 0 }, mythicPoints: { value: 1, max: 3 } };
  await setHeroPoints(actor, 5);
  assert.deepEqual(changes, [{ "system.resources.mythicPoints.value": 3 }]);
  const casts = [];
  actor.spellcasting = { get: () => undefined, ritual: { cast: async (spell) => casts.push(spell.name) } };
  items.set("r", { name: "Commune", rank: 6, atWill: true, system: { time: { value: "1 day" }, ritual: {} } });
  await castSpell(actor, "rituals", "r", "6", "0");
  assert.deepEqual([casts, readRecord(actor).spent, entry.slots], [["Commune"], 0, 1]);
});

test("a use says when it was called off, so the drawer it came from stays open", async () => {
  const { actor, entry, items } = setup();
  items.set("feat", { uuid: "u", name: "Feat", system: { actionType: { value: "action" }, actions: { value: 1 }, traits: { value: [] } } });
  game.pf2e.rollItemMacro = async () => null;
  assert.equal(await useItemAction(actor, "feat"), null);
  actor.system.actions[0].variants[0].roll = async () => null;
  assert.equal(await rollStrike(actor, 0, 0), null);
  game.pf2e.actions = new Map([["trip", { name: "Trip", cost: 1, traits: ["attack"], use: async () => [] }]]);
  assert.equal(await useBasicAction(actor, "trip"), null);
  entry.slots = 0;
  items.set("ray", { name: "Ray", rank: 1, atWill: false, system: { time: { value: "2" }, traits: { value: [] } } });
  assert.equal(await castSpell(actor, "e", "ray", "1", "0"), null);
  items.set("scroll", { name: "Scroll", quantity: 1, uses: { value: 1, max: 1 }, consume: async () => undefined });
  assert.equal(await useConsumable(actor, "scroll"), null);
});

test("with Combater counting, the GM can give a reaction back or take it off the creature's turn; a player can't", async () => {
  const run = async (used, { isGM = true, ownTurn = false, reaction = {} } = {}) => {
    const { actor } = setup();
    const calls = [];
    const state = { ownTurn, turnKey: "t1", total: 3, spent: 0, attacks: 0, canAdjust: isGM && ownTurn, reaction: { used: !used, blocked: false, guardian: false, ...reaction } };
    const module = { active: true, api: { turn: { state: () => state, setReaction: async (...args) => { calls.push(args); } } } };
    Object.assign(globalThis.game, { modules: new Map([["pf2e-combater", module]]), user: { isGM }, settings: { get: () => true } });
    await changeReaction(actor, used);
    return calls;
  };
  assert.deepEqual(await run(false), [["c-hero", false]]);
  assert.deepEqual(await run(true), [["c-hero", true]]);
  assert.deepEqual(await run(false, { ownTurn: true }), [["c-hero", false]]);
  assert.deepEqual(await run(false, { isGM: false }), []);
  assert.deepEqual(await run(false, { reaction: { used: false } }), [], "nothing to give back");
  assert.deepEqual(await run(false, { reaction: { blocked: true } }), [["c-hero", false]], "a condition stops using it, not giving it back");
  assert.deepEqual(await run(true, { reaction: { blocked: true } }), []);
  assert.deepEqual(await run(false, { reaction: { used: false, guardian: true } }), [["c-hero", false]], "a guardian has several");
});

test("what blocks a reaction counts only while it is unspent", () => {
  const live = (used, blocked) => ({ reaction: { used, blocked, label: "Can't use reactions (Stunned)" } });
  assert.equal(reactionBlock(live(false, true)), "Can't use reactions (Stunned)");
  assert.equal(reactionBlock(live(true, true)), null);
  assert.equal(reactionBlock(live(false, false)), null);
  assert.equal(reactionBlock(null), null);
});
