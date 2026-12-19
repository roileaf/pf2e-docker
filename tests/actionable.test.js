import test from "node:test";
import assert from "node:assert/strict";
import { useActionable } from "../scripts/foundry/actionable.js";

const item = { name: "Quick Alchemy", actor: { name: "Alchemist" } };

function withToolbelt({ active = true, action = true, macro = null } = {}, fn) {
  const before = { game: globalThis.game, ui: globalThis.ui };
  const warned = [];
  globalThis.ui = { notifications: { warn: (text) => warned.push(text) } };
  globalThis.game = {
    modules: new Map([["pf2e-toolbelt", { active }]]),
    toolbelt: {
      getToolSetting: (tool, key) => tool === "actionable" && key === "action" && action,
      localize: () => "cancelled",
      api: { actionable: { getActionMacro: async () => macro } },
    },
  };
  return fn(warned).finally(() => Object.assign(globalThis, before));
}

test("an action with no linked macro is used as before", async () => {
  await withToolbelt({}, async () => {
    assert.equal(await useActionable(item, async () => "card"), "card");
  });
});

test("Toolbelt's linked macro runs instead, with the system's use handed to it", async () => {
  const seen = [];
  const macro = { execute: async (scope) => { seen.push(scope); return scope.use(); } };
  await withToolbelt({ macro }, async () => {
    assert.equal(await useActionable(item, async () => "card"), "card");
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].item, item);
  assert.equal(seen[0].actor, item.actor);
});

test("a macro that does its own thing still counts as used", async () => {
  const macro = { execute: async () => undefined };
  await withToolbelt({ macro }, async () => {
    assert.equal(await useActionable(item, async () => "card"), true);
  });
});

test("a macro that cancels spends nothing and says so", async () => {
  const macro = { execute: async ({ cancel }) => cancel() };
  await withToolbelt({ macro }, async (warned) => {
    assert.equal(await useActionable(item, async () => "card"), null);
    assert.deepEqual(warned, ["cancelled"]);
  });
});

test("Actionable's actions turned off, or Toolbelt inactive, leave the use alone", async () => {
  const macro = { execute: async () => assert.fail("macro ran") };
  await withToolbelt({ macro, action: false }, async () => {
    assert.equal(await useActionable(item, async () => "card"), "card");
  });
  await withToolbelt({ macro, active: false }, async () => {
    assert.equal(await useActionable(item, async () => "card"), "card");
  });
});
