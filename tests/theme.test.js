// The colours everything is drawn in: slate, charcoal to go with Foundry's own dark interface, or one of ten more.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerSettings } from "../scripts/settings.js";
import { THEMES, applyTheme } from "../scripts/ui/theme.js";

const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*--docker-ink:[^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), colours: Object.fromEntries([...body.matchAll(/--docker-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])) }));
const [slate, charcoal] = blocks;
const ALL = ["slate", "charcoal", "crimson", "verdant", "midnight", "ember", "arcane", "glacier", "starfield", "abyssal", "parchment", "contrast"];

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("text is easy to read in every one", () => {
  assert.equal(blocks.length, ALL.length);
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

test("each reaches everything that floats over the page, under its own class, with every colour", () => {
  const names = (selector) => [...selector.matchAll(/[.#][\w-]+/g)].map((m) => m[0]).filter((name) => !THEMES.includes(name.replace(".docker-", ""))).sort();
  blocks.slice(1).forEach(({ selector }, i) => {
    assert.deepEqual(names(selector), names(slate.selector), THEMES[i]);
    assert.match(selector, new RegExp(`\\.docker-${THEMES[i]} `));
  });
  for (const { selector, colours } of blocks.slice(2)) assert.deepEqual(Object.keys(colours).sort(), Object.keys(slate.colours).sort(), selector.slice(0, 30));
});

test("the setting offers both by name, starts with slate and marks the page", () => {
  const registered = {};
  let chosen = "parchment";
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: (_m, key) => (key === "dockTheme" ? chosen : glass[key]) } };
  const glass = { dockGlass: false, dockGlassSolid: 70 };
  const style = {};
  registerSettings();
  assert.deepEqual([registered.dockGlass.default, registered.dockGlass.scope, registered.dockGlassSolid.scope], [false, "client", "client"], "glass is each person's own choice, off at first");
  const { choices, default: first, scope } = registered.dockTheme;
  assert.deepEqual([Object.keys(choices), first, scope], [ALL, "slate", "client"]);
  assert.deepEqual(THEMES, ALL.slice(1));
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  for (const key of [...Object.values(choices), registered.dockTheme.name, registered.dockTheme.hint]) assert.equal(typeof key.split(".").reduce((o, part) => o?.[part], lang), "string", key);
  const on = new Set();
  const body = { classList: { toggle: (name, yes) => (yes ? on.add(name) : on.delete(name)) }, style: { setProperty: (name, value) => { style[name] = value; } } };
  applyTheme(body);
  assert.deepEqual([...on], ["docker-parchment"]);
  chosen = "charcoal";
  applyTheme(body);
  assert.deepEqual([...on], ["docker-charcoal"], "one at a time");
  chosen = "slate";
  applyTheme(body);
  assert.equal(on.size, 0);
  glass.dockGlass = true;
  glass.dockGlassSolid = 55;
  applyTheme(body);
  assert.deepEqual([[...on], style["--docker-glass"]], [["docker-glass"], "55%"]);
  chosen = "contrast";
  applyTheme(body);
  assert.deepEqual([...on], ["docker-contrast"], "high contrast stays solid");
});
