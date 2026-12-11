// Where the dock's info card opens: beside the dock, so the ranges on the map above it stay in view.
import test from "node:test";
import assert from "node:assert/strict";
import { detailSpot } from "../scripts/ui/details.js";

const card = { width: 340, height: 400 };
const button = { left: 800, right: 1000, top: 700, bottom: 740, width: 200 };
const view = { right: 1600, height: 1000 };
const dock = (left, right, bottom = 990) => ({ left, right, bottom });

test("the card stands beside the dock, level with its bottom, on the side with more room", () => {
  assert.deepEqual(detailSpot(button, dock(700, 1200), card, view), { left: 352, top: 590 });
  assert.deepEqual(detailSpot(button, dock(400, 900), card, view), { left: 908, top: 590 });
});

test("it stays put from one button to the next", () => {
  const other = { ...button, left: 720, right: 780, top: 900, width: 60 };
  assert.deepEqual(detailSpot(other, dock(700, 1200), card, view), detailSpot(button, dock(700, 1200), card, view));
});

test("it never leaves the window, also with the dock at the top", () => {
  assert.equal(detailSpot(button, dock(700, 1200, 120), card, view).top, 8);
  assert.equal(detailSpot(button, dock(700, 1200, 1100), card, view).top, 592);
});

test("without room on either side it opens above the button, or below when it must", () => {
  const narrow = { right: 1100, height: 1000 };
  assert.deepEqual(detailSpot(button, dock(300, 900), card, narrow), { left: 730, top: 294 });
  assert.deepEqual(detailSpot({ ...button, top: 100, bottom: 140 }, dock(300, 900), card, narrow), { left: 730, top: 146 });
});