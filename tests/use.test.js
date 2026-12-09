import test from "node:test";
import assert from "node:assert/strict";
import { preparedWithExpended } from "../scripts/foundry/use.js";

test("toggling a prepared slot keeps every slot's spell id", () => {
  const prepared = [{ id: "a", expended: false }, { id: "b", expended: false }, { id: null, expended: false }];
  const next = preparedWithExpended(prepared, 0, true);
  assert.deepEqual(next, [{ id: "a", expended: true }, { id: "b", expended: false }, { id: null, expended: false }]);
  assert.equal(prepared[0].expended, false, "the original array is not changed");
});
