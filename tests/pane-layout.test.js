// The drawers: as much as possible in view. Group names stand beside their tiles, not above them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dockHtml } from "../scripts/ui/dock-view.js";
import { movesWith } from "../scripts/foundry/actor-data.js";

const data = (extra = {}) => ({ name: "Kael", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], ...extra });
const groups = (html) => html.split('class="docker-group"').slice(1);

test("your own actions are one group: by cost, then reactions, free actions and the rest", () => {
  const own = [["Shield Block", "R"], ["Sudden Charge", "2"], ["Passive", ""], ["Quick Draw", "F"], ["Feint", "1"]].map(([name, glyph], i) => ({ id: `a${i}`, name, glyph, img: "a.webp" }));
  const html = groups(dockHtml(data({ actions: own, basicActions: [{ slug: "stride", name: "Stride", glyph: "1" }] }), { tab: "actions" }));
  assert.equal(html.length, 2);
  assert.match(html[0], /<h4>YourActions<\/h4>/);
  assert.deepEqual([...html[0].matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]), ["Feint", "Sudden Charge", "Shield Block", "Quick Draw", "Passive"]);
  assert.match(html[1], /Groups\.Movement/);
  assert.match(groups(dockHtml(data({ isNpc: true, actions: own }), { tab: "actions" }))[0], /<h4>Tabs\.abilities<\/h4>/);
});

test("a caster's only spell list needs no name; several do", () => {
  const entry = (name) => ({ id: name, name, groups: [{ id: "1", label: "1st Rank", uses: null, spells: [] }] });
  assert.doesNotMatch(dockHtml(data({ spells: [entry("Arcane Prepared")] }), { tab: "spells" }), /Arcane Prepared/);
  assert.match(dockHtml(data({ spells: [entry("Arcane Prepared"), entry("Focus")] }), { tab: "spells" }), /Arcane Prepared[\s\S]*Focus/);
});

test("burrowing and flying are offered to those who can", () => {
  const actions = ["stride", "fly", "burrow"].map((slug) => ({ slug }));
  const can = (speeds) => movesWith(actions, { system: { movement: { speeds } } }).map((a) => a.slug);
  assert.deepEqual(can({ land: { value: 25 }, fly: null }), ["stride"]);
  assert.deepEqual(can({ land: { value: 25 }, fly: { value: 40 } }), ["stride", "fly"]);
  assert.deepEqual(can({ burrow: { value: 10 } }), ["stride", "burrow"]);
});

test("tiles fill the width, however wide the dock is", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-grid \{[^}]*repeat\(auto-fill/);
  assert.doesNotMatch(css, /\.docker-grid, \.docker-skills/, "no fixed number of columns on narrow docks either");
});
