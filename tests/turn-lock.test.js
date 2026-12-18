// Not your turn: in a running encounter a player moves a token only on its turn, or on its master's.
import test from "node:test";
import assert from "node:assert/strict";
import { mayMove } from "../scripts/domain/turn-lock.js";

const fighter = { combatantId: "c-fighter", actorId: "Actor.fighter" };
const summoner = { combatantId: "c-summoner", actorId: "Actor.summoner" };
const eidolon = { combatantId: null, actorId: "Actor.eidolon", masterId: "Actor.summoner", shares: true };
const cat = { combatantId: null, actorId: "Actor.cat", masterId: "Actor.summoner" };
const goblin = { combatantId: "c-goblin", actorId: "Actor.goblin" };
const base = { enabled: true, isGM: false, started: true, inCombat: ["Actor.fighter", "Actor.summoner", "Actor.goblin"] };

test("a player's token moves on its own turn and not on another's", () => {
  assert.equal(mayMove({ ...base, token: fighter, current: fighter }), true);
  assert.equal(mayMove({ ...base, token: fighter, current: goblin }), false);
  assert.equal(mayMove({ ...base, token: fighter, current: summoner }), false);
});

test("the GM, a switched-off setting and an encounter not yet started never block", () => {
  assert.equal(mayMove({ ...base, isGM: true, token: fighter, current: goblin }), true);
  assert.equal(mayMove({ ...base, enabled: false, token: fighter, current: goblin }), true);
  assert.equal(mayMove({ ...base, started: false, token: fighter, current: goblin }), true);
  assert.equal(mayMove({ ...base, token: fighter, current: null }), true);
});

test("a token with no part in the encounter moves freely", () => {
  const scout = { combatantId: null, actorId: "Actor.scout" };
  assert.equal(mayMove({ ...base, token: scout, current: goblin }), true);
  // A familiar whose master isn't fighting.
  const stray = { combatantId: null, actorId: "Actor.owl", masterId: "Actor.nobody" };
  assert.equal(mayMove({ ...base, token: stray, current: goblin }), true);
});

test("an eidolon, familiar or minion moves on its master's turn", () => {
  for (const token of [eidolon, cat]) {
    assert.equal(mayMove({ ...base, token, current: summoner }), true);
    assert.equal(mayMove({ ...base, token, current: goblin }), false);
    assert.equal(mayMove({ ...base, token, current: fighter }), false);
  }
});

test("a companion with a turn of its own moves on it, and on its master's", () => {
  const wolf = { combatantId: "c-wolf", actorId: "Actor.wolf", masterId: "Actor.summoner" };
  const inCombat = [...base.inCombat, "Actor.wolf"];
  assert.equal(mayMove({ ...base, inCombat, token: wolf, current: wolf }), true);
  assert.equal(mayMove({ ...base, inCombat, token: wolf, current: summoner }), true);
  assert.equal(mayMove({ ...base, inCombat, token: wolf, current: goblin }), false);
  // A minion's own turn isn't its master's.
  assert.equal(mayMove({ ...base, inCombat, token: summoner, current: wolf }), false);
});

test("a summoner moves on the eidolon's turn too: they share it", () => {
  const ownTurn = { ...eidolon, combatantId: "c-eidolon" };
  const inCombat = [...base.inCombat, "Actor.eidolon"];
  assert.equal(mayMove({ ...base, inCombat, token: summoner, current: ownTurn }), true);
  assert.equal(mayMove({ ...base, inCombat, token: ownTurn, current: summoner }), true);
});

test("two tokens of one creature: only the one whose turn it is moves", () => {
  const other = { ...goblin, combatantId: "c-goblin-2" };
  assert.equal(mayMove({ ...base, token: other, current: goblin }), false);
});

test("the modes: off lets every move through, warn lets it through and tells, block stops it", async () => {
  const { moveVerdict } = await import("../scripts/domain/turn-lock.js");
  const outOfTurn = { ...base, token: fighter, current: goblin };
  assert.equal(moveVerdict({ ...outOfTurn, mode: "off" }), "allow");
  assert.equal(moveVerdict({ ...outOfTurn, mode: "warn" }), "warn");
  assert.equal(moveVerdict({ ...outOfTurn, mode: "block" }), "block");
  for (const mode of ["warn", "block"]) {
    assert.equal(moveVerdict({ ...base, mode, token: fighter, current: fighter }), "allow");
    assert.equal(moveVerdict({ ...outOfTurn, mode, isGM: true }), "allow");
    assert.equal(moveVerdict({ ...outOfTurn, mode, started: false }), "allow");
  }
});

test("a world that had the old switch on blocks; anything unknown is off", async () => {
  const { moveLockMode } = await import("../scripts/domain/turn-lock.js");
  assert.equal(moveLockMode(true), "block");
  assert.equal(moveLockMode("true"), "block");
  assert.equal(moveLockMode(false), "off");
  assert.equal(moveLockMode(undefined), "off");
  assert.equal(moveLockMode("bogus"), "off");
  assert.equal(moveLockMode("warn"), "warn");
});

test("the GM's toggle steps off, warn, block and round again", async () => {
  const { nextMoveLock } = await import("../scripts/domain/turn-lock.js");
  assert.deepEqual(["off", "warn", "block"].map(nextMoveLock), ["warn", "block", "off"]);
  assert.equal(nextMoveLock(true), "off");
});
