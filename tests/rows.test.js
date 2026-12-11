// Creatures in the tracker and the party frames: the same mouse and keys in both, and their tokens on the map.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.PointerEvent ??= class { constructor(type) { this.type = type; } };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { attachRows } = await import("../scripts/ui/rows.js");
const { attachKeyboard, focusKey, nextPanel } = await import("../scripts/ui/keys.js");
const { onScreen } = await import("../scripts/ui/target-card.js");

function setup({ isGM = false, menu = null } = {}) {
  const log = [];
  const listeners = {};
  const token = (name, extra = {}) => ({ name, visible: true, isTargeted: false, center: { x: 0, y: 0 }, control: () => log.push(`select ${name}`), _onHoverIn: () => log.push(`on ${name}`), _onHoverOut: () => log.push(`off ${name}`), setTarget: (on, { releaseOthers }) => log.push(`target ${name} ${releaseOthers}`), ...extra });
  const creatures = {
    a: { token: token("a"), actor: { isOwner: true, sheet: { render: () => log.push("sheet a") } } },
    b: { token: token("b"), actor: { isOwner: false } },
    hidden: { token: token("hidden", { visible: false }), actor: { isOwner: false } },
  };
  creatures.a.token.actor = creatures.a.actor;
  const row = (id) => ({ id, inButton: false, closest(selector) { return selector.includes("button") ? (this.inButton ? this : null) : this; }, focus: () => log.push(`focus ${id}`) });
  const rows = ["a", "b", "hidden"].map(row);
  const root = { contains: () => true, addEventListener: (type, fn) => (listeners[type] ??= []).push(fn), querySelectorAll: () => rows };
  globalThis.canvas = { ready: true, animatePan: () => {} };
  globalThis.game = { user: { isGM } };
  globalThis.ui = { notifications: { warn: () => log.push("warn") } };
  const keys = attachKeyboard(root);
  const handle = attachRows(root, (element) => creatures[element.id], { menu });
  const fire = (type, target, extra = {}) => {
    const event = { type, target, preventDefault: () => log.push("prevented"), stopPropagation: () => {}, ...extra };
    for (const fn of listeners[type] ?? []) fn(event);
    return log.splice(0);
  };
  return { rows, fire, handle, keys, creatures, log };
}

test("pointing at a row lights its token, and only one at a time", () => {
  const { rows, fire } = setup();
  assert.deepEqual(fire("pointerover", rows[0]), ["on a"]);
  assert.deepEqual(fire("pointerover", rows[0]), [], "moving inside the row");
  assert.deepEqual(fire("pointerover", rows[1]), ["off a", "on b"]);
  assert.deepEqual(fire("pointerleave", null), ["off b"]);
});

test("a creature out of sight isn't lit", () => {
  const { rows, fire } = setup();
  assert.deepEqual(fire("pointerover", rows[2]), []);
});

test("a row that goes away takes its light along", () => {
  const { rows, fire, handle, log } = setup();
  fire("pointerover", rows[0]);
  handle.redrawn();
  assert.deepEqual(log, [], "still there");
  rows.shift();
  handle.redrawn();
  assert.deepEqual(log, ["off a"]);
});

test("Shift+click and right-click target, double-click opens a sheet you own", () => {
  const { rows, fire } = setup();
  assert.deepEqual(fire("click", rows[1], { shiftKey: true }), ["target b false"], "kept beside the other targets");
  assert.deepEqual(fire("contextmenu", rows[1]), ["prevented", "target b true"]);
  assert.deepEqual(fire("dblclick", rows[0]), ["sheet a"]);
  assert.deepEqual(fire("dblclick", rows[1]), []);
  assert.deepEqual(fire("click", rows[0]), ["select a"], "your own creature");
  rows[1].inButton = true;
  assert.deepEqual(fire("click", rows[1], { shiftKey: true }), [], "a button in a row does its own thing");
});

test("where a menu is offered, right-click opens it instead", () => {
  const opened = [];
  const { rows, fire } = setup({ isGM: true, menu: (row) => opened.push(row.id) > 0 });
  assert.deepEqual(fire("contextmenu", rows[1]), ["prevented"]);
  assert.deepEqual(opened, ["b"]);
});

test("by keyboard the arrows go from row to row and light the token; after a click they stay Foundry's", () => {
  const { rows, fire } = setup();
  assert.deepEqual(fire("focusin", rows[0]), ["on a"]);
  assert.deepEqual(fire("keydown", rows[0], { key: "ArrowRight" }), ["prevented", "focus b"]);
  assert.deepEqual(fire("keydown", rows[0], { key: "ArrowLeft" }), ["prevented"], "nothing before the first");
  assert.deepEqual(fire("focusout", rows[0]), ["off a"]);
  fire("pointerdown", rows[0]);
  assert.deepEqual(fire("focusin", rows[0]), []);
  assert.deepEqual(fire("keydown", rows[0], { key: "ArrowRight" }), []);
});

test("rows keep the focus over a redraw", () => {
  assert.equal(focusKey({ dataset: { combatant: "x", combatantId: "x", tooltip: "t" } }), '[data-combatant="x"]');
  assert.equal(focusKey({ dataset: { actor: "y" } }), '[data-actor="y"]');
});

test("the shortcut goes from panel to panel, past those with nothing to reach", () => {
  const went = [];
  const panel = (name, works = true) => ({ element: { contains: (active) => active === name }, focusKeys: () => works && went.push(name) > 0 });
  const panels = [panel("dock"), panel("tracker", false), null, panel("party")];
  assert.equal(nextPanel(panels, "page"), true);
  assert.equal(nextPanel(panels, "dock"), true);
  assert.equal(nextPanel(panels, "party"), true);
  assert.deepEqual(went, ["dock", "party", "dock"]);
  assert.equal(nextPanel([null, panel("tracker", false)], "page"), false);
});

test("the hover tag stays away from a token that is off the screen", () => {
  const view = { width: 1000, height: 800 };
  const at = (left, top) => onScreen({ left, top, right: left + 50, bottom: top + 50 }, view);
  assert.deepEqual([at(10, 10), at(-20, 10), at(-60, 10), at(1000, 10), at(10, 801)], [true, true, false, false, false]);
});
