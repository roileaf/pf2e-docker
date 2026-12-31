// Cards wait for the 3D dice: nothing tells a result while it is still rolling on the screen.
import test from "node:test";
import assert from "node:assert/strict";
import { holdBack, toldBy } from "../scripts/domain/dice.js";

let on = true;
const messages = new Map();
globalThis.game = { settings: { get: (_scope, key) => (key === "cardsWait" ? on : null) }, messages };
const { flyingRoll, isFlying, noteDice } = await import("../scripts/foundry/dice.js");

const entry = (key, message, more = {}) => ({ key, card: { id: key, message }, rows: [], html: `<b>${key} result</b>`, settled: true, ...more });
const hold = (entries, up, drawn = new Map()) => holdBack(entries, { tells: toldBy, flying: ({ id }) => up.includes(id), drawn });

test("a new card about a roll in the air stays away, the others don't", () => {
  assert.deepEqual(hold([entry("hit", { id: "m1" }), entry("old", { id: "m2" })], ["m1"]).map(({ key }) => key), ["old"]);
});

test("one on screen stays as it was, and says it is rolling", () => {
  const rows = [{ actor: "a", save: { message: { id: "save" } } }];
  const drawn = new Map([["fireball", { html: "<b>Roll Reflex</b>", settled: false }]]);
  const [held] = hold([entry("fireball", { id: "spell" }, { rows })], ["save"], drawn);
  assert.deepEqual([held.html, held.settled, held.rolling], ["<b>Roll Reflex</b>", false, true]);
  const [landed] = hold([entry("fireball", { id: "spell" }, { rows })], [], drawn);
  assert.deepEqual([landed.html, landed.rolling], ["<b>fireball result</b>", undefined]);
});

test("a card waits for its damage, and for what else it says it tells", () => {
  const told = { ...entry("one", { id: "m" }, { tells: [null, undefined, { id: "flat" }] }), card: { id: "one", message: { id: "m" }, damage: { message: { id: "damage" } } } };
  for (const id of ["m", "damage", "flat"]) assert.deepEqual(hold([told], [id]), [], id);
  assert.equal(hold([told], ["other"]).length, 1);
});

const thrown = () => {
  let land;
  const done = new Promise((resolve) => (land = resolve));
  game.dice3d = { waitFor3DAnimationByMessageID(id) { assert.ok(id && this === game.dice3d); return done; } };
  return land;
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("a roll flies until its dice land, and the cards are drawn then", async () => {
  const land = thrown();
  const actor = {};
  const message = { id: "roll", rolls: [{ total: 17 }], actor };
  messages.set("roll", message);
  let drawn = 0;
  noteDice(message, () => drawn++);
  await settle();
  assert.deepEqual([isFlying(message), isFlying("roll"), drawn], [true, true, 0]);
  assert.deepEqual([flyingRoll(actor, 17), flyingRoll(actor, 18), flyingRoll({}, 17)], ["roll", null, null]);
  land(true);
  await settle();
  assert.deepEqual([isFlying(message), drawn], [false, 1]);
});

test("nothing is waited for with the setting off, without 3D dice, or without a roll", () => {
  thrown();
  on = false;
  noteDice({ id: "off", rolls: [{}] }, () => {});
  on = true;
  noteDice({ id: "words", rolls: [] }, () => {});
  delete game.dice3d;
  noteDice({ id: "plain", rolls: [{}] }, () => {});
  for (const id of ["off", "words", "plain"]) assert.equal(isFlying(id), false, id);
});
