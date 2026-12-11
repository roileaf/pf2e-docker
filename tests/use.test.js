import test from "node:test";
import assert from "node:assert/strict";
import { preparedWithExpended, drawIndex, statisticChoices } from "../scripts/foundry/use.js";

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
