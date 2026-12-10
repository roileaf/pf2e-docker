// The drawers: as much as possible in view. Group names stand beside their tiles, not above them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dockHtml, isUntrainedSkill } from "../scripts/ui/dock-view.js";
import { movesWith } from "../scripts/foundry/actor-data.js";
import { slotFromElement } from "../scripts/ui/hotbar.js";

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

test("while exploring, the basic actions fold behind one button; your own stay", () => {
  const acts = { actions: [{ id: "a", name: "Battle Medicine", glyph: "1", img: "a.webp" }], basicActions: [{ slug: "delay", name: "Delay", glyph: "F" }, { slug: "stride", name: "Stride", glyph: "1" }] };
  const pane = (extra, ui = {}) => dockHtml(data({ ...acts, ...extra }), { tab: "actions", ...ui });
  assert.match(pane({ moment: "explore" }), /Battle Medicine[\s\S]*data-action="allBasics"[^>]*>ShowBasics \(2\)</);
  assert.doesNotMatch(pane({ moment: "explore" }), /data-slug="delay"/);
  assert.match(pane({ moment: "explore" }, { allBasics: true }), /HideBasics \(2\)[\s\S]*data-slug="delay"/);
  for (const moment of ["turn", "wait", "init", "dying"]) assert.match(pane({ moment }), /data-slug="delay"/, moment);
  assert.doesNotMatch(pane({ moment: "turn" }), /allBasics/);
  assert.match(pane({ moment: "explore", actions: [] }), /data-slug="delay"/, "with none of your own, the tab would be empty");
});

test("Delay and Ready leave the Actions tab when End turn's menu has them", () => {
  const acts = { basicActions: ["delay", "ready", "aid"].map((slug) => ({ slug, name: slug, glyph: "1" })) };
  const slugs = (extra) => [...dockHtml(data({ ...acts, ...extra }), { tab: "actions" }).matchAll(/data-action="basicAction" [^>]*data-slug="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(slugs({ moment: "turn", turnMenuHas: true }), ["aid"]);
  assert.deepEqual(slugs({ moment: "wait", turnMenuHas: true }), ["aid"]);
  assert.deepEqual(slugs({ moment: "turn", turnMenuHas: false }), ["aid", "delay", "ready"]);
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

const strike = (extra = {}) => ({ index: 0, label: "Staff", img: "s.webp", ready: true, traits: [{ label: "Reach" }], variants: [{ index: 0, label: "+8" }], hasDamage: true, formulas: { damage: "1d8 bludgeoning", critical: "2d8 bludgeoning" }, auxiliary: [], ...extra });
const strikesTab = (s) => dockHtml(data({ strikes: [s] }), { tab: "strikes" }).split('class="docker-strikes"')[1];
const textOf = (html) => html.replace(/<[^>]*>/g, "|");

test("a strike's damage button is the roll itself, written once; its attacks stand right under its name", () => {
  const html = strikesTab(strike());
  assert.equal(textOf(html).split("1d8 bludgeoning").length - 1, 1);
  assert.match(html, /data-action="damage"[^>]*data-label="Damage"[^>]*>1d8 bludgeoning<\/button>/);
  assert.match(html, /docker-strike-name[\s\S]*Staff[\s\S]*docker-strike-does"><div class="docker-variants/);
  assert.match(strikesTab(strike({ formulas: null })), /data-action="damage"[^>]*>Damage<\/button>/, "until the formula is worked out");
});

test("an opened strike takes the places below it, so its neighbours keep no hole under them", () => {
  const opened = (s, open = 0) => dockHtml(data({ strikes: [s] }), { tab: "strikes", openStrike: open });
  const hands = [{ index: 0, label: "Sheathe", annotation: "sheathe", glyph: "1", options: [] }];
  const alt = (label, index) => ({ index, label, variants: [{ index: 0, label: "+8" }], hasDamage: false });
  assert.match(opened(strike({ auxiliary: hands })), /docker-open"[^>]*style="grid-row: span 2"/);
  assert.match(opened(strike({ auxiliary: hands, altUsages: [alt("Thrown", 0), alt("Melee", 1)] })), /style="grid-row: span 3"/, "more choices, more places");
  assert.doesNotMatch(opened(strike({ auxiliary: hands }), null), /grid-row/);
});

test("a weapon not in hand: draw it, with what it would do beside the button", () => {
  const html = strikesTab(strike({ ready: false, auxiliary: [{ index: 0, label: "Draw (1H)", annotation: "draw", glyph: "1", options: [] }] }));
  assert.match(html, /docker-strike-does"><button[^>]*docker-go[\s\S]*Draw \(1H\)[\s\S]*<\/button><span[^>]*>1d8 bludgeoning</);
  assert.doesNotMatch(html, /data-action="damage"/);
});

test("a damage button dragged to the bar is still called damage", () => {
  const row = { querySelector: (q) => (q.includes("docker-strike-name") ? { textContent: "Staff" } : null) };
  const button = { dataset: { action: "damage", index: "0", alt: "", label: "Damage" }, textContent: "1d8 bludgeoning", firstChild: { textContent: "1d8 bludgeoning" }, querySelector: () => null, closest: () => row };
  const slot = slotFromElement(button);
  assert.equal(slot.label, "Staff Damage");
  assert.deepEqual(slot.dataset, { index: "0", alt: "" });
});

test("tiles fill the width, however wide the dock is", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-grid \{[^}]*repeat\(auto-fill/);
  assert.doesNotMatch(css, /\.docker-grid, \.docker-skills/, "no fixed number of columns on narrow docks either");
  assert.equal((css.match(/\.docker-strikes \{/g) ?? []).length, 1);
  assert.match(css, /\.docker-strikes \{[^}]*repeat\(auto-fill/);
  assert.equal((css.match(/\.docker-skills \{/g) ?? []).length, 1);
  assert.match(css, /\.docker-skills \{ columns: \d+px/, "skills stack in columns, so a short one isn't stretched to its neighbour's height");
});

const skillsPane = (extra, ui = {}) => dockHtml(data({ perception: 5, ...extra }), { tab: "skills", ...ui }).split('class="docker-pane"')[1];
const skillSet = [
  { slug: "acrobatics", label: "Acrobatics", mod: 2, rank: 0, trained: false, actions: [{ slug: "balance", name: "Balance", glyph: "1" }] },
  { slug: "athletics", label: "Athletics", mod: 9, rank: 2, trained: true, actions: [{ slug: "trip", name: "Trip", glyph: "1", attack: true }, { slug: "climb", name: "Climb", glyph: "1" }] },
];

test("untrained: rank 0 for a character, not in the stat block for a creature", () => {
  assert.equal(isUntrainedSkill({ rank: 0 }, false), true);
  assert.equal(isUntrainedSkill({}, false), true);
  assert.equal(isUntrainedSkill({ rank: 1, trained: false }, false), false);
  assert.equal(isUntrainedSkill({ rank: 0, trained: true }, true), false);
  assert.equal(isUntrainedSkill({ trained: false }, true), true);
});

test("a skill's actions stand one to a line under it, each still its own button", () => {
  const html = skillsPane({ skills: skillSet, economy: { attacks: 1 } });
  const athletics = html.split('data-slug="athletics"')[1].split("docker-skill-row")[0];
  assert.match(athletics, /^[^>]*><span><i class="docker-prof docker-prof-E">E<\/i>Athletics<\/span><b>\+9<\/b><\/button>\s*<div class="docker-chips">/);
  assert.match(athletics, /class="docker-chip " data-action="basicAction" data-slug="trip" data-statistic="athletics" data-detail="action:trip" data-attack="1"[^>]*>Trip<span class="action-glyph docker-cost ">1<\/span><span class="docker-map-tag"/);
  assert.match(athletics, /data-slug="climb"/);
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-chips \{ display: grid;/, "a list, not chips wrapping beside the name");
  assert.match(css, /\.docker-chip > \.docker-cost \{ margin-left: auto;/, "the cost on the right");
});

test("a character's untrained skills are dimmed, and one button hides them", () => {
  assert.match(skillsPane({ skills: skillSet }), /docker-skill-row docker-skill-untrained">\s*<button[^>]*data-slug="acrobatics"/);
  assert.match(skillsPane({ skills: skillSet }), /docker-skills-bar"><button[^>]*data-action="hideUntrained" aria-pressed="false"[^>]*>[\s\S]*UntrainedCount/);
  assert.doesNotMatch(skillsPane({ skills: skillSet }, { hideUntrained: true }), /acrobatics/);
  assert.match(skillsPane({ skills: skillSet }, { hideUntrained: true }), /data-action="hideUntrained" aria-pressed="true"/);
  assert.doesNotMatch(skillsPane({ skills: skillSet.slice(1) }), /hideUntrained/, "nothing to hide, no button");
});

test("a creature's skills outside its stat block start hidden, and show dimmed on request", () => {
  const npc = { isNpc: true, skills: skillSet };
  assert.doesNotMatch(skillsPane(npc), /acrobatics/);
  assert.match(skillsPane(npc), /data-action="hideUntrained" aria-pressed="true"/);
  assert.match(skillsPane(npc, { hideUntrained: false }), /docker-skill-untrained">\s*<button[^>]*data-slug="acrobatics"/);
  assert.doesNotMatch(skillsPane(npc, { hideUntrained: false }), /docker-skill-untrained">\s*<button[^>]*data-slug="athletics"/);
});

test("in a fight, the button for slow activities sits in the toolbar beside the filter", () => {
  const skills = [{ ...skillSet[0], actions: [{ slug: "earn-income", name: "Earn Income", glyph: "" }] }];
  assert.match(skillsPane({ moment: "turn", skills }), /docker-skills-bar">[\s\S]*data-action="hideUntrained"[\s\S]*data-action="allSkills" aria-pressed="false"/);
});
