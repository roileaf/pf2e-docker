// Docker's tooltips open almost at once, instead of after Foundry's half-second wait.
import test from "node:test";
import assert from "node:assert/strict";
import { clearSide, isDockerTip, quickTips, tipCard } from "../scripts/ui/quick-tips.js";

function setup() {
  const handlers = {};
  const root = { addEventListener: (type, fn) => { handlers[type] = fn; } };
  const queue = [];
  const timers = {
    setTimeout: (fn, ms) => { queue.push({ fn, ms }); return queue.length; },
    clearTimeout: (id) => { if (queue[id - 1]) queue[id - 1].fn = null; },
  };
  const shown = [];
  const looks = [];
  const tooltip = { element: null, cleared: 0, clearPending() { this.cleared += 1; }, activate(el, look) { this.element = el; shown.push(el); looks.push(look); } };
  quickTips(root, tooltip, { delay: 80, timers });
  const run = () => { for (const job of queue.splice(0)) job.fn?.(); };
  return { handlers, queue, tooltip, shown, looks, run };
}

const el = ({ tip = true, docker = true, text = "", own = false } = {}) => ({
  isConnected: true,
  dataset: { tooltip: text },
  matches: (selector) => selector === "[data-tooltip], [data-tooltip-text]" && tip,
  closest: (selector) => ((selector === "[class*='docker-']:not(body)" && docker) || (selector === "[data-tooltip-class]" && own) ? {} : null),
});

test("a Docker tooltip opens after a short pause, not Foundry's half second", () => {
  const { handlers, queue, shown, tooltip, run } = setup();
  const badge = el();
  handlers.pointerenter({ target: badge });
  assert.equal(queue[0].ms, 80);
  run();
  assert.deepEqual(shown, [badge]);
  assert.equal(tooltip.cleared, 1, "Foundry's own slower wait is dropped");
});

test("a handle's tooltip waits longer, also when the pointer comes straight from another control", () => {
  const { handlers, queue, tooltip } = setup();
  const grip = el();
  grip.dataset.tipSlow = "";
  let closed = 0;
  Object.assign(tooltip, { element: grip, deactivate() { closed += 1; this.element = null; } });
  handlers.pointerenter({ target: grip });
  assert.equal(queue[0].ms, 900);
  assert.deepEqual([closed, tooltip.cleared], [1, 1], "Foundry's own are dropped at once");
});

test("leaving before the pause ends opens nothing", () => {
  const { handlers, shown, run } = setup();
  const badge = el();
  handlers.pointerenter({ target: badge });
  handlers.pointerleave({ target: badge });
  run();
  assert.deepEqual(shown, []);
});

test("a press before the pause ends opens nothing over the menu it opens", () => {
  const { handlers, shown, run } = setup();
  handlers.pointerenter({ target: el() });
  handlers.pointerdown({});
  run();
  assert.deepEqual(shown, []);
});

test("other modules' tooltips keep Foundry's timing", () => {
  const { handlers, queue } = setup();
  handlers.pointerenter({ target: el({ docker: false }) });
  handlers.pointerenter({ target: el({ tip: false }) });
  assert.equal(queue.length, 0);
});

test("a tooltip already showing for the element is left alone", () => {
  const { handlers, shown, tooltip, run } = setup();
  const badge = el();
  tooltip.element = badge;
  handlers.pointerenter({ target: badge });
  run();
  assert.deepEqual(shown, []);
});

test("a Docker tooltip has Docker's look, one with a class of its own keeps that", () => {
  const show = (options) => {
    const { handlers, looks, run } = setup();
    handlers.pointerenter({ target: el(options) });
    run();
    return looks[0];
  };
  assert.deepEqual(show({ text: "Rest" }), { cssClass: "docker-tip" });
  assert.deepEqual(show({ text: "<b>x</b>", own: true }), {});
  assert.equal(show({ text: "+12<br>Out of reach" }).html, '<div class="docker-tip-title">+12</div><div class="docker-tip-line">Out of reach</div>');
  assert.equal(tipCard("One line"), null);
  assert.doesNotMatch(tipCard(`${"long ".repeat(20)}<br>x`), /docker-tip-title/, "a long first line is no title");
});

test("the page's own body, which carries Docker's theme, makes nothing a Docker tooltip", () => {
  const asked = [];
  isDockerTip({ matches: () => true, closest: (selector) => { asked.push(selector); return null; } });
  assert.deepEqual(asked, ["[class*='docker-']:not(body)"]);
});

test("a tooltip that covers its own button goes to the first side with room", () => {
  const box = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
  const screen = { width: 1000, height: 600 };
  assert.equal(clearSide(box(400, 500, 200, 30), box(480, 540, 40, 40), screen), null, "already clear");
  assert.equal(clearSide(box(400, 565, 200, 30), box(480, 555, 40, 40), screen), "UP", "at the bottom of the screen");
  assert.equal(clearSide(box(400, 5, 200, 30), box(480, 10, 40, 40), screen), "DOWN", "at the top");
  assert.equal(clearSide(box(5, 5, 200, 580), box(10, 200, 40, 40), screen), "RIGHT", "too tall for above and below");
  assert.equal(clearSide(box(795, 5, 200, 580), box(950, 200, 40, 40), screen), "LEFT");
  assert.equal(clearSide(box(5, 5, 990, 590), box(500, 300, 40, 40), screen), null, "nowhere better");
});

test("a tooltip moved from one button to the next gets Docker's look too, and is moved off the button", () => {
  const { handlers, looks, tooltip } = setup();
  const rect = (left, top, w, h) => () => ({ left, top, right: left + w, bottom: top + h });
  const button = { ...el({ text: "Rest" }), getBoundingClientRect: rect(480, 555, 40, 40), ownerDocument: { defaultView: { innerWidth: 1000, innerHeight: 600 } } };
  const sides = [];
  Object.assign(tooltip, { element: button, tooltip: { getBoundingClientRect: rect(400, 565, 200, 30) }, _setAnchor: (side) => sides.push(side) });
  handlers.pointerenter({ target: button });
  assert.deepEqual(looks, [{ cssClass: "docker-tip" }]);
  assert.deepEqual(sides, ["UP"]);
});
