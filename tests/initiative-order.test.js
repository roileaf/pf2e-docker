// The GM drags a creature to a new place in the tracker: its initiative changes so the order matches, as in PF2e's own tracker.
import test from "node:test";
import assert from "node:assert/strict";
import { reorderInitiative, turnOrder } from "../scripts/domain/initiative.js";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { ribbonHtml } = await import("../scripts/ui/ribbon.js");

const c = (id, initiative, priority = null) => ({ id, initiative, priority });
const byId = (updates) => Object.fromEntries(updates.map((u) => [u.id, [u.value, u.overridePriority]]));

test("moved to the top: one above the one it passed", () => {
  const u = byId(reorderInitiative([c("d", 12), c("a", 20), c("b", 15), c("c", 12)], "d"));
  assert.equal(u.d[0], 21);
  assert.deepEqual([u.a[0], u.b[0], u.c[0]], [20, 15, 12], "the others keep theirs");
});

test("moved to the bottom: one below the last", () => {
  const u = byId(reorderInitiative([c("b", 15), c("c", 12), c("a", 20)], "a"));
  assert.equal(u.a[0], 11);
});

test("moved between two: ties with the one below and goes first among the tied", () => {
  const u = byId(reorderInitiative([c("a", 20), c("d", 5), c("b", 15), c("c", 12)], "d"));
  assert.deepEqual(u.d, [15, 0]);
  assert.deepEqual(u.b, [15, 1]);
  assert.deepEqual(u.a, [20, null], "others keep their own tie order");
});

test("among tied creatures, the order dropped is the order kept", () => {
  const u = byId(reorderInitiative([c("a", 10, 0), c("c", 10, 2), c("b", 10, 1)], "c"));
  assert.deepEqual([u.a, u.c, u.b], [[10, 0], [10, 1], [10, 2]]);
});

test("creatures with no initiative don't move, and aren't counted as neighbours", () => {
  assert.equal(reorderInitiative([c("x", null), c("a", 20)], "x"), null);
  const u = byId(reorderInitiative([c("b", 15), c("x", null), c("a", 20)], "a"));
  assert.equal(u.a[0], 14, "last of those rolled");
  assert.equal(u.x, undefined);
});

test("dropped where it was: nothing to change", () => {
  assert.equal(reorderInitiative([c("a", 20), c("b", 15)], "b", ["a", "b"]), null);
  assert.equal(reorderInitiative([c("a", 20), c("x", null), c("b", 15)], "b", ["a", "b", "x"]), null, "unrolled ones aside");
});

test("the tracker starts at the creature acting now: back to turn order", () => {
  // Shown: c d | a b (the line marks the next round).
  assert.deepEqual(turnOrder(["c", "d", "a", "b"], 2), ["a", "b", "c", "d"]);
  assert.deepEqual(turnOrder(["a", "b", "c"], -1), ["a", "b", "c"]);
});

const view = (isGM) => ({ started: false, round: 0, isGM, entries: [
  { id: "a", name: "A", img: "a.webp", initiative: 20, conditions: [], alliance: "party", npc: false },
  { id: "x", name: "X", img: "x.webp", initiative: null, needsRoll: true, conditions: [], alliance: "opposition", npc: true },
] });

test("only the GM can drag, and only creatures with an initiative", () => {
  const gm = ribbonHtml(view(true));
  assert.match(gm, /data-combatant="a"[^>]*data-movable/);
  assert.doesNotMatch(gm, /data-combatant="x"[^>]*data-movable/);
  assert.doesNotMatch(ribbonHtml(view(false)), /data-movable/);
});
