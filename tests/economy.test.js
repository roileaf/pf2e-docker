import test from "node:test";
import assert from "node:assert/strict";
import { freshRecord, mapIndex, resolveRecord, setSpent, spend, turnBudget } from "../scripts/domain/economy.js";

test("turn budget follows slowed, stunned and quickened", () => {
  assert.equal(turnBudget(), 3);
  assert.equal(turnBudget({ quickened: true }), 4);
  assert.equal(turnBudget({ slowed: 1 }), 2);
  assert.equal(turnBudget({ slowed: 1, stunned: 2 }), 1, "the larger of slowed and stunned applies");
  assert.equal(turnBudget({ stunned: 5 }), 0);
  assert.equal(turnBudget({ slowed: 1, quickened: true }), 3);
});

test("spending refuses what the turn can't pay and leaves the record alone", () => {
  const start = freshRecord({ round: 1, turn: 0 });
  const two = spend(start, { actions: 2 }, 3);
  assert.equal(two.ok, true);
  assert.equal(two.record.spent, 2);
  assert.equal(start.spent, 0);
  const tooMuch = spend(two.record, { actions: 2 }, 3);
  assert.equal(tooMuch.ok, false);
  assert.equal(tooMuch.reason, "actions");
  assert.equal(tooMuch.record, two.record);
});

test("the reaction can be spent once", () => {
  const used = spend(freshRecord(), { reaction: true }).record;
  assert.equal(used.reactionUsed, true);
  assert.deepEqual(spend(used, { reaction: true }).reason, "reaction");
});

test("attacks move the multiple attack penalty and cap at the third step", () => {
  let record = freshRecord();
  assert.equal(mapIndex(record), 0);
  record = spend(record, { actions: 1, attack: true }).record;
  assert.equal(mapIndex(record), 1);
  record = spend(record, { actions: 1, attack: true }).record;
  record = spend(record, { actions: 1, attack: true }).record;
  assert.equal(mapIndex(record), 2);
});

test("a new turn of its own resets actions and the reaction; others' turns keep them", () => {
  const old = { round: 1, turn: 2, spent: 3, attacks: 2, reactionUsed: true, reactionRound: null };
  const onOwnTurn = resolveRecord(old, { inCombat: true, ownTurn: true, round: 2, turn: 2 });
  assert.equal(onOwnTurn.spent, 0);
  assert.equal(onOwnTurn.reactionUsed, false);
  assert.equal(onOwnTurn.round, 2);
  const otherTurn = resolveRecord(old, { inCombat: true, ownTurn: false, round: 2, turn: 0 });
  assert.equal(otherTurn.reactionUsed, true);
  const sameTurn = resolveRecord(old, { inCombat: true, ownTurn: true, round: 1, turn: 2 });
  assert.equal(sameTurn.spent, 3);
});

test("out of combat the stored record is kept", () => {
  const record = { ...freshRecord(), spent: 1 };
  assert.equal(resolveRecord(record, { inCombat: false }).spent, 1);
  assert.equal(resolveRecord(undefined, { inCombat: false }).spent, 0);
});

test("setting spent clamps to the budget", () => {
  assert.equal(setSpent(freshRecord(), 5, 3).spent, 3);
  assert.equal(setSpent(freshRecord(), -1, 3).spent, 0);
});
