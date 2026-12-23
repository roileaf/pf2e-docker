// Docker's tooltips open almost at once, instead of after Foundry's half-second wait.
import test from "node:test";
import assert from "node:assert/strict";
import { quickTips } from "../scripts/ui/quick-tips.js";

function setup() {
  const handlers = {};
  const root = { addEventListener: (type, fn) => { handlers[type] = fn; } };
  const queue = [];
  const timers = {
    setTimeout: (fn, ms) => { queue.push({ fn, ms }); return queue.length; },
    clearTimeout: (id) => { if (queue[id - 1]) queue[id - 1].fn = null; },
  };
  const shown = [];
  const tooltip = { element: null, cleared: 0, clearPending() { this.cleared += 1; }, activate(el) { this.element = el; shown.push(el); } };
  quickTips(root, tooltip, { delay: 80, timers });
  const run = () => { for (const job of queue.splice(0)) job.fn?.(); };
  return { handlers, queue, tooltip, shown, run };
}

const el = ({ tip = true, docker = true } = {}) => ({
  isConnected: true,
  matches: (selector) => selector === "[data-tooltip]" && tip,
  closest: (selector) => (selector === "[class*='docker-']" && docker ? {} : null),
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
