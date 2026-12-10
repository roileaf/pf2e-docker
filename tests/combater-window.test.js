// Combater's own window steps aside while the dock shows the turn, unless the user opened it.
import test from "node:test";
import assert from "node:assert/strict";
import { registerCombaterWindow } from "../scripts/ui/combater-window.js";

const DELAY = 10;
const settled = () => new Promise((resolve) => setTimeout(resolve, DELAY * 4));

function setup({ docked = true, settings = {} } = {}) {
  const hooks = {};
  const call = (name, ...args) => (hooks[name] ?? []).forEach((fn) => fn(...args));
  const state = { docked };
  globalThis.Hooks = { on: (name, fn) => (hooks[name] ??= []).push(fn), callAll: call };
  globalThis.game = {
    modules: { get: (id) => (id === "pf2e-combater" ? { active: true, api: { turn: { planTools: () => null } } } : null) },
    settings: { get: (_m, key) => settings[key] ?? true },
  };
  registerCombaterWindow({ dockShows: () => state.docked, delay: DELAY });
  const open = (refreshSource, over = {}) => {
    const classes = new Set();
    const panel = { refreshSource, closed: 0, element: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } }, close: async () => { panel.closed += 1; }, hidden: () => classes.has("docker-aside"), ...over };
    call("renderCombaterPanel", panel);
    return panel;
  };
  return { state, open, call };
}

test("a window Combater opened by itself is hidden at once and put away", async () => {
  const { open } = setup();
  for (const source of ["combat-turn", "ready"]) {
    const panel = open(source);
    assert.equal(panel.hidden(), true);
    await settled();
    assert.equal(panel.closed, 1, source);
  }
});

test("a window the user opened stays, also when the next turn refreshes it", async () => {
  const { open, call } = setup();
  const panel = open("keybinding");
  panel.refreshSource = "combat-turn";
  call("renderCombaterPanel", panel);
  await settled();
  assert.equal(panel.hidden(), false);
  assert.equal(panel.closed, 0);
});

test("without the dock the window stays, and goes once the dock appears", async () => {
  const { open, state, call } = setup({ docked: false });
  const panel = open("combat-turn");
  await settled();
  assert.equal(panel.hidden(), false);
  assert.equal(panel.closed, 0);
  state.docked = true;
  call("renderDock");
  assert.equal(panel.hidden(), true);
  await settled();
  assert.equal(panel.closed, 1);
});

test("the settings keep the window", async () => {
  for (const key of ["combaterWindowAside", "combaterEnabled"]) {
    const { open } = setup({ settings: { [key]: false } });
    const panel = open("combat-turn");
    await settled();
    assert.equal(panel.closed, 0, key);
  }
});

test("a choice being made on the map is never cut short", async () => {
  const { open } = setup();
  const panel = open("combat-turn", { _destinationPicker: {} });
  await settled();
  assert.equal(panel.closed, 0);
  panel._destinationPicker = null;
  await settled();
  assert.equal(panel.closed, 1);
});
