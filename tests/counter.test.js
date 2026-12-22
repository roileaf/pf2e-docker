import { test } from "node:test";
import assert from "node:assert/strict";
import { counterDefault, counterNumbers, counterOutcomes, counterReach, counterScope, counterSlots, rankOfLevel } from "../scripts/domain/counter.js";

const fireball = { slug: "fireball", rank: 3 };
const spell = (slug, rank, slot = 0, expended = false) => ({ id: slug, slug, name: slug, img: "", rank, slot, expended });
const sorcerer = { id: "s", name: "Sorcerer", prepared: false, slots: [{ rank: 1, left: 4 }, { rank: 3, left: 2 }, { rank: 4, left: 1 }, { rank: 5, left: 0 }], spells: [spell("fear", 1), spell("fireball", 3), spell("fireball", 4), spell("fireball", 5)] };
const wizard = { id: "w", name: "Wizard", prepared: true, slots: [], spells: [spell("shield", 0), spell("fear", 1), spell("fireball", 3, 0, true), spell("fireball", 3, 1), spell("fly", 4)] };
const ranks = (slots) => slots.map((s) => s.rank);

test("how high each degree reaches", () => {
  assert.deepEqual([0, 1, 2, 3].map((degree) => counterReach(4, degree)), [-1, 3, 5, 7]);
  assert.deepEqual(counterOutcomes(4, 3).map((o) => o.countered), [false, true, true, true], "a failure still counters a lower rank");
  assert.deepEqual(counterOutcomes(3, 3).map((o) => o.countered), [false, false, true, true]);
  assert.deepEqual(counterOutcomes(3, 6).map((o) => o.countered), [false, false, false, true]);
  assert.deepEqual(counterOutcomes(3, 7).map((o) => o.countered), [false, false, false, false]);
});

test("an impossible spell counts one degree lower", () => {
  assert.deepEqual(counterOutcomes(3, 3, { worse: true }).map((o) => [o.counts, o.countered]), [[0, false], [0, false], [1, false], [2, true]]);
});

test("a spontaneous caster spends a slot that can cast the same spell", () => {
  assert.deepEqual(ranks(counterSlots([sorcerer], fireball)), [3, 4], "not rank 1, not the empty rank 5");
  assert.deepEqual(ranks(counterSlots([sorcerer], { slug: "slow", rank: 3 })), []);
  assert.deepEqual(ranks(counterSlots([sorcerer], { slug: "slow", rank: 4 }, { atLeast: true })), [4]);
  assert.deepEqual(ranks(counterSlots([sorcerer], { slug: "slow", rank: 4 }, { any: true })), [1, 3, 4]);
});

test("a prepared caster spends the prepared spell itself, never a cantrip or a spent one", () => {
  assert.deepEqual(counterSlots([wizard], fireball).map((s) => [s.name, s.rank, s.slot]), [["fireball", 3, 1]]);
  assert.deepEqual(counterSlots([wizard], fireball, { atLeast: true }).map((s) => s.name), ["fireball", "fly"]);
  assert.deepEqual(counterSlots([wizard], fireball, { any: true }).map((s) => s.name), ["fear", "fireball", "fly"]);
});

test("the slot offered first", () => {
  assert.equal(counterDefault([{ rank: 1 }, { rank: 3 }, { rank: 4 }], 3).rank, 3);
  assert.equal(counterDefault([{ rank: 1 }, { rank: 2 }], 3).rank, 2);
  assert.equal(counterDefault([], 3), null);
});

test("the GM's numbers", () => {
  assert.deepEqual(counterNumbers("3", "24"), { rank: 3, dc: 24 });
  for (const [rank, dc] of [["", "24"], ["3", ""], ["0", "24"], ["11", "24"], ["2.5", "24"], ["3", "0"]]) assert.equal(counterNumbers(rank, dc), null);
});

test("a near miss suppresses, but a critical failure never does", () => {
  const got = (rank, target) => counterOutcomes(rank, target, { suppress: true }).map((o) => (o.countered ? "yes" : o.suppressed ? "held" : "no"));
  assert.deepEqual(got(3, 3), ["no", "held", "yes", "yes"], "a failure counters rank 2, so rank 3 and 4 are held");
  assert.deepEqual(got(3, 6), ["no", "no", "held", "yes"]);
  assert.deepEqual(got(1, 1), ["no", "held", "yes", "yes"]);
  assert.equal(counterOutcomes(3, 3).some((o) => o.suppressed), false, "only for spells that say so");
});

test("what each spell can counteract at each rank", () => {
  assert.deepEqual(counterScope("dispel-magic", 2), { kind: "spell" });
  assert.equal(counterScope("cleanse-affliction", 2), null, "rank 2 only lowers the stage");
  assert.deepEqual(counterScope("cleanse-affliction", 3).traits, ["disease", "poison"]);
  assert.deepEqual(counterScope("cleanse-affliction", 4).traits, ["disease", "poison", "curse"]);
  assert.deepEqual(counterScope("clear-mind", 3).slugs, ["fleeing", "frightened", "stupefied"]);
  assert.deepEqual(counterScope("sound-body", 8).slugs.slice(-2), ["petrified", "stunned"]);
  assert.ok(counterScope("sure-footing", 4).slugs.includes("restrained"));
  assert.equal(counterScope("sure-footing", 4).slugs.includes("petrified"), false);
  assert.deepEqual(counterScope("bless", 1), { kind: "any" });
});

test("a level as a counteract rank, and ranks spells don't reach", () => {
  assert.deepEqual([-1, 0, 1, 2, 5, 24].map(rankOfLevel), [0, 0, 1, 1, 3, 12]);
  assert.equal(counterNumbers("12", "40"), null);
  assert.deepEqual(counterNumbers("12", "40", { min: 0, max: 13 }), { rank: 12, dc: 40 });
  assert.deepEqual(counterNumbers("0", "14", { min: 0, max: 13 }), { rank: 0, dc: 14 });
});
