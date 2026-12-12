// A redraw that would change nothing leaves the page alone, and damage is worked out only where it shows.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.document ??= { activeElement: null };
const { Overlay } = await import("../scripts/ui/overlay.js");
const { Dock } = await import("../scripts/ui/dock.js");
const { dockData } = await import("../scripts/foundry/actor-data.js");

/** An element that counts how often its contents are replaced. */
const page = () => ({ drawn: [], scrolled: 0, contains: () => false, querySelector: () => null, querySelectorAll: () => [], set innerHTML(html) { this.drawn.push(html); } });

test("an overlay replaces its contents only when they changed", () => {
  const overlay = Object.create(Overlay.prototype);
  const content = page();
  let checked = 0;
  overlay.rows = { redrawn: () => { checked += 1; } };
  for (const html of ["a", "a", "b", "b", "a", ""]) overlay._replaceHTML(html, content);
  assert.deepEqual(content.drawn, ["a", "b", "a", ""]);
  assert.equal(checked, 6, "a lit token may be gone all the same");
  const reopened = page();
  overlay._replaceHTML("", reopened);
  assert.deepEqual(reopened.drawn, [""], "a new element is empty");
});

/** A dock without a window of its own. */
const dockOf = (actor) => Object.assign(Object.create(Dock.prototype), { actor, ui: { tab: null }, verdicts: new Map() });

test("the dock replaces its contents only when they changed, or show another creature", () => {
  const dock = dockOf({ name: "Goblin" });
  const content = page();
  dock._replaceHTML("a", content);
  dock._replaceHTML("a", content);
  assert.equal(content.drawn.length, 1);
  dock._replaceHTML("b", content);
  assert.equal(content.drawn.length, 2);
  dock.actor = { name: "Goblin" };
  dock._replaceHTML("b", content);
  assert.equal(content.drawn.length, 3, "what Combater said of the first goblin isn't true of the second");
  dock._replaceHTML("b", page());
  assert.equal(content.drawn.length, 3);
});

test("a hint goes away when a redraw takes the thing it was about", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const old = globalThis.game;
  context.after(() => { globalThis.game = old; });
  let closed = 0;
  const slot = { isConnected: true };
  globalThis.game = { ...old, tooltip: { element: slot, deactivate() { closed += 1; this.element = null; } } };
  const overlay = Object.create(Overlay.prototype);
  for (const [name, piece] of [["dock", dockOf({})], ["overlay", overlay]]) {
    closed = 0;
    game.tooltip.element = slot;
    slot.isConnected = true;
    const content = page();
    piece._replaceHTML("a", content);
    context.mock.timers.tick(1000);
    assert.equal(closed, 0, `${name}: one about something else stays`);
    piece._replaceHTML("b", content);
    slot.isConnected = false;
    assert.equal(closed, 0, `${name}: Foundry gets a moment to move it to what is there now`);
    context.mock.timers.tick(1000);
    assert.equal(closed, 1, name);
  }
  let cards = 0;
  const dock = Object.assign(dockOf({}), { hideDetails: { ifGone: () => { cards += 1; } } });
  dock._replaceHTML("a", page());
  overlay._replaceHTML("c", page());
  context.mock.timers.tick(1000);
  assert.equal(cards, 1, "another panel redrawn at the same time doesn't keep the dock's card");
});

test("a number that was entered is drawn again, though it may have changed nothing", () => {
  const dock = dockOf({});
  const content = page();
  dock._replaceHTML("a", content);
  dock.entered();
  dock._replaceHTML("a", content);
  assert.equal(content.drawn.length, 2);
});

test("a tab that isn't scrolled is not asked to scroll: that lays the page out once more", () => {
  const dock = dockOf({});
  let asked = 0;
  const pane = (at) => ({ get scrollTop() { return at; }, set scrollTop(_to) { asked += 1; } });
  const content = Object.assign(page(), { querySelector: (selector) => (selector === ".docker-pane" ? content.pane : null), pane: pane(0) });
  dock.lastTab = null;
  dock._replaceHTML("a", content);
  assert.equal(asked, 0);
  content.pane = pane(40);
  dock._replaceHTML("b", content);
  assert.equal(asked, 1);
});

test("a redraw while the tab is briefly shorter doesn't lose where it was scrolled to", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const dock = dockOf({});
  dock.ui.tab = "spells";
  dock.lastTab = "spells";
  const listeners = {};
  let at = 0;
  const pane = { matches: (s) => s === ".docker-pane", get scrollTop() { return at; }, set scrollTop(to) { at = to; } };
  const content = Object.assign(page(), { querySelector: (s) => (s === ".docker-pane" ? pane : null), addEventListener: (type, fn) => { listeners[type] = fn; } });
  dock._replaceHTML("a", content);
  context.mock.timers.tick(150);
  // The user scrolls down the spells.
  at = 300;
  listeners.scroll({ target: pane });
  // A spell is undone: a first redraw has a shorter list, and the browser clamps the scroll.
  at = 0;
  dock._replaceHTML("b", content);
  listeners.scroll({ target: pane });
  context.mock.timers.tick(150);
  dock._replaceHTML("c", content);
  assert.equal(at, 300);
  // Another tab starts at its top.
  dock.ui.tab = "skills";
  at = 0;
  dock._replaceHTML("d", content);
  assert.equal(at, 0);
});

test("the scroll is put back once more after the drawer gets its size", () => {
  const dock = dockOf({});
  dock.ui.tab = "spells";
  dock.lastTab = "spells";
  dock.paneScroll = { tab: "spells", top: 300 };
  let room = 0;
  let at = 0;
  const pane = { get scrollTop() { return at; }, set scrollTop(to) { at = Math.min(to, room); } };
  const content = Object.assign(page(), { querySelector: (s) => (s === ".docker-pane" ? pane : null) });
  dock._replaceHTML("a", content);
  assert.equal(at, 0, "before its saved size the drawer has no room to scroll");
  room = 500;
  dock.element = content;
  dock.restoreScroll();
  assert.equal(at, 300);
});

test("damage formulas are worked out only when asked for", async () => {
  let rolled = 0;
  const damage = async () => { rolled += 1; return "1d8 slashing"; };
  const strike = { type: "strike", label: "Sword", slug: "sword", variants: [], damage, critical: damage };
  const actor = { type: "npc", name: "Orc", system: { actions: [strike], attributes: {} }, itemTypes: {}, conditions: { active: [] } };
  const closed = await dockData(actor, {});
  assert.equal(rolled, 0);
  assert.equal(closed.strikes[0].hasDamage, true);
  const open = await dockData(actor, { formulas: true });
  assert.deepEqual([rolled, open.strikes[0].formulas.damage], [2, "1d8 slashing"]);
});