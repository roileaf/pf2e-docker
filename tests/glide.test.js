// The tracker's cards glide to their new places on a redraw instead of jumping.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SETTLE, glide, keysOf, measure, moves, turnMotion } from "../scripts/ui/glide.js";

const at = (left, top = 0) => ({ left, top });

test("a new turn: the rest slide up, the one that finished fades in at the back, the round line slides too", () => {
  const before = new Map([["a", at(0)], ["b", at(70)], ["c", at(140)], ["wrap", at(210)]]);
  const after = new Map([["b", at(0)], ["c", at(70)], ["wrap", at(140)], ["a", at(180)]]);
  assert.deepEqual(moves(before, after, { leaving: "a" }), [
    { key: "b", kind: "slide", dx: 70, dy: 0 },
    { key: "c", kind: "slide", dx: 70, dy: 0 },
    { key: "wrap", kind: "slide", dx: 70, dy: 0 },
    { key: "a", kind: "enter" },
  ]);
});

test("a redraw that moves nothing plays nothing; a creature new to the fight fades in", () => {
  const before = new Map([["a", at(0)], ["b", at(70)]]);
  assert.deepEqual(moves(before, new Map([["a", at(0)], ["b", at(70.4)]])), []);
  assert.deepEqual(moves(before, new Map([["a", at(0)], ["b", at(70)], ["n", at(140)]])), [{ key: "n", kind: "enter" }]);
});

const card = (key, left, played) => ({
  dataset: key === "wrap" ? {} : { combatant: key },
  classList: { contains: (c) => key === "wrap" && c === "docker-rb-wrap" },
  getBoundingClientRect: () => at(left),
  animate: (frames, options) => played.push({ key, frames, options }),
});

test("plays on the list: slides start from the old place, nothing when the system asks for less motion", () => {
  const played = [];
  const list = { children: [card("b", 0, played), card("wrap", 70, played), card("a", 120, played)] };
  const before = new Map([["a", at(0)], ["b", at(70)], ["wrap", at(140)]]);
  globalThis.matchMedia = () => ({ matches: false });
  glide(list, before, { leaving: "a" });
  assert.equal(played.length, 3);
  assert.equal(played[0].frames[0].transform, "translate(70px, 0px)");
  assert.equal(played[2].frames[0].opacity, 0);
  assert.ok(played[2].options.delay > 0, "in after the others made room");
  played.length = 0;
  globalThis.matchMedia = () => ({ matches: true });
  glide(list, before, { leaving: "a" });
  assert.equal(played.length, 0);
  delete globalThis.matchMedia;
  assert.equal(measure(list).get("wrap").left, 70);
});

test("the ribbon measures before its redraw, then lets turnMotion decide what plays", () => {
  const src = readFileSync(new URL("../scripts/ui/ribbon.js", import.meta.url), "utf8");
  assert.match(src, /const where = measure\(before\);\s+super\.replace\(result, content\);/);
  assert.match(src, /turnMotion\(was, keysOf\(list\)/);
  assert.match(src, /if \(motion\.play\) glide\(list, where, \{ leaving: motion\.leaving, elapsed: motion\.elapsed \}\)/);
});

test("next turn: the one that acted goes to the back and fades in there; the new one lights up", () => {
  const m = turnMotion(["a", "b", "wrap", "c"], ["b", "wrap", "c", "a"], { from: "a", to: "b", at: 1000 });
  assert.deepEqual(m, { play: true, arrive: true, leaving: "a", elapsed: 0, turn: { acting: "b", leaving: "a", at: 1000 } });
});

test("previous turn: nothing goes to the back, everything just slides", () => {
  const m = turnMotion(["b", "c", "a"], ["a", "b", "c"], { from: "b", to: "a", at: 1000 });
  assert.equal(m.leaving, null);
  assert.equal(m.play, true);
  assert.equal(m.arrive, true);
});

test("a redraw soon after a turn change carries the motion on; later ones only play when a card moved", () => {
  const recent = { acting: "b", leaving: "a", at: 1000 };
  const soon = turnMotion(["b", "c", "a"], ["b", "c", "a"], { from: "b", to: "b", recent, at: 1300 });
  assert.deepEqual(soon, { play: true, arrive: true, leaving: "a", elapsed: 300, turn: recent });
  const later = turnMotion(["b", "c", "a"], ["b", "c", "a"], { from: "b", to: "b", recent, at: 1000 + SETTLE + 1 });
  assert.deepEqual([later.play, later.arrive, later.leaving], [false, false, null], "an HP change measures nothing");
  const moved = turnMotion(["b", "c", "a"], ["b", "a", "c"], { from: "b", to: "b", recent, at: 5000 });
  assert.equal(moved.play, true, "a delay or a drag still glides");
  assert.deepEqual(keysOf({ children: [{ dataset: { combatant: "x" }, classList: { contains: () => false } }, { dataset: {}, classList: { contains: (k) => k === "docker-rb-wrap" } }] }), ["x", "wrap"]);
});

test("a fade picked up mid-way starts where it was", () => {
  const played = [];
  const el = { dataset: { combatant: "a" }, classList: { contains: () => false }, getBoundingClientRect: () => at(100), animate: () => { const anim = { currentTime: 0 }; played.push(anim); return anim; } };
  globalThis.matchMedia = () => ({ matches: false });
  glide({ children: [el] }, new Map([["a", at(0)]]), { leaving: "a", elapsed: 250 });
  delete globalThis.matchMedia;
  assert.equal(played[0].currentTime, 250);
});
