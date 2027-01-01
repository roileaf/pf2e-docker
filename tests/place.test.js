// The dock's handles: how big it is, and how tall and wide an open panel is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attachPlace, dockArea, moveFor, panelSpan, spotOf, stretch, zoomed } from "../scripts/ui/dock-place.js";
import { dockHtml } from "../scripts/ui/dock-view.js";

test("the size grip follows the pointer and keeps to the setting's steps and limits", () => {
  // Centred: 73px at one side is 146px of 730, a fifth.
  assert.equal(zoomed(1, 73, 730), 1.2);
  assert.equal(zoomed(1, -73, 730), 0.8);
  assert.equal(zoomed(1, 5, 730), 1, "less than half a step");
  assert.equal(zoomed(1, 900, 730), 1.4);
  assert.equal(zoomed(1, -900, 730), 0.7);
});

test("a side drags the panel's width, the top its height, a corner both", () => {
  const start = { width: 700, height: 300 };
  assert.deepEqual(stretch(start, "e", 50, 30, 1), { width: 800 });
  assert.deepEqual(stretch(start, "w", -50, 30, 1), { width: 800 });
  assert.deepEqual(stretch(start, "n", 50, -30, 1), { height: 330 });
  assert.deepEqual(stretch(start, "ne", 50, -30, 1), { width: 800, height: 330 });
  assert.deepEqual(stretch(start, "nw", 50, -30, 1), { width: 600, height: 330 });
  assert.deepEqual(stretch(start, "e", 60, 0, 1.2), { width: 800 }, "in the dock's own pixels");
});

test("a wide panel is centred over the dock, moves over where a side has no room, and never leaves the screen", () => {
  const room = { left: 100, right: 1600 };
  assert.deepEqual(panelSpan(930, { left: 500, right: 1230 }, room, 1), { width: 930, shift: -100 });
  assert.deepEqual(panelSpan(930, { left: 850, right: 1580 }, room, 1), { width: 930, shift: -180 });
  assert.deepEqual(panelSpan(930, { left: 120, right: 850 }, room, 1), { width: 930, shift: -20 });
  assert.deepEqual(panelSpan(5000, { left: 500, right: 1230 }, room, 1), { width: 1500, shift: -400 });
  assert.deepEqual(panelSpan(100, { left: 500, right: 1230 }, room, 1), { width: 360, shift: 185 });
  assert.deepEqual(panelSpan(1000, { left: 500, right: 1300 }, room, 1.25), { width: 1000, shift: -180 }, "a zoomed dock");
  assert.deepEqual(panelSpan(730, { left: 1000, right: 1730 }, room, 1), { width: 730, shift: 0 }, "a dock moved over the sidebar keeps its panel");
});

test("what the dock covers is the dock with its open panel", () => {
  const box = (left, top, right, bottom) => ({ getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) });
  const root = (...boxes) => ({ querySelectorAll: () => boxes });
  assert.deepEqual(dockArea(root(box(500, 600, 1230, 990), box(400, 600, 1330, 800))), { left: 400, top: 600, right: 1330, bottom: 990, width: 930, height: 390 });
  assert.equal(dockArea(root()), null);
  assert.equal(dockArea(root(box(0, 0, 0, 0))), null);
});

test("a moved dock is remembered by the window edges nearest it", () => {
  const view = { width: 1920, height: 1080 };
  assert.deepEqual(spotOf({ left: 101, top: 590, right: 855, bottom: 772 }, view), { h: "left", x: 101, v: "bottom", y: 308 });
  assert.deepEqual(spotOf({ left: 1100, top: 40, right: 1854, bottom: 222 }, view), { h: "right", x: 66, v: "top", y: 40 });
  assert.deepEqual(spotOf({ left: -3.4, top: 0, right: 750.6, bottom: 182 }, view), { h: "left", x: 0, v: "top", y: 0 }, "whole pixels, never off the screen");
});

test("a remembered spot comes back the same distance from its edges, whatever the window or the dock's home", () => {
  const home = { left: 601, top: 890, width: 754, height: 182 };
  const wide = { width: 1920, height: 1080 };
  assert.deepEqual(moveFor({ h: "left", x: 101, v: "bottom", y: 308 }, home, wide), { x: -500, y: -300 });
  // The sidebar opened: the dock's home moved left, the dock didn't.
  assert.deepEqual(moveFor({ h: "left", x: 101, v: "bottom", y: 308 }, { ...home, left: 451 }, wide), { x: -350, y: -300 });
  // A smaller window: still 101px from the left, 308px from the bottom.
  const small = { width: 1400, height: 900 };
  const smallHome = { left: 343, top: 710, width: 754, height: 182 };
  assert.deepEqual(moveFor({ h: "left", x: 101, v: "bottom", y: 308 }, smallHome, small), { x: -242, y: -300 });
  assert.deepEqual(moveFor({ h: "right", x: 66, v: "top", y: 40 }, smallHome, small), { x: 237, y: -670 });
  // Too small for that: as near as the screen allows, the spot itself unchanged.
  assert.deepEqual(moveFor({ h: "left", x: 900, v: "top", y: 0 }, smallHome, small), { x: 303, y: -710 });
});

/** Enough of a page to drag the dock's handles. */
function page(stored = {}) {
  const heard = {};
  const on = (type, fn) => { (heard[type] ??= []).push(fn); };
  const styled = (extra) => ({ style: { values: {}, setProperty(k, v) { this.values[k] = v; }, removeProperty(k) { delete this.values[k]; delete this[k]; }, getPropertyValue(k) { return this.values[k] ?? ""; } }, ...extra });
  globalThis.localStorage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } };
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: on };
  const body = styled({});
  body.style.setProperty("--docker-left", "100px");
  body.style.setProperty("--docker-right", "320px");
  globalThis.document = { body };
  globalThis.game = { tooltip: { deactivate() {} } };
  // Where the dock sits unmoved; the page draws it where its move puts it.
  const home = { left: 500, top: 500, width: 730, height: 572 };
  const moved = (axis) => Number.parseFloat(root.style.getPropertyValue(`--docker-move-${axis}`)) || 0;
  const rect = () => {
    const left = home.left + moved("x");
    const top = home.top + moved("y");
    return { left, top, right: left + home.width, bottom: top + home.height, width: home.width, height: home.height };
  };
  const parts = {
    ".docker-wrap": styled({ getBoundingClientRect: rect }),
    ".docker-pane": styled({ offsetHeight: 300 }),
    ".docker-drawer": styled({ offsetWidth: 730, getBoundingClientRect: rect }),
  };
  parts[".docker-wrap"].style.setProperty("--docker-scale", "1");
  const root = styled({ addEventListener: on, querySelector: (q) => parts[q] ?? null });
  const handle = (kind, edge) => { const element = { dataset: { edge } }; element.closest = (q) => (q === kind ? element : null); return element; };
  const fire = (type, target, x = 0, y = 0, shiftKey = false) => (heard[type] ?? []).forEach((fn) => fn({ button: 0, shiftKey, target, clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }));
  return { root, parts, stored, handle, fire, home, rect };
}

test("the dock comes back where it was dragged after a reload, a resize or the sidebar opening, and only a drag saves", () => {
  const { root, stored, handle, fire, rect } = page();
  const place = attachPlace(root);
  place.apply();
  const grip = handle(".docker-grip");
  fire("pointerdown", grip, 860, 520);
  fire("pointermove", grip, 460, 820);
  fire("pointerup", grip);
  assert.deepEqual(rect().left, 100);
  const spot = stored["pf2e-docker.dockSpot"];
  assert.deepEqual(JSON.parse(spot), { h: "left", x: 100, v: "bottom", y: 0 });

  // A reload in a smaller window, with the sidebar open: its home is elsewhere.
  const again = page(stored);
  Object.assign(window, { innerWidth: 1400, innerHeight: 900 });
  Object.assign(again.home, { left: 200, top: 320 });
  const reloaded = attachPlace(again.root);
  reloaded.apply();
  assert.equal(again.rect().left, 100);
  assert.equal(900 - again.rect().bottom, 0);

  // Too narrow for it: it is kept on screen, and what was saved stays.
  window.innerWidth = 700;
  again.home.left = 0;
  reloaded.apply();
  assert.equal(again.rect().left, 0);
  assert.equal(again.stored["pf2e-docker.dockSpot"], spot);
  const held = again.handle(".docker-grip");
  again.fire("pointerdown", held, 300, 600);
  again.fire("pointerup", held);
  assert.equal(again.stored["pf2e-docker.dockSpot"], spot, "a click on the handle doesn't save the squeezed spot");

  fire("dblclick", grip);
  assert.equal(stored["pf2e-docker.dockSpot"], undefined, "a double-click puts it home");
});

test("a right-click on a handle locks the dock: no dragging, no double-click, until the next one", () => {
  const { root, stored, handle, fire, rect } = page();
  let locked = false;
  const kept = [];
  attachPlace(root, { locked: () => locked, onLock: (on) => { locked = on; }, onScale: (scale) => kept.push(scale) }).apply();
  const right = (target) => fire("contextmenu", { ...target, closest: (q) => (q.includes(target.kind) ? target : null) });
  const grip = { ...handle(".docker-grip"), kind: ".docker-grip" };
  const drag = () => {
    for (const [kind, shift] of [[".docker-grip"], [".docker-grip", true], [".docker-resize"]]) {
      const part = handle(kind, "n");
      fire("pointerdown", part, 860, 520, shift);
      fire("pointermove", part, 460, 820);
      fire("pointerup", part);
      fire("dblclick", part, 0, 0, shift);
    }
  };
  right(grip);
  assert.equal(locked, true);
  drag();
  assert.equal(rect().left, 500);
  assert.deepEqual([stored, kept], [{}, []]);
  right(grip);
  assert.equal(locked, false);
  drag();
  assert.ok(kept.length, "free again");
  right({ kind: ".docker-tabs" });
  assert.equal(locked, false, "elsewhere a right-click is not ours");
});

test("a spot saved by an older version is kept where it shows once the screen has settled", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { root, stored, rect, home } = page({ "pf2e-docker.dockMove": JSON.stringify({ x: -400, y: -100 }) });
  const place = attachPlace(root);
  place.apply();
  assert.equal(rect().left, 100);
  assert.equal(stored["pf2e-docker.dockSpot"], undefined, "not before the sidebar and controls have their size");
  // Foundry's controls took their room: the home moved, and the old offset with it.
  home.left = 512;
  place.apply();
  t.mock.timers.tick(1500);
  assert.equal(rect().left, 112);
  assert.equal(stored["pf2e-docker.dockMove"], undefined);
  assert.deepEqual(JSON.parse(stored["pf2e-docker.dockSpot"]), { h: "left", x: 112, v: "bottom", y: 108 });
  home.left = 300;
  place.apply();
  assert.equal(rect().left, 112, "from then on by the window's edges");
});

test("dragging the handle with Shift shows the size at once and keeps it when let go", () => {
  const { root, parts, handle, fire } = page();
  const kept = [];
  const place = attachPlace(root, { onScale: (scale) => kept.push(scale) });
  const grip = handle(".docker-grip");
  fire("pointerdown", grip, 1200, 500, true);
  fire("pointermove", grip, 1273, 500);
  const wrap = parts[".docker-wrap"].style;
  assert.equal(wrap.getPropertyValue("--docker-scale"), "1.2");
  assert.deepEqual(kept, []);
  wrap.setProperty("--docker-scale", "1");
  place.apply();
  assert.equal(wrap.getPropertyValue("--docker-scale"), "1.2", "a redraw halfway doesn't undo it");
  fire("pointerup", grip);
  assert.deepEqual(kept, [1.2]);
  fire("dblclick", grip, 0, 0, true);
  assert.deepEqual(kept, [1.2, 1]);
  fire("pointerdown", grip, 1200, 500, true);
  fire("pointerup", grip);
  assert.deepEqual(kept, [1.2, 1], "a click changes nothing");
});

test("a panel's width is remembered beside its height, and each goes back on its own", () => {
  const { root, parts, stored, handle, fire } = page();
  attachPlace(root);
  const corner = handle(".docker-resize", "ne");
  fire("pointerdown", corner, 1230, 500);
  fire("pointermove", corner, 1280, 460);
  fire("pointerup", corner);
  assert.equal(stored["pf2e-docker.drawerWidth"], "830");
  assert.equal(stored["pf2e-docker.drawerHeight"], "340");
  assert.equal(parts[".docker-drawer"].style.width, "830px");
  assert.equal(parts[".docker-drawer"].style.marginLeft, "-50px");
  fire("dblclick", handle(".docker-resize", "w"));
  assert.equal(stored["pf2e-docker.drawerWidth"], undefined);
  assert.equal(stored["pf2e-docker.drawerHeight"], "340");
  fire("dblclick", handle(".docker-resize", "n"));
  assert.equal(stored["pf2e-docker.drawerHeight"], undefined);
});

test("a click on an edge keeps the size it had", () => {
  const { root, stored, handle, fire } = page();
  attachPlace(root);
  fire("pointerdown", handle(".docker-resize", "n"), 800, 500);
  fire("pointerup", null);
  assert.deepEqual(stored, {});
});

const data = { name: "Kael", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [] };

test("one handle, folded or open, that says what it does; a panel has five edges to drag", () => {
  for (const folded of [true, false]) assert.match(dockHtml(data, { folded }), /class="docker-grip"[^>]*><i class="fa-solid fa-up-down-left-right" data-tip-slow data-tooltip="HandleHint">/);
  assert.deepEqual([...dockHtml(data, { tab: "strikes" }).matchAll(/class="docker-resize" data-edge="(\w+)"/g)].map((m) => m[1]), ["n", "e", "w", "ne", "nw"]);
});

test("the panel lays itself out by its own width", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-drawer \{[^}]*container: docker \/ inline-size/);
});
