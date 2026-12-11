// The Macros tab: Foundry's macro bar, all its pages, as a drawer of the dock.
import test from "node:test";
import assert from "node:assert/strict";
import { dockHtml } from "../scripts/ui/dock-view.js";
import { dropMacro, droppedMacro, macroPages } from "../scripts/ui/macros.js";

const macro = (id, name = id) => ({ id, uuid: `Macro.${id}`, name, img: `${id}.webp` });
/** A user whose macro bar holds { slot: macro }, as Foundry's User document answers. */
const userWith = (bar, calls = []) => ({
  getHotbarMacros: (page) => Array.from({ length: 10 }, (_, i) => ({ slot: (page - 1) * 10 + i + 1, macro: bar[(page - 1) * 10 + i + 1] ?? null })),
  assignHotbarMacro: async (...args) => calls.push(args),
});
const dock = (macros) => ({ name: "Kael", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], skills: [], spells: [], inventory: [], macros });

test("the filled slots of every page, in their order; empty pages left out", () => {
  const pages = macroPages(userWith({ 2: macro("b"), 1: macro("a"), 31: macro("z") }));
  assert.deepEqual(pages.map((p) => [p.page, p.macros.map((m) => [m.slot, m.name])]), [[1, [[1, "a"], [2, "b"]]], [4, [[31, "z"]]]]);
  assert.deepEqual(macroPages(userWith({})), []);
});

test("the tab lists the macros and offers a place for another", () => {
  const html = dockHtml(dock({ pages: macroPages(userWith({ 1: macro("a", "Roll <it>") })) }), { tab: "macros" });
  assert.match(html, /data-action="dockTab" data-tab="macros"/);
  assert.match(html, /draggable="true"[^>]*data-action="macro" data-uuid="Macro\.a" data-slot="1"/);
  assert.match(html, /Roll &lt;it&gt;/);
  assert.match(html, /data-action="newMacro"/);
  assert.doesNotMatch(html, /Macros\.Page/, "one page needs no heading");
});

test("several pages get headings, and no switch for Foundry's bar", () => {
  const html = dockHtml(dock({ pages: macroPages(userWith({ 1: macro("a"), 11: macro("b") })) }), { tab: "macros" });
  assert.equal((html.match(/Macros\.Page/g) ?? []).length, 2);
  assert.doesNotMatch(html, /macroBar/, "the tab replaces Foundry's bar: there is nothing to switch");
});

test("without the tab there is no button for it, and an open one falls back", () => {
  const html = dockHtml(dock(null), { tab: "macros" });
  assert.doesNotMatch(html, /data-tab="macros"/);
  assert.match(html, /class="docker-k-strikes docker-on" data-action="dockTab" data-tab="strikes"/);
});

test("dropping: one from the tab swaps places, one from the sidebar takes the first free slot", async () => {
  const calls = [];
  const a = macro("a");
  const user = userWith({ 1: a, 3: macro("c") }, calls);
  await dropMacro(user, a, { from: 1, to: 3 });
  await dropMacro(user, macro("n"), { to: 3 });
  await dropMacro(user, macro("n"), {});
  await dropMacro(user, a, { from: 1 });
  await dropMacro(user, a, { from: 1, to: 1 });
  assert.deepEqual(calls.map(([m, slot, options]) => [m.id, slot, options?.fromSlot]), [["a", 3, 1], ["n", 2, undefined], ["n", 2, undefined]]);
});

test("a drop that can't be used says why", async () => {
  const warnings = [];
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = { i18n: { localize: (key) => key.split(".").pop() } };
  globalThis.fromUuid = async (uuid) => (uuid === "Macro.a" ? macro("a") : null);
  const drop = (text) => droppedMacro(text);
  assert.equal((await drop(JSON.stringify({ type: "Macro", uuid: "Macro.a" }))).id, "a");
  assert.deepEqual(warnings, []);
  assert.equal(await drop(JSON.stringify({ type: "Macro", uuid: "Macro.gone" })), null);
  assert.equal(await drop(JSON.stringify({ type: "Item", uuid: "Item.x" })), null);
  assert.equal(await drop("just text"), null);
  assert.deepEqual(warnings, ["MacroGone", "OnlyMacros", "OnlyMacros"]);
});

test("a full macro bar says so", async () => {
  const warnings = [];
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = { i18n: { localize: (key) => key.split(".").pop() } };
  const full = { getHotbarMacros: (page) => [{ slot: page, macro: macro("x") }], assignHotbarMacro: () => assert.fail("pushes one out") };
  await dropMacro(full, macro("n"), {});
  assert.deepEqual(warnings, ["BarFull"]);
});
