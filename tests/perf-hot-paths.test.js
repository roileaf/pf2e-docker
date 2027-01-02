// Perf audit 2026-12-14: a redraw that changes nothing does no layout work, spells are read once per change,
// and closing the dock takes its window, document and hook listeners with it.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.document ??= { activeElement: null };
const hooks = [];
globalThis.Hooks = { on: (name, fn) => hooks.push([name, fn]) };
globalThis.game = { settings: { get: () => 1 }, user: {} };
const { Dock } = await import("../scripts/ui/dock.js");
const { forgetSpellEntries, spellEntries } = await import("../scripts/foundry/actor-data.js");
const { attachPlace } = await import("../scripts/ui/dock-place.js");
const { attachMacros } = await import("../scripts/ui/macros.js");

const page = () => ({ contains: () => false, querySelector: () => null, querySelectorAll: () => [], set innerHTML(_html) {} });

test("an unchanged dock redraw skips measuring and fitting", () => {
  const dock = Object.assign(Object.create(Dock.prototype), { actor: { name: "Kael" }, ui: { tab: null }, verdicts: new Map(), wasEmpty: false });
  let applied = 0;
  dock.place = { apply: () => { applied += 1; } };
  dock.element = { classList: { toggle() {} }, style: { setProperty() {} } };
  const content = page();
  dock._replaceHTML("a", content);
  dock._replaceHTML("a", content);

  dock._onRender({}, {});

  assert.equal(dock.unchangedRender, true);
  assert.equal(applied, 0);
});

test("spellcasting entries are read once until the actor changes", async () => {
  let reads = 0;
  const entry = { id: "e", name: "Arcane", getSheetData: async () => { reads += 1; return { groups: [] }; } };
  const actor = { spellcasting: { regular: [entry] } };

  await spellEntries(actor);
  await spellEntries(actor);
  assert.equal(reads, 1);

  forgetSpellEntries(actor);
  await spellEntries(actor);
  assert.equal(reads, 2);
});

test("an unlinked token's spells are read again when its sidebar actor changes", async () => {
  let spells = [];
  const entry = { id: "e", name: "Innate", getSheetData: async () => ({ groups: [{ id: 2, label: "2nd", active: spells }] }) };
  const baseActor = {};
  const actor = { isToken: true, token: { baseActor }, spellcasting: { regular: [entry] } };
  assert.equal((await spellEntries(actor)).length, 0);

  spells = [{ spell: { id: "s", name: "Silence" } }];
  assert.equal((await spellEntries(actor)).length, 0, "kept until something changes");
  forgetSpellEntries(baseActor);
  assert.equal((await spellEntries(actor))[0]?.groups[0].spells[0].name, "Silence");
});

test("the dock's window listeners end with the dock", () => {
  const added = [];
  globalThis.window = { innerWidth: 1600, addEventListener: (type, _fn, options) => added.push([type, options?.signal]) };
  const root = { addEventListener() {}, querySelector: () => null };
  const lifetime = new AbortController();

  attachPlace(root, { signal: lifetime.signal });

  assert.deepEqual(added.map(([type]) => type).sort(), ["pointermove", "pointerup", "resize"]);
  assert.ok(added.every(([, signal]) => signal === lifetime.signal));
});

test("reopening the dock adds no more macro hooks, and its document listeners end with it", () => {
  const added = [];
  globalThis.document.addEventListener = (type, _fn, options) => added.push([type, options?.signal]);
  const dock = { element: { addEventListener() {} }, ui: {}, lifetime: new AbortController() };
  const before = hooks.length;

  attachMacros(dock);
  dock.lifetime = new AbortController();
  attachMacros(dock);

  assert.equal(hooks.length - before, 3);
  assert.equal(added.length, 4);
  assert.ok(added.slice(2).every(([, signal]) => signal === dock.lifetime.signal));
});
