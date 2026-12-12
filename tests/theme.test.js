// The colours everything is drawn in: slate, or charcoal to go with Foundry's own dark interface.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerSettings } from "../scripts/settings.js";
import { applyTheme } from "../scripts/ui/theme.js";

const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*--docker-ink:[^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), colours: Object.fromEntries([...body.matchAll(/--docker-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])) }));
const [slate, charcoal] = blocks;

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("text is easy to read in both", () => {
  assert.equal(blocks.length, 2);
  for (const { selector, colours } of blocks) {
    const all = { ...slate.colours, ...colours };
    for (const text of ["fg", "pale", "muted", "dim", "brass", "good", "warn", "bad", "arcane"]) {
      for (const ground of ["panel", "panel-2"]) assert.ok(contrast(all[text], all[ground]) >= 4.5, `${text} on ${ground}: ${contrast(all[text], all[ground]).toFixed(2)} (${selector.slice(-60)})`);
    }
    assert.ok(contrast(all.fg, all.raise) >= 4.5 && contrast(all.fg, all["raise-hi"]) >= 4.5);
  }
});

test("charcoal is grey, and replaces every blue-grey of slate", () => {
  const blue = (hex) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16);
  const greys = Object.entries(slate.colours).filter(([name, hex]) => !["arcane", "aura", "good"].includes(name) && blue(hex) > 5).map(([name]) => name);
  assert.ok(greys.length >= 10);
  for (const name of greys) {
    assert.ok(charcoal.colours[name], name);
    assert.ok(Math.abs(blue(charcoal.colours[name])) <= 12, name);
  }
});

test("no colour of slate is written anywhere else", () => {
  const rest = css.replace(/\{[^{}]*--docker-ink:[^{}]*\}/g, "");
  for (const hex of new Set(Object.values(slate.colours).filter((value) => /^#[0-9a-f]{6}$/.test(value)))) {
    if (hex === slate.colours.brass || hex === slate.colours.bad || hex === slate.colours.arcane) continue; // faded on the turn line, and the reactions' own colour
    assert.equal(rest.includes(hex), false, hex);
  }
});

test("both reach everything that floats over the page", () => {
  const names = (selector) => [...selector.matchAll(/[.#][\w-]+/g)].map((m) => m[0]).filter((name) => name !== ".docker-charcoal").sort();
  assert.deepEqual(names(charcoal.selector), names(slate.selector));
  assert.match(charcoal.selector, /\.docker-charcoal/);
});

test("the setting offers both by name, starts with slate and marks the page", () => {
  const registered = {};
  let chosen = "charcoal";
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: () => chosen } };
  registerSettings();
  const { choices, default: first, scope } = registered.dockTheme;
  assert.deepEqual([Object.keys(choices), first, scope], [["slate", "charcoal"], "slate", "client"]);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  for (const key of [...Object.values(choices), registered.dockTheme.name, registered.dockTheme.hint]) assert.equal(typeof key.split(".").reduce((o, part) => o?.[part], lang), "string", key);
  const on = new Set();
  const body = { classList: { toggle: (name, yes) => (yes ? on.add(name) : on.delete(name)) } };
  applyTheme(body);
  assert.deepEqual([...on], ["docker-charcoal"]);
  chosen = "slate";
  applyTheme(body);
  assert.equal(on.size, 0);
});
