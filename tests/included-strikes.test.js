// Twin Takedown, Flurry of Blows, Sudden Charge, Power Attack: the action pays for the Strikes, Strides and Steps it
// makes, so making them right after costs no more actions. Strikes still count toward the multiple attack penalty.
import test from "node:test";
import assert from "node:assert/strict";
import { coverUse, includedActions } from "../scripts/domain/economy.js";

test("what an action's text says it includes", () => {
  assert.deepEqual(includedActions("<p>Make two Strikes against your hunted prey, one with each of the required weapons.</p>"), { strike: 2 }, "Twin Takedown");
  assert.deepEqual(includedActions("<p>Make two unarmed Strikes. If both hit the same creature, combine their damage.</p>"), { strike: 2 }, "Flurry of Blows");
  assert.deepEqual(includedActions("<p>You lash out at your foe with both weapons. Make two Strikes, one with each of your two melee weapons.</p>"), { strike: 2 }, "Double Slice");
  assert.deepEqual(includedActions("<p>You unleash a particularly powerful attack. Make a melee Strike.</p>"), { strike: 1 }, "Power Attack");
  assert.deepEqual(includedActions("<p>With a quick sprint, you dash up to your foe and swing. Stride twice. If you end your movement within melee reach of at least one enemy, you can make a melee Strike against that enemy.</p>"), { strike: 1, stride: 2 }, "Sudden Charge");
  assert.deepEqual(includedActions("<p>You Step, then make a Strike.</p>"), { strike: 1, step: 1 });
  assert.deepEqual(includedActions("<p>You Stride up to your Speed.</p>"), { stride: 1 });
  assert.deepEqual(includedActions("<p>You Strike twice with your <em>fist</em>.</p>"), { strike: 2 });
  assert.deepEqual(includedActions("<p>Make three ranged Strikes.</p>"), { strike: 3 });
  assert.deepEqual(includedActions("<p>You raise your shield.</p>"), {});
  assert.deepEqual(includedActions(null), {});
});

test("a Strike the action paid for costs no action but still counts as an attack", () => {
  const record = { round: 1, spent: 1, attacks: 0, reactionUsed: false, covered: { strike: 2 } };
  const first = coverUse(record, "strike", { actions: 1, reaction: false, attack: true });
  assert.deepEqual(first.charge, { actions: 0, reaction: false, attack: true });
  const second = coverUse(first.record, "strike", { actions: 1, reaction: false, attack: true });
  assert.equal(second.charge.actions, 0);
  assert.equal(coverUse(second.record, "strike", { actions: 1, reaction: false, attack: true }).charge.actions, 1, "the third Strike is a new action");
});

test("Sudden Charge: two Strides and a Strike, in any order, all paid for; something else ends it", () => {
  let record = { round: 1, spent: 2, attacks: 0, reactionUsed: false, covered: { stride: 2, strike: 1 } };
  for (const kind of ["stride", "strike", "stride"]) {
    const used = coverUse(record, kind, { actions: 1, reaction: false, attack: kind === "strike" });
    assert.equal(used.charge.actions, 0, kind);
    record = used.record;
  }
  const again = { ...record, covered: { stride: 1, strike: 1 } };
  const other = coverUse(again, null, { actions: 1, reaction: false, attack: false });
  assert.equal(other.charge.actions, 1);
  assert.deepEqual(other.record.covered, {}, "another action ends what was left");
});

test("with nothing paid for, a use costs as usual", () => {
  const record = { round: 1, spent: 0, attacks: 0, reactionUsed: false };
  assert.deepEqual(coverUse(record, "strike", { actions: 1, reaction: false, attack: true }).charge, { actions: 1, reaction: false, attack: true });
});
