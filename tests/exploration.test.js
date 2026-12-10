// A character does one exploration activity at a time: choosing another takes its place.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { toggleExploration } = await import("../scripts/foundry/use.js");

async function after(active, clicked) {
  const actor = { items: new Map(["notice", "defend", "scout"].map((id) => [id, {}])), system: { exploration: active }, update: async (change) => { actor.system.exploration = change["system.exploration"]; } };
  await toggleExploration(actor, clicked);
  return actor.system.exploration;
}

test("choosing an exploration activity replaces the one before it", async () => {
  assert.deepEqual(await after([], "notice"), ["notice"]);
  assert.deepEqual(await after(["notice"], "defend"), ["defend"]);
  assert.deepEqual(await after(["notice", "defend"], "scout"), ["scout"]);
});

test("clicking the active one stops it; of several set elsewhere, at most one stays", async () => {
  assert.deepEqual(await after(["notice"], "notice"), []);
  assert.deepEqual(await after(["notice", "defend"], "defend"), ["notice"]);
  assert.deepEqual(await after(["notice", "defend", "scout"], "notice"), ["scout"]);
  assert.deepEqual(await after(["gone", "notice"], "notice"), []);
});
