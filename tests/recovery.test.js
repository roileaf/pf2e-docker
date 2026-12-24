// A dying character's turn: the recovery check, Hero Points and the card.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
const workbench = {};
const settings = { incomingEnabled: true, incomingShow: true };
const messages = [];
messages.get = (id) => messages.find((message) => message.id === id);
Object.defineProperty(messages, "contents", { get: () => [...messages] });
const combat = { id: "c", started: true, round: 2, combatants: [] };
const combats = { contents: [combat], get: (id) => (id === "c" ? combat : null) };
globalThis.game = {
  ...globalThis.game, system: { id: "pf2e" }, user: { id: "me", isGM: false }, messages, combats,
  modules: { get: () => ({ active: Object.keys(workbench).length > 0 }) },
  settings: { get: (scope, key) => (scope === "pf2e-docker" ? settings[key] : workbench[key]) },
  i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) },
};
const { odds, outcomeOf, resultOf, waits } = await import("../scripts/domain/recovery.js");
const { acceptRecovery, canReroll, noteRecovery, noteRecoveryRoll, recoveries, rerollRecovery, rollRecoveryAndApply, stabilize, undoRecovery } = await import("../scripts/foundry/recovery.js");
const { recoveryCard } = await import("../scripts/ui/recovery.js");

const spans = (life) => odds(life).map(({ low, high, to, ended }) => [low, high, ended ?? to]);

test("what each roll does, with a 1 and a 20 a degree worse and better", () => {
  assert.deepEqual(spans({ dc: 12, dying: 2, max: 4 }), [[1, 2, "dead"], [3, 11, 3], [12, 19, 1], [20, 20, "stable"]]);
  assert.deepEqual(spans({ dc: 13, dying: 3, max: 4 }), [[1, 12, "dead"], [13, 19, 2], [20, 20, 1]]);
  assert.deepEqual(spans({ dc: 11, dying: 1, max: 4 }), [[1, 1, 3], [2, 10, 2], [11, 20, "stable"]]);
  assert.deepEqual(spans({ dc: 10, dying: 1, max: 4 }), [[1, 1, 3], [2, 9, 2], [10, 20, "stable"]], "Toughness");
  assert.deepEqual(spans({ dc: 12, dying: 2, max: 3 }), [[1, 11, "dead"], [12, 19, 1], [20, 20, "stable"]], "doomed 1");
});

test("a result never leaves the dying track", () => {
  assert.deepEqual(resultOf("criticalFailure", { dying: 3, max: 4 }), { to: 4, ended: "dead" });
  assert.deepEqual(resultOf("criticalSuccess", { dying: 1, max: 4 }), { to: 0, ended: "stable" });
  assert.deepEqual([0, 1, 2, 3].map(outcomeOf), ["criticalFailure", "failure", "success", "criticalSuccess"]);
  assert.equal(waits("failure", 1), true);
  assert.equal(waits("failure", 0), false);
  assert.equal(waits("success", 3), false);
});

/** A character as far as the recovery needs one; conditions as the system keeps them: Unconscious goes with Dying. */
function hero({ dying = 2, wounded = 0, points = 0, max = 4, degree = 1, total = 7 } = {}) {
  const has = new Map([["dying", dying], ["unconscious", 1], ...(wounded ? [["wounded", wounded]] : [])]);
  const actor = {
    uuid: "Actor.val", type: "character", name: "Valeros", isOwner: true, flags: {},
    system: { attributes: { hp: { value: 0 }, dying: { max, recoveryDC: 10 }, wounded: { max: 3 } }, resources: { heroPoints: { value: points } } },
    getCondition: (slug) => (has.has(slug) ? { value: has.get(slug) } : null),
    hasCondition: (slug) => has.has(slug),
    increaseCondition: async (slug, { value = 1 } = {}) => void has.set(slug, (has.get(slug) ?? 0) + value),
    decreaseCondition: async (slug, { forceRemove = false } = {}) => {
      const left = forceRemove ? 0 : has.get(slug) - 1;
      if (left > 0) return void has.set(slug, left);
      has.delete(slug);
      if (slug === "dying") has.delete("unconscious");
    },
    setFlag: async (_scope, key, value) => { actor.flags["pf2e-docker"] = { [key]: value }; },
    update: async (change) => { actor.system.resources.heroPoints.value = change["system.resources.heroPoints.value"]; },
    rollRecovery: async () => { say(actor, ["criticalFailure", "failure", "success", "criticalSuccess"][degree], total); return { degreeOfSuccess: degree, total }; },
  };
  messages.length = 0;
  const combatant = { id: "x", actor, token: { name: "Valeros", actor } };
  combat.combatants = [combatant];
  const state = () => ["dying", "wounded", "unconscious"].map((slug) => has.get(slug) ?? 0);
  return { actor, combatant, state, has, record: () => actor.flags["pf2e-docker"]?.recovery };
}
function say(actor, outcome, total, extra = {}) {
  const message = { id: `m${messages.length}`, actor, isAuthor: true, rolls: [{ total }], flags: { pf2e: { context: { type: "flat-check", options: ["check:statistic:dying-recovery"], outcome, ...extra } } } };
  messages.push(message);
  return message;
}

test("a turn's start asks for the check once, of dying characters only", async () => {
  const { actor, combatant, record } = hero();
  await noteRecovery(combatant, combat);
  assert.equal(record().step, "roll");
  assert.equal(recoveries().length, 1);
  await rollRecoveryAndApply(actor);
  await noteRecovery(combatant, combat);
  assert.equal(record().step, "done", "the same turn again");
  const npc = hero();
  npc.actor.type = "npc";
  await noteRecovery(npc.combatant, combat);
  assert.equal(npc.record(), undefined);
  const well = hero();
  well.has.delete("dying");
  await noteRecovery(well.combatant, combat);
  assert.equal(well.record(), undefined);
});

test("healed before the roll: no card", async () => {
  const { combatant, has } = hero();
  await noteRecovery(combatant, combat);
  has.delete("dying");
  assert.deepEqual(recoveries(), []);
});

test("a success goes on at once; the last one leaves the character wounded and unconscious", async () => {
  const one = hero({ dying: 2, degree: 2, points: 2 });
  await noteRecovery(one.combatant, combat);
  await rollRecoveryAndApply(one.actor);
  assert.deepEqual(one.state(), [1, 0, 1]);
  const out = hero({ dying: 2, wounded: 1, degree: 3 });
  await noteRecovery(out.combatant, combat);
  await rollRecoveryAndApply(out.actor);
  assert.deepEqual(out.state(), [0, 2, 1]);
  assert.equal(out.record().ended, "stable");
});

test("a failure waits while there are Hero Points, and is applied without", async () => {
  const poor = hero();
  await noteRecovery(poor.combatant, combat);
  await rollRecoveryAndApply(poor.actor);
  assert.deepEqual(poor.state(), [3, 0, 1]);
  const { actor, combatant, record, state } = hero({ points: 2 });
  await noteRecovery(combatant, combat);
  await rollRecoveryAndApply(actor);
  assert.equal(record().step, "held");
  assert.deepEqual(state(), [2, 0, 1]);
  assert.equal(canReroll(actor, record()), true);
  await acceptRecovery(actor);
  assert.deepEqual(state(), [3, 0, 1]);
  await acceptRecovery(actor);
  assert.deepEqual(state(), [3, 0, 1], "a second click does nothing");
});

test("outside a turn, or with the cards off, nothing waits", async () => {
  const { actor, state } = hero({ points: 2 });
  await rollRecoveryAndApply(actor);
  assert.deepEqual(state(), [3, 0, 1]);
  const off = hero({ points: 2 });
  await noteRecovery(off.combatant, combat);
  settings.incomingShow = false;
  await rollRecoveryAndApply(off.actor);
  settings.incomingShow = true;
  assert.deepEqual(off.state(), [3, 0, 1]);
});

test("a reroll counts instead, and there is only one", async () => {
  const { actor, combatant, record, state } = hero({ points: 2 });
  let outcome = "failure";
  game.pf2e = { Check: { rerollFromMessage: async (old) => { messages.splice(messages.indexOf(old), 1); actor.system.resources.heroPoints.value--; messages.push({ ...say(actor, outcome, 4, { isReroll: true }), id: `r${Math.random()}` }); } } };
  await noteRecovery(combatant, combat);
  await rollRecoveryAndApply(actor);
  await rerollRecovery(actor);
  assert.deepEqual([record().step, record().total, record().rerolled], ["held", 4, true], "one point left: it could still stabilize");
  assert.equal(canReroll(actor, record()), false);
  assert.deepEqual(state(), [2, 0, 1]);
  const lucky = hero({ points: 1 });
  outcome = "success";
  game.pf2e.Check.rerollFromMessage = async () => void say(lucky.actor, "success", 14, { isReroll: true });
  await noteRecovery(lucky.combatant, combat);
  await rollRecoveryAndApply(lucky.actor);
  await rerollRecovery(lucky.actor);
  assert.deepEqual(lucky.state(), [1, 0, 1]);
});

test("stabilizing spends every Hero Point and gives no more Wounded", async () => {
  const { actor, combatant, record, state } = hero({ dying: 3, wounded: 1, points: 3 });
  await noteRecovery(combatant, combat);
  await stabilize(actor);
  assert.deepEqual(state(), [0, 1, 1]);
  assert.equal(actor.system.resources.heroPoints.value, 0);
  assert.equal(record().hero, true);
  const none = hero();
  await noteRecovery(none.combatant, combat);
  await stabilize(none.actor);
  assert.deepEqual(none.state(), [2, 0, 1]);
});

test("a death can be undone", async () => {
  const { actor, combatant, record, state } = hero({ dying: 3 });
  await noteRecovery(combatant, combat);
  await rollRecoveryAndApply(actor);
  assert.equal(record().ended, "dead");
  await undoRecovery(actor);
  assert.deepEqual(state(), [3, 0, 1]);
  assert.equal(record().step, "held");
});

test("a check rolled from the sheet is on the card, and changes nothing by itself", async () => {
  const { actor, combatant, record, state } = hero();
  await noteRecovery(combatant, combat);
  await noteRecoveryRoll(say(actor, "success", 15), "other");
  assert.equal(record().step, "roll", "its roller sees to it");
  await noteRecoveryRoll(say(actor, "success", 15), "me");
  assert.deepEqual([record().step, record().total], ["held", 15]);
  assert.deepEqual(state(), [2, 0, 1]);
});

test("with Workbench: its own handling isn't done twice, and its Wounded is waited for", async () => {
  workbench.handleDyingRecoveryRoll = true;
  workbench.handleDyingRecoveryRollAllow = "none";
  const off = hero();
  await rollRecoveryAndApply(off.actor);
  assert.deepEqual(off.state(), [3, 0, 1], "on here, but the world leaves it off");
  workbench.handleDyingRecoveryRollAllow = "players";
  const { actor, combatant, record, state } = hero({ points: 2 });
  await noteRecovery(combatant, combat);
  await rollRecoveryAndApply(actor);
  assert.deepEqual(state(), [2, 0, 1]);
  assert.equal(record().step, "done");
  delete workbench.handleDyingRecoveryRoll;
  workbench.giveWoundedWhenDyingRemoved = true;
  const other = hero({ dying: 1, wounded: 1, degree: 2 });
  const { decreaseCondition } = other.actor;
  other.actor.decreaseCondition = async (slug, options) => { await decreaseCondition(slug, options); if (slug === "dying") setTimeout(() => other.has.set("wounded", 2), 150); };
  await rollRecoveryAndApply(other.actor);
  assert.deepEqual(other.state(), [0, 2, 1]);
  const bounce = hero({ dying: 1, wounded: 1, degree: 2 });
  await rollRecoveryAndApply(bounce.actor);
  assert.deepEqual(bounce.state(), [0, 1, 1], "Bounce Back: Workbench gives none");
  delete workbench.giveWoundedWhenDyingRemoved;
});

const blank = { step: "roll", from: 2, to: null, ended: null, total: null, outcome: null, hero: false };
const life = (extra = {}) => ({ dying: 2, max: 4, wounded: 1, dc: 12, heroPoints: 2, ...extra });
const draw = (record, view, extra) => recoveryCard({ card: { id: "d", actor: "a" }, record: { ...blank, ...record }, life: life(extra) }, { own: true, gm: false, name: "Valeros", img: "v.webp", reroll: true, ...view });

test("the player's card: the odds and two ways out, then what a failure leaves", () => {
  const roll = draw();
  assert.match(roll, /Roll recovery, DC 12/);
  assert.match(roll, /3–11<\/small> Dying 3/);
  assert.match(roll, /all 2 Hero Points/);
  assert.doesNotMatch(draw({}, {}, { heroPoints: 0 }), /stabilize/);
  const held = draw({ step: "held", outcome: "failure", total: 7 });
  assert.match(held, /7 failure[\s\S]*rerollRecovery[\s\S]*stabilize[\s\S]*Take Dying 3/);
  assert.doesNotMatch(draw({ step: "held", outcome: "failure", total: 7 }, { reroll: false }), /rerollRecovery/);
  assert.match(draw({ step: "held", outcome: "failure", total: 4 }, {}, { dying: 3, dc: 13 }), /Accept death/);
  assert.match(draw({ step: "done", outcome: "success", total: 15, to: 1 }), /Dying 2 → 1\. Another check/);
  assert.match(draw({ step: "done", outcome: "criticalSuccess", total: 20, to: 0, ended: "stable" }, {}, { dying: 0, wounded: 2 }), /docker-in-stable[\s\S]*Unconscious at 0 HP, Wounded 2/);
});

test("the GM's card: whom it waits for, and a way back from a death", () => {
  const view = { own: false, gm: true };
  assert.match(draw({}, view), /Valeros is dying[\s\S]*2 Hero Points[\s\S]*Waiting for Valeros[\s\S]*data-in="remind"/);
  assert.match(draw({ step: "held", outcome: "failure", total: 7 }, view), /can still use Hero Points/);
  const dead = { step: "done", outcome: "failure", total: 4, from: 3, to: 4, ended: "dead" };
  assert.match(draw(dead, view), /Valeros has died[\s\S]*undoRecovery/);
  assert.doesNotMatch(draw(dead), /undoRecovery/);
  assert.doesNotMatch(draw({}, { name: "<img onerror=x>" }), /<img onerror/);
});
