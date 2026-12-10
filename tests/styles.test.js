// The stylesheet is one file for everything. Losing part of it breaks more than looks: an overlay that isn't
// taken out of the page's flow pushes Foundry's whole interface aside.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of every top-level rule for exactly this selector. */
const rule = (selector) => [...css.matchAll(/(?<=^|\})\s*([^{}@]+)\{([^{}]*)\}/g)]
  .filter(([, selectors]) => selectors.split(",").some((s) => s.trim() === selector)).map(([, , body]) => body).join(";");

test("everything put on the page itself floats above it", () => {
  for (const selector of ["#pf2e-docker-dock", ".docker-overlay", ".docker-menu", ".docker-detail", ".docker-search", ".docker-target", ".docker-tag", ".docker-hp-pop", ".docker-plan-add"]) {
    assert.match(rule(selector), /position:\s*fixed/, selector);
  }
});

test("the plan's + jumps from button to button: Foundry would slide it for half a second", () => {
  assert.match(rule(".docker-plan-add"), /transition:\s*none/);
});

test("every block is closed and no section is there twice", () => {
  let depth = 0;
  for (const char of css) {
    depth += char === "{" ? 1 : char === "}" ? -1 : 0;
    assert.ok(depth >= 0 && depth <= 2, "unbalanced braces");
  }
  assert.equal(depth, 0);
  for (const selector of [".docker-strikes", ".docker-rail-row .docker-art", ".docker-wrap .range-finder-btn", ".docker-rb", ".docker-pm"]) {
    const count = [...css.matchAll(/^([^\s{}@][^{}@\n]*)\{/gm)].filter(([, s]) => s.trim() === selector).length;
    assert.equal(count, 1, selector);
  }
});

const dockCss = css.slice(0, css.indexOf(".docker-trait {"));

test("by default the dock wears Foundry's charcoal glass; the slate theme keeps the original colours", () => {
  const base = rule("#pf2e-docker-dock");
  assert.match(base, /--docker-panel:\s*var\(--color-cool-5-90, rgba\(16, 16, 19, 0\.88\)\)/);
  assert.match(base, /--docker-panel-2:\s*rgba\(28, 28, 33, 0\.86\)/);
  assert.match(base, /--docker-line:\s*rgba\(255, 255, 255, 0\.14\)/);
  assert.match(base, /--docker-line-hi:\s*rgba\(255, 255, 255, 0\.28\)/);
  assert.match(base, /--docker-fg:\s*#f0ece2/);
  assert.match(base, /--docker-muted:\s*#a8a49c/);
  assert.match(base, /--docker-brass:\s*#d9b56c/);
  assert.match(rule(".docker-dock"), /backdrop-filter:\s*blur\(6px\)/);
  const slate = [...css.matchAll(/(?<=^|\})\s*([^{}@]+)\{([^{}]*)\}/g)].find(([, s]) => s.includes('[data-docker-theme="slate"]') && s.includes(".docker-theme-slate") && s.includes("#pf2e-docker-dock"));
  assert.ok(slate, "a slate rule for the dock and the overlays");
  for (const colour of ["#0d1016", "#151a23", "#1f2632", "#364052", "#7d8aa3"]) assert.ok(slate[2].includes(colour), colour);
});

test("an open drawer is its own floating panel, a little above the dock", () => {
  const drawer = rule(".docker-drawer");
  assert.match(drawer, /margin-bottom:\s*6px/);
  assert.match(drawer, /border:\s*1px solid/);
  assert.match(drawer, /backdrop-filter:\s*blur\(8px\)/);
  assert.match(drawer, /box-shadow:/);
  assert.match(drawer, /pointer-events:\s*auto/, "it is outside the dock, which is what takes the pointer");
  assert.match(rule('.docker-resize[data-edge="n"]'), /top:\s*-4px/);
});

test("cost glyphs and attack penalties follow the name they belong to instead of hugging the far edge", () => {
  assert.doesNotMatch(rule(".docker-chip > .docker-cost") + rule(".docker-chip-slow > .docker-map-tag"), /margin-left:\s*auto/);
  assert.match(rule(".docker-card-name"), /flex:\s*0 1 auto/, "a name that doesn't grow leaves the cost next to it");
});

test("the dock's corners are tight: no pills, nothing rounder than 5px but circles", () => {
  for (const [, value] of dockCss.matchAll(/border-radius:\s*([^;]+);/g)) {
    for (const part of value.split(/\s+/)) assert.ok(part === "50%" || parseFloat(part) <= 5, `border-radius ${value}`);
  }
  assert.match(rule(".docker-dock"), /border-radius:\s*5px/);
  assert.match(rule(".docker-wrap .docker-plan-step"), /border-radius:\s*4px/);
});

test("the theme setting lands on the page for the stylesheet", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
  const { applyDockTheme } = await import("../scripts/ui/dock.js");
  const classes = new Set();
  const body = { dataset: {}, classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } };
  applyDockTheme("slate", body);
  assert.equal(body.dataset.dockerTheme, "slate");
  assert.ok(classes.has("docker-theme-slate"));
  applyDockTheme("foundry", body);
  assert.equal(body.dataset.dockerTheme, "foundry");
  assert.ok(!classes.has("docker-theme-slate"));
  applyDockTheme(undefined, body);
  assert.equal(body.dataset.dockerTheme, "foundry", "anything else is the default");
});

test("nothing a drawer shows is styled through .docker-dock, which no longer holds the drawer", () => {
  assert.doesNotMatch(css, /\.docker-dock\s+[.#\w[]/);
});
