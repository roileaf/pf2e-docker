// The Macros tab: Foundry's macro bar, all its pages, as a drawer of the dock.
import test from "node:test";
import assert from "node:assert/strict";
import { dockHtml } from "../scripts/ui/dock-view.js";
import { dropMacro, macroPages } from "../scripts/ui/macros.js";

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
  const html = dockHtml(dock({ pages: macroPages(userWith({ 1: macro("a", "Roll <it>") })), barShown: false }), { tab: "macros" });
  assert.match(html, /data-action="dockTab" data-tab="macros"/);
  assert.match(html, /draggable="true"[^>]*data-action="macro" data-uuid="Macro\.a" data-slot="1"/);
  assert.match(html, /Roll &lt;it&gt;/);
  assert.match(html, /data-action="newMacro"/);
  assert.doesNotMatch(html, /Macros\.Page/, "one page needs no heading");
  assert.match(html, /data-action="macroBar"[^>]*>[^<]*<i[^>]*><\/i> Macros\.ShowBar/);
});

test("several pages get headings, and a visible macro bar can be hidden from here", () => {
  const html = dockHtml(dock({ pages: macroPages(userWith({ 1: macro("a"), 11: macro("b") })), barShown: true }), { tab: "macros" });
  assert.equal((html.match(/Macros\.Page/g) ?? []).length, 2);
  assert.match(html, /Macros\.HideBar/);
});

test("without the tab there is no button for it, and an open one falls back", () => {
  const html = dockHtml(dock(null), { tab: "macros" });
  assert.doesNotMatch(html, /data-tab="macros"/);
  assert.match(html, /class="docker-on" data-action="dockTab" data-tab="strikes"/);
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
