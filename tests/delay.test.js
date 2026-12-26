// Delay and Jump in without PF2e Combater.
import test from "node:test";
import assert from "node:assert/strict";
import { beforeInOrder, comeIn, takesDelayedTurn } from "../scripts/domain/delay.js";
import { delayOffer, delayWaiting, isDelaying, jumpIn, registerDelay, startDelay } from "../scripts/foundry/delay.js";
import { noteTurnEnd } from "../scripts/foundry/end-turn.js";

const ID = "pf2e-docker";
const turns = [["seoni", 22], ["kobold", 18], ["valeros", 15], ["ogre", 15]].map(([id, initiative]) => ({ id, initiative, priority: null }));

test("coming in after the kobold: between it and the next, first of the tied", () => {
  const { turn, updates } = comeIn(turns, "seoni", "kobold");
  assert.equal(turn, 0, "the kobold still acts, one place further up");
  assert.deepEqual(updates, [{ id: "seoni", value: 15, overridePriority: 0 }, { id: "valeros", value: 15, overridePriority: 1 }, { id: "ogre", value: 15, overridePriority: 2 }]);
});

test("coming in after the last, or back at the old place", () => {
  assert.deepEqual(comeIn(turns, "seoni", "ogre"), { turn: 2, updates: [{ id: "seoni", value: 14, overridePriority: null }] });
  assert.deepEqual(comeIn(turns, "kobold", "seoni"), { turn: 0, updates: [] }, "nothing moves");
  assert.equal(comeIn(turns, "gone", "ogre"), null);
});

test("the delayed turn is lost once its old place comes round", () => {
  const ids = turns.map((c) => c.id);
  assert.equal(beforeInOrder(ids, "valeros"), "kobold");
  assert.equal(beforeInOrder(ids, "seoni"), "ogre");
  const delay = { round: 1, before: "kobold" };
  assert.equal(takesDelayedTurn(delay, { round: 1, afterId: "ogre" }), true);
  assert.equal(takesDelayedTurn(delay, { round: 2, afterId: "seoni" }), true);
  assert.equal(takesDelayedTurn(delay, { round: 2, afterId: "kobold" }), false);
});

function fight({ gm = true, owner = true, combater = null, acting = 0, settings = {} } = {}) {
  const log = { updates: [], next: 0, queries: [], warned: [] };
  const combat = { id: "c1", started: true, round: 1, turn: acting };
  const make = ({ id, initiative }) => {
    const c = { id, initiative, combat, isOwner: owner, flags: {}, actorId: id, actor: { id, uuid: id, getCondition: (slug) => (c.held === slug ? { name: "Fleeing" } : null) } };
    c.getFlag = (scope, key) => c.flags[scope]?.[key];
    c.update = async (change) => { log.updates.push([id, change]); for (const [key, value] of Object.entries(change)) (c.flags[ID] ??= {})[key.split(".").at(-1)] = value; };
    return c;
  };
  combat.turns = turns.map(make);
  combat.combatants = Object.assign([...combat.turns], { get: (id) => combat.turns.find((c) => c.id === id) });
  Object.defineProperty(combat, "combatant", { get: () => combat.turns[combat.turn] });
  combat.nextTurn = async () => { log.next++; combat.turn++; };
  combat.update = async (change, options) => log.updates.push(["combat", change, options]);
  const hooks = {};
  globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; }, callAll() {} };
  globalThis.CONFIG = { queries: {} };
  globalThis.ui = { notifications: { warn: (text) => log.warned.push(text) } };
  const me = { isGM: gm };
  const activeGM = { isSelf: gm, query: async (name, data) => { log.queries.push([name, data]); return true; } };
  globalThis.game = {
    user: me, users: { activeGM }, combat, combats: { get: () => combat }, system: { id: "pf2e" }, i18n: { localize: (k) => k, format: (k) => k },
    settings: { get: (_m, k) => settings[k] ?? true }, modules: { get: () => (combater ? { active: true, api: { turn: combater } } : undefined) },
  };
  registerDelay();
  return { combat, log, hooks, of: (id) => combat.combatants.get(id) };
}

test("Delay notes the wait and hands the turn on; Jump in then stands ready", async () => {
  const { log, of } = fight();
  const seoni = of("seoni");
  assert.equal(delayOffer(seoni).enabled, true);
  assert.equal(delayOffer(of("kobold")), null, "not its turn");
  assert.equal(await startDelay(seoni), true);
  assert.deepEqual(seoni.flags[ID].delay, { round: 1, before: "ogre" });
  assert.equal(log.next, 1);
  assert.equal(isDelaying(seoni), true);
  assert.ok(delayWaiting(seoni).rejoin);
  assert.equal(delayWaiting(of("valeros")), null);
});

test("no reaction to show in the tracker while waiting", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
  const { ribbonView } = await import("../scripts/ui/ribbon.js");
  const { combat, of } = fight();
  await startDelay(of("seoni"));
  const entries = ribbonView(combat, { isGM: true }, { reactionOf: () => false }).entries;
  const seoni = entries.find((e) => e.id === "seoni");
  assert.equal(seoni.delaying, true);
  assert.equal(seoni.reactionUsed, null);
  assert.equal(entries.find((e) => e.id === "valeros").reactionUsed, false);
});

test("Delay only at the turn's start, and not while fleeing", async () => {
  const { log, of } = fight();
  const seoni = of("seoni");
  seoni.held = "fleeing";
  assert.equal(delayOffer(seoni).enabled, false);
  seoni.held = null;
  seoni.flags[ID] = { turn: { round: 1, spent: 1, attacks: 0, reactionUsed: false } };
  assert.equal(delayOffer(seoni).enabled, false);
  assert.equal(await startDelay(seoni), false);
  assert.equal(log.next, 0);
});

test("it steps aside for Combater's count, for others' creatures and when switched off", () => {
  assert.equal(delayOffer(fight({ combater: { state: () => ({ total: 3 }) } }).of("seoni")), null);
  assert.equal(delayOffer(fight({ owner: false }).of("seoni")), null);
  assert.equal(delayOffer(fight({ settings: { turnMenuShow: false } }).of("seoni")), null);
  assert.ok(delayOffer(fight({ combater: { state: () => null } }).of("seoni")), "Combater there, but not counting");
});

test("jumping in moves everything in one update, without starting or ending a turn", async () => {
  const { combat, log, of } = fight();
  const seoni = of("seoni");
  await startDelay(seoni);
  combat.round = 2;
  assert.equal(await jumpIn(seoni), true);
  const [, change, options] = log.updates.at(-1);
  assert.equal(options.turnEvents, false);
  assert.equal(change.turn, 0);
  const own = change.combatants.find((c) => c._id === "seoni");
  assert.equal(own.initiative, 15);
  assert.equal(own.flags[ID].delay, null);
  assert.equal(own.flags.pf2e.roundOfLastTurn, 2, "its start and end were at the Delay");
  assert.deepEqual(own.flags.pf2e.overridePriority, { 15: 0 });
  assert.equal(noteTurnEnd(seoni, own, () => true), false, "no turn ended");
});

test("a player's Jump in goes through the GM, and says so when there is none", async () => {
  const { combat, log, of } = fight({ gm: false });
  const seoni = of("seoni");
  await startDelay(seoni);
  assert.equal(await jumpIn(seoni), true);
  assert.deepEqual(log.queries, [[`${ID}.jumpIn`, { combat: combat.id, combatant: "seoni" }]]);
  globalThis.game.users.activeGM = null;
  assert.equal(await jumpIn(seoni), false);
  assert.equal(log.warned.length, 1);
});

test("the wait ends when the creature's turn comes", async () => {
  const { combat, hooks, of } = fight();
  const seoni = of("seoni");
  await startDelay(seoni);
  hooks.updateCombat(combat, { turn: 1 }, {});
  assert.ok(seoni.flags[ID].delay, "someone else's turn");
  combat.turn = 0;
  hooks.updateCombat(combat, { turn: 0 }, { turnEvents: false });
  assert.ok(seoni.flags[ID].delay, "only the order changed");
  hooks.updateCombat(combat, { turn: 0, round: 2 }, {});
  assert.equal(seoni.flags[ID].delay, null);
});
