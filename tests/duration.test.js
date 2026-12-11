// How long an effect lasts, short enough for its icon.
import test from "node:test";
import assert from "node:assert/strict";
import { timeLeft } from "../scripts/domain/duration.js";

test("in a fight the last minute counts in rounds, outside one in minutes", () => {
  assert.deepEqual(timeLeft(18, true), { n: 3, unit: "Round", last: false });
  assert.deepEqual(timeLeft(60, true), { n: 10, unit: "Round", last: false });
  assert.deepEqual(timeLeft(60, false), { n: 1, unit: "Minute", last: false });
});

test("the last round stands out, also when it is nearly over", () => {
  assert.deepEqual(timeLeft(6, true), { n: 1, unit: "Round", last: true });
  assert.deepEqual(timeLeft(0, true), { n: 1, unit: "Round", last: true });
});

test("longer times use the largest unit that fits", () => {
  assert.deepEqual([90, 3600, 8 * 3600 - 6, 3 * 86400].map((s) => [timeLeft(s, true).n, timeLeft(s, true).unit]), [[2, "Minute"], [1, "Hour"], [8, "Hour"], [3, "Day"]]);
});

test("no number for what doesn't run out by itself", () => {
  for (const value of [Infinity, null, undefined]) assert.equal(timeLeft(value, true), null);
});
