// Text taken from the PF2e system, checked against the keys its language file really has.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { altUsageLabel } = await import("../scripts/foundry/actor-data.js");
const { readBlasts } = await import("../scripts/foundry/blasts.js");
const { areaLabel } = await import("../scripts/ui/details.js");

// PF2e 8.7.2, lang/en.json.
const SYSTEM = {
  "PF2E.NPCAttackMelee": "Melee", "PF2E.NPCAttackRanged": "Ranged", "PF2E.TraitThrown": "Thrown",
  "PF2E.Foot.Label": "foot", "PF2E.Item.Spell.Area": "{size}-{unit} {shape}", "PF2E.Area.Shape.burst": "burst",
};
const localize = (key) => SYSTEM[key] ?? key;
const format = (key, data) => localize(key).replace(/\{(\w+)\}/g, (_m, name) => data[name]);

test.beforeEach(() => {
  globalThis.game = { i18n: { localize, format } };
});

test("another way to use a weapon is called thrown, ranged or melee", () => {
  assert.equal(altUsageLabel({ item: { isThrown: true, isRanged: true } }), "Thrown");
  assert.equal(altUsageLabel({ item: { isRanged: true } }), "Ranged");
  assert.equal(altUsageLabel({ item: { isMelee: true } }), "Melee");
});

test("a blast's two ways are called ranged and melee", () => {
  class ElementalBlast {
    actionCost = 1;
    configs = [{ element: "fire", label: "Fire", ready: true, damageTypes: [], range: {}, maps: {} }];
  }
  game.pf2e = { ElementalBlast };
  const actor = { type: "character", itemTypes: { action: [{ slug: "elemental-blast" }] } };
  assert.deepEqual(readBlasts(actor)[0].ways.map((way) => way.label), ["Ranged", "Melee"]);
});

test("a spell's area reads as a size and a shape", () => {
  assert.equal(areaLabel({ value: 20, type: "burst" }), "20-foot burst");
  assert.equal(areaLabel(null), "");
});
