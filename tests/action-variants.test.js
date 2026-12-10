// Actions that come in several kinds (Administer First Aid: stabilize or stop bleeding) must say which one.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { useBasicAction, variantChoices } = await import("../scripts/foundry/use.js");

function setup() {
  const used = [];
  const variants = new Map([["stabilize", { slug: "stabilize", name: "Stabilize" }], ["stop-bleeding", { slug: "stop-bleeding", name: "StopBleeding" }]]);
  globalThis.game = {
    combat: null, user: { isGM: false }, i18n: { localize: (k) => k, format: (k) => k }, modules: new Map(),
    pf2e: { actions: new Map([
      ["administer-first-aid", { name: "First Aid", cost: 2, variants, use: async (o) => used.push(o) }],
      ["trip", { name: "Trip", cost: 1, variants: new Map(), use: async (o) => used.push(o) }],
    ]) },
  };
  return used;
}

test("the kind of action goes to the system", async () => {
  const used = setup();
  await useBasicAction({ id: "a", system: {} }, "administer-first-aid", null, "medicine", undefined, "stabilize");
  assert.equal(used[0].variant, "stabilize");
  assert.equal(used[0].statistic, "medicine");
  await useBasicAction({ id: "a", system: {} }, "trip");
  assert.equal("variant" in used[1], false);
});

test("an action with several kinds asks which one, the others don't", () => {
  setup();
  assert.deepEqual(variantChoices("administer-first-aid"), [{ value: "stabilize", label: "Stabilize" }, { value: "stop-bleeding", label: "StopBleeding" }]);
  assert.equal(variantChoices("trip"), null);
  assert.equal(variantChoices("nope"), null);
});
