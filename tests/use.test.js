import test from "node:test";
import assert from "node:assert/strict";
import { preparedWithExpended, drawIndex, statisticChoices, shieldOnExploit, afterExploit } from "../scripts/foundry/use.js";

const thaumaturge = ({ level = 5, benefit = true, shield = { itemId: "s1", raised: false } } = {}) => {
  const raised = [];
  const actor = {
    name: "Celdar", level,
    itemTypes: { feat: benefit ? [{ slug: "initiate-benefit-shield" }] : [] },
    system: { attributes: { shield }, actions: [{ auxiliaryActions: [{ action: "raise-a-shield", execute: async () => { raised.push(true); return true; } }] }] },
  };
  return { actor, raised };
};

test("the shield implement's initiate benefit raises the shield with Exploit Vulnerability, from level 5", () => {
  assert.equal(shieldOnExploit(thaumaturge().actor), true);
  assert.equal(shieldOnExploit(thaumaturge({ level: 4 }).actor), false, "PF2e adds it from level 5");
  assert.equal(shieldOnExploit(thaumaturge({ benefit: false }).actor), false);
  assert.equal(shieldOnExploit(thaumaturge({ shield: { itemId: null } }).actor), false, "no shield held");
  assert.equal(shieldOnExploit(thaumaturge({ shield: { itemId: "s1", raised: true } }).actor), false, "already up");
  assert.equal(shieldOnExploit(thaumaturge({ shield: { itemId: "s1", broken: true } }).actor), false);
});

test("after Exploit Vulnerability the shield goes up for free, unless the use was cancelled", async () => {
  const before = { game: globalThis.game, ui: globalThis.ui };
  const notes = [];
  globalThis.game = { i18n: { format: (key) => key, localize: (key) => key } };
  globalThis.ui = { notifications: { info: (text) => notes.push(text) } };
  try {
    const used = thaumaturge();
    assert.equal(await afterExploit(used.actor, "rolled"), "rolled");
    assert.equal(used.raised.length, 1, "raised through the shield's own action, which spends nothing");
    assert.equal(notes.length, 1);
    const cancelled = thaumaturge();
    assert.equal(await afterExploit(cancelled.actor, null), null);
    assert.equal(cancelled.raised.length, 0);
  } finally {
    Object.assign(globalThis, before);
  }
});

test("toggling a prepared slot keeps every slot's spell id", () => {
  const prepared = [{ id: "a", expended: false }, { id: "b", expended: false }, { id: null, expended: false }];
  const next = preparedWithExpended(prepared, 0, true);
  assert.deepEqual(next, [{ id: "a", expended: true }, { id: "b", expended: false }, { id: null, expended: false }]);
  assert.equal(prepared[0].expended, false, "the original array is not changed");
});

test("an action under a skill that a save can roll too asks which", () => {
  const before = globalThis.game;
  const action = (statistic) => ({ statistic, use() {} });
  globalThis.game = { i18n: { localize: (key) => key }, pf2e: { actions: new Map([
    ["grab-an-edge", action(["reflex", "acrobatics"])],
    ["escape", action(["unarmed", "acrobatics", "athletics"])],
    ["balance", action("acrobatics")],
  ]) } };
  const actor = { skills: { acrobatics: { label: "Acrobatics", mod: 10 }, athletics: { label: "Athletics", mod: 4 } }, saves: { reflex: { label: "Reflex", mod: 12 } } };
  try {
    assert.deepEqual(statisticChoices(actor, "grab-an-edge", "acrobatics").map((c) => [c.value, c.label]), [["reflex", "Reflex +12"], ["acrobatics", "Acrobatics +10"]]);
    assert.equal(statisticChoices(actor, "escape", "acrobatics"), null, "the skill it is listed under is the choice");
    assert.equal(statisticChoices(actor, "balance", "acrobatics"), null);
    assert.equal(statisticChoices(actor, "escape").length, 3, "without a skill it still asks");
  } finally {
    globalThis.game = before;
  }
});

test("a weapon that isn't in hand is drawn instead of swung", () => {
  const strike = { ready: false, auxiliaryActions: [{ annotation: "pick-up" }, { annotation: "draw" }] };
  assert.equal(drawIndex(strike), 1);
  assert.equal(drawIndex({ ...strike, ready: true }), -1);
  assert.equal(drawIndex({ ready: false }), -1);
});

test("a two-handed weapon is drawn, picked up or gripped in both hands", () => {
  const item = { system: { usage: { hands: 2 } } };
  const aux = (annotation, hands) => ({ annotation, hands });
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("draw", 1), aux("draw", 2)] }), 1);
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("pick-up", 1), aux("pick-up", 2)] }), 1, "lying on the ground");
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("retrieve", 1)] }), 0, "a container only hands it over in one hand");
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("sheathe", 0), aux("grip", 2), aux("drop", 0)] }), 1, "held in one hand");
});

test("a one-handed weapon is taken in one hand, and letting go is never drawing", () => {
  const item = { system: { usage: { hands: 1 } } };
  const aux = (annotation, hands) => ({ annotation, hands });
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("draw", 1), aux("draw", 2)] }), 0);
  assert.equal(drawIndex({ item, ready: false, auxiliaryActions: [aux("sheathe", 0), aux("drop", 0)] }), -1);
});
