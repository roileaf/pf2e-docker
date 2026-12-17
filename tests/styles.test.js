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

test("a roll that will hardly succeed isn't green", () => {
  assert.doesNotMatch(rule(".docker-need"), /--docker-good/);
  for (const [odds, colour] of [["good", "good"], ["fair", "warn"], ["poor", "bad"]]) assert.match(rule(`.docker-need[data-odds="${odds}"]`), new RegExp(`--docker-${colour}`));
});

test("a squeezed tab ends in … instead of showing its middle: Foundry makes buttons centred flex boxes", () => {
  const body = rule(".docker-wrap .docker-tabs > button");
  assert.match(body, /display:\s*block/);
  assert.match(body, /text-overflow:\s*ellipsis/);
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

test("every kind of thing has a colour of its own", () => {
  const colours = [...css.matchAll(/^\.docker-k-(\w+) \{ --k: (#[0-9a-f]{6}); \}/gm)];
  assert.deepEqual(colours.map((m) => m[1]).sort(), ["actions", "exploration", "inventory", "journals", "macros", "reactions", "skills", "spells", "strikes"]);
  assert.equal(new Set(colours.map((m) => m[2])).size, colours.length);
});

test("the plan stays on one line: long names give way, the next step's never", () => {
  assert.match(css, /\.docker-planned, \.docker-planned > \.docker-plan \{[^}]*flex-wrap: nowrap/);
  assert.match(css, /\.docker-wrap \.docker-planned \.docker-plan-step \{[^}]*flex: 0 1 auto[^}]*min-width: 0/);
  assert.match(css, /\.docker-planned \.docker-plan-step\.docker-next \{[^}]*flex-shrink: 0;/);
});

test("icons come from Foundry's classes: its icon font changes name with each version", () => {
  assert.doesNotMatch(css, /Font ?Awesome/i);
  const dock = readFileSync(new URL("../scripts/ui/dock.js", import.meta.url), "utf8");
  assert.match(dock, /icon: "fa-solid fa-sword", cls: "docker-aid-strike"/);
  assert.match(dock, /items: choices\.map\(\(\{ value, label, icon, cls \}\) => \(\{ value, label, icon, cls \}\)\)/);
});

test("no coloured line above the tabs", () => {
  for (const [rule] of css.matchAll(/\.docker-wrap \.docker-tabs > button[^{]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /border-top(?:-color)?:/);
});

test("a drawer is as tall as what is in it, up to the height you drag it to", () => {
  const place = readFileSync(new URL("../scripts/ui/dock-place.js", import.meta.url), "utf8");
  assert.match(place, /pane\.style\.maxHeight = /);
  assert.doesNotMatch(place, /pane\.style\.height = /);
});
