// Which Combater action a dock control stands for when its + is clicked.
import test from "node:test";
import assert from "node:assert/strict";
import { planKey } from "../scripts/ui/plan-add.js";

const actor = { system: { actions: [{ slug: "dagger", item: { id: "d1" }, altUsages: [{ item: { isRanged: true } }], auxiliaryActions: [{ annotation: "sheathe" }, { annotation: "drop" }, { annotation: "retrieve" }] }] } };
const variants = (dataset) => ({ matches: () => true, querySelector: () => ({ dataset }) });
const control = (dataset) => ({ matches: () => false, dataset });

test("strikes keep their usage", () => {
  assert.deepEqual(planKey(variants({ index: "0" }), actor), { kind: "strike", itemId: "d1", slug: "dagger", altUsage: null });
  assert.equal(planKey(variants({ index: "0", alt: "0" }), actor).altUsage, "thrown");
  assert.equal(planKey(variants({ index: "9" }), actor), null);
});

test("weapon handling, spells by slot rank, and actions", () => {
  assert.deepEqual(planKey(control({ action: "auxiliary", index: "0", aux: "1" }), actor), { kind: "weapon", itemId: "d1", slug: "release" });
  assert.equal(planKey(control({ action: "auxiliary", index: "0", aux: "2" }), actor), null);
  assert.deepEqual(planKey(control({ action: "spell", detail: "item:fear", group: "3" }), actor), { kind: "item", itemId: "fear", rank: 3 });
  assert.equal(planKey(control({ action: "spell", detail: "item:shield", group: "cantrips" }), actor).rank, null);
  assert.deepEqual(planKey(control({ action: "basicAction", detail: "action:trip" }), actor), { kind: "action", slug: "trip" });
});

test("a bar slot plans its strike, or drawing the weapon first; its damage roll is no plan step", () => {
  const worn = { system: { actions: [{ slug: "dagger", ready: false, item: { id: "d1" }, auxiliaryActions: [{ annotation: "draw" }] }] } };
  const slot = (does) => control({ hotbar: "0", does, detail: "strike:0" });
  assert.deepEqual(planKey(slot("strikeAny"), actor), { kind: "strike", itemId: "d1", slug: "dagger", altUsage: null });
  assert.equal(planKey(control({ hotbar: "0", does: "strikeAny", detail: "strike:0", alt: "0" }), actor).altUsage, "thrown");
  assert.deepEqual(planKey(slot("strikeAny"), worn), { kind: "weapon", itemId: "d1", slug: "draw" });
  const dropped = { system: { actions: [{ slug: "dagger", ready: false, item: { id: "d1" }, auxiliaryActions: [{ annotation: "pick-up", hands: 1 }] }] } };
  assert.deepEqual(planKey(slot("strikeAny"), dropped), { kind: "weapon", itemId: "d1", slug: "pick-up" });
  assert.deepEqual(planKey(control({ action: "auxiliary", index: "0", aux: "0" }), dropped), { kind: "weapon", itemId: "d1", slug: "pick-up" });
  assert.equal(planKey(slot("damage"), actor), null);
});

test("the Inventory tab is for handling gear: nothing there goes into the plan", () => {
  const item = (inside) => ({ matches: () => false, closest: (q) => (inside && q === ".docker-item" ? {} : null), dataset: { detail: "item:potion", action: "consumable" } });
  assert.equal(planKey(item(true), {}), null);
  assert.equal(planKey(item(false), {})?.itemId, "potion", "from the bar it still does");
});
