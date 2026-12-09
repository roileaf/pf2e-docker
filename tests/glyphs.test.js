import test from "node:test";
import assert from "node:assert/strict";
import { actionGlyph, costSpend, itemCost, spellCost } from "../scripts/domain/glyphs.js";

test("action glyphs match the PF2e font characters", () => {
  assert.equal(actionGlyph(1), "1");
  assert.equal(actionGlyph(3), "3");
  assert.equal(actionGlyph("reaction"), "R");
  assert.equal(actionGlyph("free"), "F");
  assert.equal(actionGlyph(0), "F");
  assert.equal(actionGlyph("1 to 3"), "1–3");
  assert.equal(actionGlyph({ type: "action", value: 2 }), "2");
  assert.equal(actionGlyph({ type: "reaction", value: null }), "R");
  assert.equal(actionGlyph(null), "");
  assert.equal(actionGlyph("10 minutes"), "");
});

test("item costs read the action type", () => {
  assert.deepEqual(itemCost({ system: { actionType: { value: "action" }, actions: { value: 2 } } }), { type: "action", value: 2 });
  assert.deepEqual(itemCost({ system: { actionType: { value: "reaction" } } }), { type: "reaction", value: null });
  assert.equal(itemCost({ system: { actionType: { value: "passive" } } }), null);
  assert.equal(itemCost({ system: {} }), null);
});

test("spell costs read the casting time", () => {
  assert.deepEqual(spellCost({ system: { time: { value: "2" } } }), { type: "action", value: 2 });
  assert.deepEqual(spellCost({ system: { time: { value: "1 to 3" } } }), { type: "action", value: "1 to 3" });
  assert.deepEqual(spellCost({ system: { time: { value: "reaction" } } }), { type: "reaction", value: null });
  assert.equal(spellCost({ system: { time: { value: "10 minutes" } } }), null);
});

test("costs turn into what they spend", () => {
  assert.deepEqual(costSpend({ type: "action", value: 2 }), { actions: 2, reaction: false });
  assert.deepEqual(costSpend({ type: "action", value: "1 to 3" }), { actions: 1, reaction: false });
  assert.deepEqual(costSpend({ type: "reaction" }), { actions: 0, reaction: true });
  assert.deepEqual(costSpend({ type: "free" }), { actions: 0, reaction: false });
  assert.deepEqual(costSpend(null), { actions: 0, reaction: false });
});
