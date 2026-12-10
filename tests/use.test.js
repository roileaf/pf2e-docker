import test from "node:test";
import assert from "node:assert/strict";
import { preparedWithExpended, drawIndex } from "../scripts/foundry/use.js";

test("toggling a prepared slot keeps every slot's spell id", () => {
  const prepared = [{ id: "a", expended: false }, { id: "b", expended: false }, { id: null, expended: false }];
  const next = preparedWithExpended(prepared, 0, true);
  assert.deepEqual(next, [{ id: "a", expended: true }, { id: "b", expended: false }, { id: null, expended: false }]);
  assert.equal(prepared[0].expended, false, "the original array is not changed");
});

test("a weapon that isn't in hand is drawn instead of swung", () => {
  const strike = { ready: false, auxiliaryActions: [{ annotation: "pick-up" }, { annotation: "draw" }] };
  assert.equal(drawIndex(strike), 1);
  assert.equal(drawIndex({ ...strike, ready: true }), -1);
  assert.equal(drawIndex({ ready: false }), -1);
});
