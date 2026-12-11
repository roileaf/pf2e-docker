// Hover texts are Foundry's tooltips everywhere, never the browser's: one look, one at a time.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dockHtml, tip, tipHtml } from "../scripts/ui/dock-view.js";
import { attachDetails } from "../scripts/ui/details.js";
import { decorateVerdicts, verdictIndex } from "../scripts/ui/verdicts.js";

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

test("no file uses the browser's own tooltip", () => {
  const ui = new URL("../scripts/ui/", import.meta.url);
  for (const file of readdirSync(ui)) {
    const found = readFileSync(new URL(file, ui), "utf8").split(/\r?\n/).map((line, i) => [i + 1, line]).filter(([, line]) => /\btitle="|\.title\s*=[^=]/.test(line));
    assert.deepEqual(found.map(([n]) => `${file}:${n}`), []);
  }
});

test("Foundry reads a tooltip as HTML, so names stay text and lines break", () => {
  assert.equal(tipHtml("Rock <b> & \"Co\"\nClick"), "Rock &lt;b&gt; &amp; &quot;Co&quot;<br>Click");
  const value = tip("Rock <b>\nClick").match(/^data-tooltip="([^"]*)"$/)[1];
  assert.equal(unescape(value), "Rock &lt;b&gt;<br>Click");
});

const strike = { index: 0, slug: "sword", label: "Sword", ready: true, traits: [], hasDamage: true, formulas: { damage: "1d8" }, grade: { key: "high", ref: 12 }, variants: [{ index: 0, label: "+12" }, { index: 1, label: "+7" }] };
const data = { name: "Kael", levelLabel: "Level 5", img: "", ac: 20, hp: { value: 10, max: 10, temp: 0, ratio: 1, tone: "good" }, saves: [], strikes: [strike], actions: [], spells: [], skills: [], conditions: [], effects: [], hotbar: Array(10).fill(null), economy: { budget: 3, spent: 0, attacks: 0, reactionUsed: false }, moment: "turn", traits: [], toggles: [] };

test("the first attack says its name and its grade in one tooltip", () => {
  const html = dockHtml(data, { tab: "strikes" });
  const first = html.match(/<button[^>]*data-action="strike"[^>]*data-variant="0"[^>]*>/)[0];
  assert.equal(first.match(/data-tooltip=/g).length, 1);
  assert.match(first, /data-scale="high"/);
  assert.match(first, /data-tooltip="\+12&lt;br&gt;Scale\.high · \+12"/);
});

test("nothing has two hover texts, and a button of only a picture has a name", () => {
  for (const tab of ["strikes", "actions", "inventory", "skills", "macros"]) {
    const html = dockHtml(data, { tab });
    for (const [tag] of html.matchAll(/<[a-z]+ [^>]*>/g)) {
      assert.ok((tag.match(/ data-tooltip=/g) ?? []).length < 2, tag);
      assert.ok(!(/ data-detail="[^"]/.test(tag) && / data-tooltip=/.test(tag)), `the card says it: ${tag}`);
    }
    for (const [whole, attributes, inside] of html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)) {
      if (!/\p{L}/u.test(inside.replace(/<[^>]*>/g, "")) && !/[+−-]?\d/.test(inside.replace(/<[^>]*>/g, ""))) assert.match(attributes, /aria-label="[^"]/, whole);
    }
    assert.match(html, /data-action="addCondition"[^>]*aria-label=/);
    assert.match(html, /data-action="togglesMenu"[^>]*aria-label=|^(?![\s\S]*togglesMenu)/);
  }
});

test("Combater's verdict joins an attack's tooltip, once", () => {
  const button = { dataset: { tooltip: "+12", alt: "" } };
  const variants = { dataset: {}, classList: { add() {}, remove() {} }, querySelectorAll: () => [button] };
  const row = { querySelector: (q) => (q === "[data-strike-drag]" ? { dataset: { strikeDrag: "0" } } : variants), querySelectorAll: () => [] };
  const root = { querySelectorAll: (q) => (q === ".docker-strike" ? [row] : []) };
  const actor = { system: { actions: [{ slug: "sword", item: { id: "s" } }] } };
  const index = verdictIndex([{ kind: "strike", itemId: "s", slug: "sword", altUsage: "", state: "no", reasons: ["Out of <reach>"] }]);
  decorateVerdicts(root, actor, index, (k) => k);
  decorateVerdicts(root, actor, index, (k) => k);
  assert.equal(button.dataset.tooltip, "+12<br>Out of &lt;reach&gt;");
  decorateVerdicts(root, actor, new Map(), (k) => k);
  assert.equal(button.dataset.tooltip, "+12");
});

test("a label with its own tooltip inside a tile keeps the tile's card away", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const handlers = {};
  let asked = 0;
  attachDetails({ addEventListener: (type, fn) => { handlers[type] = fn; } }, () => { asked++; return null; });
  const label = {};
  const tile = { dataset: { detail: "item:x" }, contains: (e) => e === label, querySelector: () => null };
  const over = (tipped) => handlers.pointerover({ target: { closest: (q) => (q === "[data-detail]" ? tile : tipped) } });
  over(null);
  over(label);
  context.mock.timers.tick(1000);
  assert.equal(asked, 0);
  over(null);
  context.mock.timers.tick(1000);
  assert.equal(asked, 1, "back on the tile itself");
});