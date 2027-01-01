// PF2e shows the selected creature's effects in a column beside the sidebar; the clock must not cover it.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { clearOfEffects, makeDraggable, makeScalable, chatLift, trayLift } = await import("../scripts/ui/overlay.js");

test("the clock stays left of the effect icons, whether or not there are any", () => {
  // The column ends 320px from the window's edge and its icons are 48px wide. With nothing else in it, it has no width.
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 1000 }, 1000, 1920), 320 + 48 + 10);
});

test("a bigger interface has bigger effect icons", () => {
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 1500 }, 1000, 1920), 320 + 72 + 10);
});

test("without the column, or with a hidden one, there is still an answer", () => {
  assert.equal(clearOfEffects(null, 0, 1920), null);
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 0 }, 0, 1920), 378);
});

test("the clock and the ribbon beside it use that place", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /#pf2e-docker-clock \{[^}]*right: var\(--docker-clock-right/);
  assert.match(css, /#pf2e-docker-ribbon \{[^}]*--to: min\(var\(--docker-clock-right/);
});

test("the dice tray goes above the dock when both want the same corner", () => {
  const view = { width: 1920, height: 1080 };
  const tray = { right: 360, width: 252, height: 68 };
  const dock = { left: 380, right: 1540, top: 829, bottom: 1072 };
  assert.equal(trayLift(dock, tray, view), 1080 - 829);
  assert.equal(trayLift({ ...dock, left: 600, right: 1290 }, tray, view), 0, "a folded dock ends before the tray begins");
  assert.equal(trayLift({ ...dock, top: 300, bottom: 543 }, tray, view), 0, "a dock moved up leaves the corner free");
  assert.equal(trayLift(null, tray, view), 0, "no dock");
  assert.equal(trayLift({ ...dock, top: 20 }, tray, view), 1080 - 68 - 16, "above a very tall dock it still fits on the screen");
});

test("the dock sits in the middle of the map you see, between the controls and the sidebar", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  const rule = css.match(/#pf2e-docker-dock \{[^}]*\}/)[0];
  assert.match(rule, /--docker-middle: calc\(\(var\(--docker-left, 72px\) \+ 100vw - var\(--docker-right, 320px\)\) \/ 2\)/);
  assert.match(rule, /left: max\([^;]*min\(var\(--docker-middle\),/);
  assert.doesNotMatch(rule, /min\(50%/, "not the middle of the whole window, sidebar and all");
});

test("the dice tray uses that place", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /#pf2e-docker-dice \{[^}]*bottom: calc\(8px \+ var\(--docker-dice-lift, 0px\)\)/);
});

// Enough of a page for an overlay: its style, its listeners and where it is.
function overlay(rect) {
  const listeners = {};
  const on = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
  const fire = (type, event) => listeners[type].forEach((fn) => fn({ button: 0, preventDefault() {}, stopPropagation() {}, target: { closest: () => null }, ...event }));
  return { fire, on, element: { id: "x", style, classList: { add() {}, remove() {} }, addEventListener: on, getBoundingClientRect: () => rect } };
}

test("an overlay that was made bigger follows the pointer, and stays put when its size changes", () => {
  const { fire, on, element } = overlay({ left: 300, top: 150, width: 300 });
  const stored = { "pf2e-docker.scale.x": "1.5" };
  globalThis.localStorage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } };
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: on };
  makeDraggable(element);
  makeScalable(element);
  assert.equal(element.style["--docker-zoom"], "1.5");
  fire("pointerdown", { clientX: 320, clientY: 170 });
  fire("pointermove", { clientX: 330, clientY: 170 });
  // Lengths inside a zoomed element are multiplied by its zoom.
  assert.equal(element.style.left, "calc(310px / var(--docker-zoom, 1))");
  assert.equal(element.style.top, "calc(150px / var(--docker-zoom, 1))");
  delete globalThis.localStorage;
  delete globalThis.window;
});

test("a moved panel comes back on screen when the window shrinks, and goes home when it grows again", () => {
  const stored = { "pf2e-docker.position.p": JSON.stringify({ x: 1500, y: 900 }) };
  globalThis.localStorage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } };
  const heard = {};
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: (type, fn) => { heard[type] = fn; } };
  const style = { removeProperty(key) { delete this[key]; } };
  const at = () => [style.left, style.top].map((value) => Number(/-?\d+/.exec(value)[0]));
  makeDraggable({ id: "p", style, addEventListener: () => {}, classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 100 }) });
  assert.deepEqual(at(), [1500, 900]);
  Object.assign(window, { innerWidth: 1280, innerHeight: 720 });
  heard.resize();
  assert.deepEqual(at(), [980, 620], "all of it, not a corner");
  Object.assign(window, { innerWidth: 200, innerHeight: 80 });
  heard.resize();
  assert.deepEqual(at(), [0, 0], "its start, when it doesn't fit");
  Object.assign(window, { innerWidth: 1920, innerHeight: 1080 });
  heard.resize();
  assert.deepEqual(at(), [1500, 900]);
});

// A panel that grows: dropped in the lower half it hangs from its bottom edge, so it grows upward and reads from the bottom.
function growing(rect, stored = {}) {
  const listeners = {};
  const on = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const classes = new Set();
  const style = { removeProperty(key) { delete this[key]; } };
  const element = { id: "party", style, addEventListener: on, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, getBoundingClientRect: () => rect };
  globalThis.localStorage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } };
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: on };
  const fire = (type, event = {}) => listeners[type].forEach((fn) => fn({ button: 0, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, target: { closest: () => null }, ...event }));
  return { element, style, classes, stored, fire };
}

test("dropped in the lower half, a growing panel keeps its bottom edge and reads from the bottom", () => {
  const rect = { left: 100, top: 700, width: 212, height: 300, bottom: 1000 };
  const { element, style, classes, stored, fire } = growing(rect);
  makeDraggable(element, { grows: true });
  fire("pointerdown", { clientX: 120, clientY: 710 });
  fire("pointermove", { clientX: 130, clientY: 720 });
  assert.ok(classes.has("docker-from-bottom"), "while it is dragged there too");
  fire("pointerup");
  assert.deepEqual(JSON.parse(stored["pf2e-docker.position.party"]), { x: 100, b: 80 });
  assert.equal(style.bottom, "calc(80px / var(--docker-zoom, 1))");
  assert.equal(style.top, "auto");
});

test("in the upper half it hangs from its top as before; a panel that doesn't grow never flips", () => {
  const top = growing({ left: 100, top: 100, width: 212, height: 300, bottom: 400 });
  makeDraggable(top.element, { grows: true });
  top.fire("pointerdown", { clientX: 120, clientY: 110 });
  top.fire("pointermove", { clientX: 130, clientY: 120 });
  top.fire("pointerup");
  assert.deepEqual(JSON.parse(top.stored["pf2e-docker.position.party"]), { x: 100, y: 100 });
  assert.ok(!top.classes.has("docker-from-bottom"));
  const plain = growing({ left: 100, top: 700, width: 212, height: 300, bottom: 1000 });
  makeDraggable(plain.element);
  plain.fire("pointerdown", { clientX: 120, clientY: 710 });
  plain.fire("pointermove", { clientX: 130, clientY: 720 });
  plain.fire("pointerup");
  assert.deepEqual(JSON.parse(plain.stored["pf2e-docker.position.party"]), { x: 100, y: 700 });
});

test("a stored bottom spot is put back from the bottom, on screen", () => {
  const { element, style, classes } = growing({ width: 212, height: 300 }, { "pf2e-docker.position.party": JSON.stringify({ x: 100, b: 80 }) });
  makeDraggable(element, { grows: true });
  assert.equal(style.bottom, "calc(80px / var(--docker-zoom, 1))");
  assert.ok(classes.has("docker-from-bottom"));
});

test("the party frames grow, and read from the bottom when they hang from it", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /#pf2e-docker-party\.docker-from-bottom[^{]*\{[^}]*flex-direction: column-reverse/);
  assert.match(readFileSync(new URL("../scripts/ui/party.js", import.meta.url), "utf8"), /static GROWS = true/);
});

test("the dock keeps its width from creature to creature: without a side panel the bar takes its room", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /#pf2e-docker-dock:has\(\.docker-no-rail\)(:has\(\.docker-names\))? \{ --docker-spare/, "no narrower dock for a creature without reactions");
  assert.match(css, /\.docker-no-rail \.docker-compact \{[^}]*grid-template-columns: repeat\(5, minmax\(50px, 1fr\)\)/);
  assert.match(css, /\.docker-no-rail \.docker-compact\.docker-paged \{[^}]*grid-template-columns: repeat\(5, minmax\(50px, 1fr\)\) 18px/);
});

test("a card's roll and range share its second line: only the name itself is a line of its own", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-card-name:has\(small\) > b:first-child \{ display: block;/);
  assert.doesNotMatch(css, /\.docker-card-name:has\(small\) b:first-child/);
});

test("the spell ranks take a narrower column than the other groups' names", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-k-spells \.docker-group \{ grid-template-columns: 66px minmax\(0, 1fr\); \}/);
});

test("a passive is a plain tile, an aura tinted", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-wrap \.docker-card\.docker-aura \{[^}]*var\(--docker-aura\)/);
});

test("a panel nobody moved stays where the styles put it", () => {
  globalThis.localStorage = { getItem: () => null };
  const heard = {};
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: (type, fn) => { heard[type] = fn; } };
  const style = { removeProperty(key) { delete this[key]; } };
  makeDraggable({ id: "q", style, addEventListener: () => {}, getBoundingClientRect: () => ({ width: 300, height: 100 }) });
  heard.resize();
  assert.equal(style.left, undefined);
});

test("party frames beside the dock: left of it, bottom-aligned; above it when there's no room on the left", async () => {
  const { besideDock } = await import("../scripts/ui/overlay.js");
  const view = { width: 1920, height: 1000 };
  const dock = { left: 700, right: 1300, top: 800, bottom: 980 };
  assert.deepEqual(besideDock(dock, { width: 200, height: 150 }, view, 70), { x: 700 - 6 - 200, b: 20 }, "left of the dock, same bottom");
  const corner = { left: 80, right: 680, top: 800, bottom: 980 };
  assert.deepEqual(besideDock(corner, { width: 200, height: 150 }, view, 70), { x: 680 + 6, b: 20 }, "in the corner: right of it, same bottom");
  assert.deepEqual(besideDock(corner, { width: 200, height: 150 }, view, 70, 800), { x: 80, b: 1000 - 800 + 6 }, "no room either side: on top of it, same left");
  assert.equal(besideDock(null, { width: 200, height: 150 }, view, 70), null, "no dock, nothing to pin to");
});

test("a pinned overlay can't be dragged or moved back by a window resize", () => {
  const listeners = {};
  const element = { id: "x", style: { removeProperty() {}, setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 50 }), addEventListener: (type, fn) => { listeners[type] = fn; } };
  const owner = { pinned: true };
  const place = makeDraggable(element, owner);
  assert.equal(typeof place.reapply, "function", "gives back a way to return to its own spot");
});

test("the room the party frames take is their widest part: the GM's strip can be wider than the frames", async () => {
  const { spanOf } = await import("../scripts/ui/overlay.js");
  const parts = [{ left: 22, right: 290, top: 40, bottom: 260 }, { left: 22, right: 372, top: 262, bottom: 298 }];
  assert.deepEqual(spanOf(parts), { width: 350, height: 258 });
  assert.deepEqual(spanOf([]), { width: 0, height: 0 });
});

test("the dock's top edge stays one line: word tabs give way before the grip and corner wrap under", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-heads \{ display: flex; flex-wrap: nowrap;/);
  assert.match(css, /\.docker-wrap \.docker-tabs > button \{[^}]*min-width: 0;[^}]*text-overflow: ellipsis;/);
  assert.match(css, /\.docker-mode-tabs, \.docker-grip, \.docker-wrap \.docker-tabs > button:has\(> i:only-child\) \{ flex-shrink: 0; \}/);
});

test("with a handle, only the handle moves it, and a lock keeps even that from moving it", () => {
  const { fire, on, element } = overlay({ left: 300, top: 150, width: 300, height: 200 });
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, addEventListener: on };
  let locked = false;
  makeDraggable(element, { handle: ".docker-party-grip", locked: () => locked });
  const onRow = { closest: (s) => (s.includes("[data-actor]") ? {} : null) };
  fire("pointerdown", { clientX: 320, clientY: 170, target: onRow });
  fire("pointermove", { clientX: 360, clientY: 200 });
  fire("pointerup", {});
  assert.equal(element.style.left, undefined, "a row doesn't move it");
  const onGap = { closest: () => null };
  fire("pointerdown", { clientX: 320, clientY: 170, target: onGap });
  fire("pointermove", { clientX: 360, clientY: 200 });
  fire("pointerup", {});
  assert.equal(element.style.left, undefined, "nor a gap between rows");
  const onGrip = { closest: (s) => (s === ".docker-party-grip" ? {} : null) };
  locked = true;
  fire("pointerdown", { clientX: 320, clientY: 170, target: onGrip });
  fire("pointermove", { clientX: 360, clientY: 200 });
  fire("pointerup", {});
  assert.equal(element.style.left, undefined, "locked, not even the grip");
  locked = false;
  fire("pointerdown", { clientX: 320, clientY: 170, target: onGrip });
  fire("pointermove", { clientX: 360, clientY: 200 });
  assert.equal(element.style.left, "calc(340px / var(--docker-zoom, 1))", "the grip moves it");
  fire("pointerup", {});
  delete globalThis.localStorage;
  delete globalThis.window;
});

test("the party list moves from anywhere but the DC box and the lock, and can be locked", () => {
  const src = readFileSync(new URL("../scripts/ui/party.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /docker-party-grip|handle =/);
  assert.match(src, /grabs = \(target\) => !target\.closest\("input, \[data-party-lock\], \.docker-scale-grip"\)/);
  assert.match(src, /locked = \(\) => readLock\(\)/);
});

test("an overlay's grabs() decides where a drag may start", () => {
  const src = readFileSync(new URL("../scripts/ui/overlay.js", import.meta.url), "utf8");
  assert.match(src, /owner\.grabs \? owner\.grabs\(event\.target\)/);
});

test("the chat's pop-ups and input make room for the dice tray, not for one moved into the scene", () => {
  const view = { height: 950 };
  const column = { left: 1236, right: 1536, bottom: 950, width: 300 };
  assert.equal(chatLift(column, { left: 1284, right: 1540, top: 880, width: 256 }, view), 78);
  assert.equal(chatLift(column, { left: 900, right: 1156, top: 880, width: 256 }, view), 0, "beside it");
  assert.equal(chatLift(column, { left: 1284, right: 1540, top: 300, width: 256 }, view), 0, "moved up");
  assert.equal(chatLift({ ...column, width: 0 }, { left: 1284, right: 1540, top: 880, width: 256 }, view), 0, "the sidebar is open");
  assert.equal(chatLift(undefined, { left: 1284, right: 1540, top: 880, width: 256 }, view), 0);
});
