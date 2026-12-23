// Spells to sustain, and afflictions as PF2e Afflictioner keeps them.
import test from "node:test";
import assert from "node:assert/strict";
import { mostTurns, toSustain, turnOver, withCast, withSustained } from "../scripts/domain/sustain.js";
import { afflictionState, plainText, spanOf, unnoticed } from "../scripts/domain/afflictions.js";
import { afflictionRow } from "../scripts/ui/dock-view.js";

const bless = { id: "bless", name: "Bless", img: "", left: 10 };
const ids = (entries) => entries.map(({ id }) => id);

test("a sustained spell asks from its caster's next turn on, and ends when nobody sustains it", () => {
  let list = withCast([], bless, { combat: "c", own: true });
  assert.deepEqual(toSustain(list, "c"), []);
  list = turnOver(list, "c").kept;
  assert.deepEqual(ids(toSustain(list, "c")), ["bless"]);
  list = turnOver(withSustained(list, "bless"), "c").kept;
  assert.equal(toSustain(list, "c")[0].sustained, false);
  const { kept, lost } = turnOver(list, "c");
  assert.deepEqual([ids(kept), ids(lost)], [[], ["bless"]]);
});

test("cast off its caster's turn it asks on the very next one; another fight's are forgotten", () => {
  const list = withCast(withCast([], bless, { combat: "old", own: true }), { ...bless, id: "wall" }, { combat: "c", own: false });
  assert.deepEqual(ids(toSustain(list, "c")), ["wall"]);
  assert.equal(withCast(withCast([], bless, { combat: "c", own: true }), bless, { combat: "c", own: true }).length, 1);
});

test("it stops asking at the spell's longest", () => {
  assert.deepEqual(["1 minute", "sustained up to 3 rounds", "10 minutes", "", null].map(mostTurns), [10, 3, 100, null, null]);
  assert.deepEqual(turnOver(withSustained(withCast([], { ...bless, left: 1 }, { combat: "c", own: false }), "bless"), "c"), { kept: [], lost: [] });
});

test("where an affliction stands", () => {
  const venom = { currentStage: 2, stages: [{ effects: "1d6 poison" }, { effects: "<b>2d6</b> poison" }, {}], nextSaveRound: 5 };
  assert.deepEqual(afflictionState(venom, { round: 4 }), { stage: 2, stages: 3, onset: false, first: false, next: { n: 1, unit: "round" }, does: "2d6 poison" });
  assert.equal(afflictionState(venom, { round: 5 }).next, "due");
  assert.deepEqual(afflictionState({ ...venom, nextSaveRound: null, nextSaveTimestamp: 90000 }, { time: 0 }).next, { n: 2, unit: "day" });
  assert.deepEqual(afflictionState({ ...venom, inOnset: true, onsetRemaining: 600 }).next, { n: 10, unit: "minute" });
  assert.equal(afflictionState({ currentStage: -1, needsInitialSave: true }).first, true);
  assert.equal(afflictionState(venom).next, null);
  assert.deepEqual([unnoticed({ onset: { value: 1 } }), unnoticed({ stages: [{}] }), unnoticed({ stages: [{ damage: [1] }] })], [true, true, false]);
  assert.deepEqual(spanOf(0), { n: 1, unit: "round" });
  assert.equal(plainText("@Damage[1d4[poison]] and @UUID[Compendium.x.Item.y]{Off-Guard}"), "1d4 poison and Off-Guard");
});

test("the dock's row for it, without a name the player isn't told", () => {
  const html = afflictionRow([{ id: "v", name: null, type: "poison", stage: 2, stages: 3, next: "due", does: "" }], (key) => key);
  assert.match(html, /docker-due.*data-id="v".*Affliction\.Unnamed.*Affliction\.Stage.*Affliction\.Due/s);
  assert.equal(afflictionRow([], (key) => key), "");
});
