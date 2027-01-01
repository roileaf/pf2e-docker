import assert from "node:assert/strict";
import { test } from "node:test";
import { draw, getsTo, pool, shookOff } from "../scripts/domain/confused.js";

const seen = [{ id: "a", far: 5 }, { id: "b", far: 10 }, { id: "c", far: 60 }];
const ids = ({ from }) => from.map(({ id }) => id);

test("chance picks from those in reach, then in range, then all in sight", () => {
  assert.deepEqual(ids(pool(seen, { reach: 10, range: 100 })), ["a", "b"]);
  assert.deepEqual(ids(pool(seen.slice(2), { reach: 10, range: 100 })), ["c"]);
  const far = pool(seen.slice(2), { reach: 10 });
  assert.deepEqual([ids(far), far.moves], [["c"], true]);
  assert.deepEqual(pool([], { reach: 5 }), { from: [], moves: false });
});

test("everyone is as likely, and picking again takes another", () => {
  assert.deepEqual([0, 0.34, 0.67, 0.999].map((chance) => draw(["a", "b", "c"], chance)), ["a", "b", "c", "c"]);
  assert.equal(draw(["a", "b"], 0, "a"), "b");
  assert.equal(draw(["a"], 0.5, "a"), "a");
  assert.equal(draw([], 0.5), null);
});

test("only Strikes that get there are offered, the best first", () => {
  const ways = [{ id: "fist", reach: 5, range: 0, bonus: 8 }, { id: "sword", reach: 5, range: 0, bonus: 12 }, { id: "bow", reach: 0, range: 600, bonus: 10 }];
  assert.deepEqual(getsTo(ways, 5).map(({ id }) => id), ["sword", "bow", "fist"]);
  assert.deepEqual(getsTo(ways, 30).map(({ id }) => id), ["bow"]);
});

test("the flat check ends it on a success", () => {
  assert.deepEqual(["criticalSuccess", "success", "failure", "criticalFailure"].map(shookOff), [true, true, false, false]);
});
