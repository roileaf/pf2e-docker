// A second click on the button that opened a menu closes it, instead of closing and opening it again.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { closedByPress, openMenu, pressedAgain } = await import("../scripts/ui/menu.js");
const { openHpPopover } = await import("../scripts/ui/hp-popover.js");

const button = (action) => ({ dataset: { action }, contains(element) { return element === this; }, closest(selector) { return selector === `[data-action="${action}"]` ? this : null; } });
const press = (target) => ({ target });

function page() {
  globalThis.document = new EventTarget();
}

test("a press on the menu's own button closes it for good", () => {
  page();
  const toggles = button("togglesMenu");
  closedByPress(press(toggles), toggles, "Toggles");
  assert.equal(pressedAgain(toggles, "Toggles"), true);
  assert.equal(pressedAgain(toggles, "Toggles"), false, "the click after that opens it");
});

test("also when the dock was drawn again since, with a new button in its place", () => {
  page();
  const fresh = button("togglesMenu");
  closedByPress(press(fresh), button("togglesMenu"), "Toggles");
  assert.equal(pressedAgain(fresh, "Toggles"), true);
});

test("a press anywhere else only closes it, and another menu still opens", () => {
  page();
  const toggles = button("togglesMenu");
  closedByPress(press(button("addCondition")), toggles, "Toggles");
  assert.equal(pressedAgain(toggles, "Toggles"), false);
  closedByPress(press(toggles), toggles, "Remove");
  assert.equal(pressedAgain(toggles, "Ammunition"), false, "the same button can have two menus");
  closedByPress(press(toggles), { getBoundingClientRect() {} }, "Add to plan");
  assert.equal(pressedAgain(toggles, "Add to plan"), false, "a menu at a place, without a button");
});

test("a press that came to nothing is forgotten with the next one, by mouse or keyboard", () => {
  for (const type of ["pointerdown", "keydown"]) {
    page();
    const toggles = button("togglesMenu");
    closedByPress(press(toggles), toggles, "Toggles");
    document.dispatchEvent(new Event(type));
    assert.equal(pressedAgain(toggles, "Toggles"), false, type);
  }
});

test("menus and the hit point box all keep to it", () => {
  // This page can't draw anything: opening would throw.
  page();
  const toggles = button("togglesMenu");
  closedByPress(press(toggles), toggles, "Toggles");
  assert.equal(openMenu(toggles, { title: "Toggles", items: [], onPick() {} }), null, "says that it didn't open");
  assert.throws(() => openMenu(toggles, { title: "Toggles", items: [], onPick() {} }));
  const hp = button("quickHp");
  closedByPress(press(hp), hp, "hp");
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.CONFIG = { PF2E: {} };
  globalThis.game = { i18n: { localize: (k) => k, format: (k) => k } };
  assert.doesNotThrow(() => openHpPopover(hp, { name: "Ed" }));
  assert.throws(() => openHpPopover(hp, { name: "Ed" }));
});
