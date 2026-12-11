// The dock's handles: how big it is, and how tall and wide an open panel is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attachPlace, dockArea, panelSpan, stretch, zoomed } from "../scripts/ui/dock-place.js";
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
  const rect = { left: 500, top: 500, right: 1230, bottom: 1072, width: 730, height: 572 };
  const parts = {
    ".docker-wrap": styled({ getBoundingClientRect: () => rect }),
    ".docker-pane": styled({ offsetHeight: 300 }),
    ".docker-drawer": styled({ offsetWidth: 730, getBoundingClientRect: () => rect }),
  };
  parts[".docker-wrap"].style.setProperty("--docker-scale", "1");
  const root = styled({ addEventListener: on, querySelector: (q) => parts[q] ?? null });
  const handle = (kind, edge) => { const element = { dataset: { edge } }; element.closest = (q) => (q === kind ? element : null); return element; };
  const fire = (type, target, x = 0, y = 0) => (heard[type] ?? []).forEach((fn) => fn({ button: 0, target, clientX: x, clientY: y, preventDefault() {} }));
  return { root, parts, stored, handle, fire };
}

test("dragging the size grip shows the size at once and keeps it when let go", () => {
  const { root, parts, handle, fire } = page();
  const kept = [];
  const place = attachPlace(root, { onScale: (scale) => kept.push(scale) });
  const grip = handle(".docker-zoom");
  fire("pointerdown", grip, 1200, 500);
  fire("pointermove", grip, 1273, 500);
  const wrap = parts[".docker-wrap"].style;
  assert.equal(wrap.getPropertyValue("--docker-scale"), "1.2");
  assert.deepEqual(kept, []);
  wrap.setProperty("--docker-scale", "1");
  place.apply();
  assert.equal(wrap.getPropertyValue("--docker-scale"), "1.2", "a redraw halfway doesn't undo it");
  fire("pointerup", grip);
  assert.deepEqual(kept, [1.2]);
  fire("dblclick", grip);
  assert.deepEqual(kept, [1.2, 1]);
  fire("pointerdown", grip, 1200, 500);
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

test("the size grip is beside the handle, folded or open; a panel has five edges to drag", () => {
  for (const folded of [true, false]) assert.match(dockHtml(data, { folded }), /class="docker-grip"[\s\S]*?class="docker-zoom" data-tooltip="SizeHint"/);
  assert.deepEqual([...dockHtml(data, { tab: "strikes" }).matchAll(/class="docker-resize" data-edge="(\w+)"/g)].map((m) => m[1]), ["n", "e", "w", "ne", "nw"]);
});

test("the panel lays itself out by its own width", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-drawer \{[^}]*container: docker \/ inline-size/);
});
