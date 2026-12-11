import test from "node:test";
import assert from "node:assert/strict";
import { freshRecord, lastTurnRound, mapIndex, resolveRecord, setSpent, spend, turnBudget, turnCharge, lostActions } from "../scripts/domain/economy.js";

test("turn budget follows slowed, stunned and quickened", () => {
  assert.equal(turnBudget(), 3);
  assert.equal(turnBudget({ quickened: true }), 4);
  assert.equal(turnBudget({ slowed: 1 }), 2);
  assert.equal(turnBudget({ slowed: 1, stunned: 2 }), 1, "the larger of slowed and stunned applies");
  assert.equal(turnBudget({ stunned: 5 }), 0);
  assert.equal(turnBudget({ slowed: 1, quickened: true }), 3);
});

test("spending past the budget is recorded and reported, never refused", () => {
  const start = freshRecord({ round: 1 });
  const two = spend(start, { actions: 2 }, 3);
  assert.equal(two.over, null);
  assert.equal(two.record.spent, 2);
  assert.equal(start.spent, 0, "the record passed in is not changed");
  const four = spend(two.record, { actions: 2 }, 3);
  assert.equal(four.over, "actions");
  assert.equal(four.record.spent, 4);
});

test("a second reaction is reported", () => {
  const used = spend(freshRecord(), { reaction: true });
  assert.equal(used.over, null);
  assert.equal(used.record.reactionUsed, true);
  assert.equal(spend(used.record, { reaction: true }).over, "reaction");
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

test("the round a creature last started a turn in", () => {
  assert.equal(lastTurnRound({ round: 2, turn: 3, index: 3 }), 2, "its own turn");
  assert.equal(lastTurnRound({ round: 2, turn: 3, index: 1 }), 2, "already acted this round");
  assert.equal(lastTurnRound({ round: 2, turn: 3, index: 4 }), 1, "still to act this round");
});

test("a new turn of its own resets actions and the reaction; others' turns keep them", () => {
  const old = { round: 1, spent: 3, attacks: 2, reactionUsed: true };
  const onOwnTurn = resolveRecord(old, { inCombat: true, ownTurn: true, lastTurn: 2 });
  assert.equal(onOwnTurn.spent, 0);
  assert.equal(onOwnTurn.reactionUsed, false);
  assert.equal(onOwnTurn.round, 2);
  const beforeItsTurn = resolveRecord(old, { inCombat: true, ownTurn: false, lastTurn: 1 });
  assert.equal(beforeItsTurn.reactionUsed, true);
  const sameTurn = resolveRecord(old, { inCombat: true, ownTurn: true, lastTurn: 1 });
  assert.equal(sameTurn.spent, 3);
  assert.equal(sameTurn.attacks, 2);
});

test("the reaction comes back even when nothing was used on the turn that restored it", () => {
  const old = { round: 1, spent: 3, attacks: 1, reactionUsed: true };
  assert.equal(resolveRecord(old, { inCombat: true, ownTurn: false, lastTurn: 2 }).reactionUsed, false);
});

test("a reaction used before its first turn comes back on that turn", () => {
  const before = spend(resolveRecord(null, { inCombat: true, ownTurn: false, lastTurn: 0 }), { reaction: true }).record;
  assert.equal(resolveRecord(before, { inCombat: true, ownTurn: false, lastTurn: 0 }).reactionUsed, true);
  assert.equal(resolveRecord(before, { inCombat: true, ownTurn: true, lastTurn: 1 }).reactionUsed, false);
});

test("off its turn there is no multiple attack penalty", () => {
  const old = { round: 1, spent: 3, attacks: 2, reactionUsed: false };
  assert.equal(mapIndex(resolveRecord(old, { inCombat: true, ownTurn: false, lastTurn: 1 })), 0);
});

test("off its turn an action cost takes the reaction, once, and counts no attack", () => {
  const cost = { actions: 1, reaction: false, attack: true };
  assert.deepEqual(turnCharge(cost, { ownTurn: true, record: freshRecord() }), cost);
  assert.deepEqual(turnCharge(cost, { ownTurn: false, record: freshRecord() }), { actions: 0, reaction: true, attack: false });
  // Reactive Strike's card already took the reaction; the Strike it grants must not take it again.
  assert.deepEqual(turnCharge(cost, { ownTurn: false, record: { reactionUsed: true } }), { actions: 0, reaction: false, attack: false });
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

test("giving an action back works from past the budget, and clicking there never lowers the count", () => {
  const over = { ...freshRecord(), spent: 5 };
  assert.equal(setSpent(over, 4, 3).spent, 4);
  assert.equal(setSpent(over, 6, 3).spent, 5);
});

test("what takes actions from a turn: the larger of stunned and slowed", () => {
  assert.equal(lostActions([{ slug: "prone", value: null }]), null);
  assert.deepEqual(lostActions([{ slug: "slowed", label: "Slowed", value: 1 }, { slug: "stunned", label: "Stunned", value: 2 }]), { slug: "stunned", label: "Stunned", value: 2 });
  assert.deepEqual(lostActions([{ slug: "slowed", label: "Slowed", value: 2 }, { slug: "stunned", label: "Stunned", value: 1 }]), { slug: "slowed", label: "Slowed", value: 2 });
});
