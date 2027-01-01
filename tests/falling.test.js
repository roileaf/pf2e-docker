import assert from "node:assert/strict";
import { test } from "node:test";
import { SAVES, SOFTENS, catFall, dropsAtEnd, fallOf, feetOf, mustFly } from "../scripts/domain/falling.js";

test("a fall does half its feet in damage, and whoever is hurt lands prone", () => {
  assert.deepEqual(fallOf({ feet: 30 }), { feet: 30, damage: 15, prone: true, holds: false });
  assert.deepEqual(fallOf({ feet: 15 }), { feet: 15, damage: 7, prone: true, holds: false });
});

test("5 feet or less do nothing, and no fall counts for more than 1,500", () => {
  assert.deepEqual(fallOf({ feet: 5 }), { feet: 5, damage: 0, prone: false, holds: false });
  assert.equal(fallOf({ feet: 9000 }).damage, 750);
  assert.equal(feetOf(-10), 0);
  assert.equal(feetOf(33), 35);
});

test("water or snow makes it 20 feet shorter", () => {
  assert.equal(fallOf({ feet: 30, soft: true }).damage, 5);
  assert.equal(fallOf({ feet: 20, soft: true }).damage, 0);
});

test("grabbing the edge shortens it and nobody lands", () => {
  assert.deepEqual(fallOf({ feet: 30, check: { slug: "grab-an-edge", outcome: "success" } }), { feet: 10, damage: 5, prone: false, holds: true });
  assert.equal(fallOf({ feet: 30, check: { slug: "grab-an-edge", outcome: "criticalSuccess" } }).damage, 0);
  assert.deepEqual(fallOf({ feet: 30, check: { slug: "grab-an-edge", outcome: "failure" } }), { feet: 30, damage: 15, prone: true, holds: false });
});

test("arresting the fall takes all of its damage away", () => {
  assert.deepEqual(fallOf({ feet: 60, check: { slug: "arrest-a-fall", outcome: "success" } }), { feet: 60, damage: 0, prone: false, holds: false });
  assert.equal(fallOf({ feet: 60, check: { slug: "arrest-a-fall", outcome: "criticalFailure" } }).damage, 30);
});

test("Cat Fall takes off more with a better rank", () => {
  assert.equal(catFall(false, 4), 0);
  assert.deepEqual([0, 1, 2, 3].map((rank) => catFall(true, rank)), [10, 10, 25, 50]);
  assert.equal(fallOf({ feet: 500, helps: [{ less: catFall(true, 4) }] }).damage, 0);
});

test("what a creature has softens the fall: shorter, half, none, or on its feet", () => {
  const fall = (...helps) => fallOf({ feet: 60, helps });
  assert.equal(fall(SOFTENS["leaf-leshy"]).damage, 0);
  assert.equal(fall(SOFTENS["gliding-membranes-lesser"]).damage, 17);
  assert.deepEqual([fall(SOFTENS["land-on-your-feet"]).damage, fall(SOFTENS["land-on-your-feet"]).prone], [15, false]);
  assert.equal(fall(SOFTENS["wind-pillow"], SOFTENS.plumekith).damage, 12);
  // Low gravity: nothing for the first 10 feet, then a quarter. High gravity: all of it.
  assert.equal(fall(SOFTENS["spell-effect-variable-gravity-low-gravity"]).damage, 12);
  assert.equal(fall(SOFTENS["spell-effect-variable-gravity-high-gravity"]).damage, 60);
  assert.equal(fall(SAVES["gentle-landing"]).damage, 0);
  assert.deepEqual([fall(SAVES["impressive-landing"]).damage, fall(SAVES["impressive-landing"]).prone], [25, false]);
});

test("a flyer is told late in its turn, unless it flew or something holds it up", () => {
  const up = { up: 30, height: 30, flies: true, flew: false, left: 1 };
  assert.equal(mustFly(up), true);
  assert.equal(mustFly({ ...up, left: 2 }), false);
  assert.equal(mustFly({ ...up, left: null }), true);
  assert.equal(mustFly({ ...up, flew: true }), false);
  assert.equal(mustFly({ ...up, held: 30 }), false);
  assert.equal(mustFly({ ...up, held: 20 }), true);
  assert.equal(mustFly({ ...up, flies: false }), false);
  assert.equal(mustFly({ ...up, up: 0 }), false);
  assert.equal(dropsAtEnd({ ...up, left: 3 }), true);
});
