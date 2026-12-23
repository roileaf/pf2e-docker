// The GM shows the players a button: it glows on their docks, and until they get there, what leads to it does.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { attachShown, guide, readWant, receiveShown, sendShown, thingAt, wayTo } = await import("../scripts/ui/show-players.js");

const act = (slug, extra = {}) => ({ slug, name: slug, glyph: "1", kind: "", attack: false, dc: null, ...extra });
const data = (extra = {}) => ({
  perception: 10, perceptionActions: [act("seek")], basicActions: [], moment: "turn", economy: { attacks: 0 },
  skills: [
    { slug: "athletics", label: "Athletics", mod: 13, rank: 2, trained: true, actions: [act("trip"), act("balance")] },
    { slug: "diplomacy", label: "Diplomacy", mod: 8, rank: 1, trained: true, actions: [act("request")] },
    { slug: "thievery", label: "Thievery", mod: -1, rank: 0, trained: true, actions: [act("steal")] },
    { slug: "dragon-lore", label: "Dragon Lore", mod: 6, rank: 1, trained: true, lore: true, actions: [] },
  ],
  ...extra,
});
/** A page that holds only what `there` lists; asking for anything else finds nothing. */
const page = (...there) => ({ one: (selector) => there.find((x) => selector === x) ?? null, named: ({ action, name }) => there.find((x) => x === `${action}:${name}`) ?? null });
const OPEN = (tab) => `[data-action="dockTab"][data-tab="${tab}"][aria-expanded="true"]`;
const TAB = (tab) => `[data-action="dockTab"][data-tab="${tab}"]`;
const trip = { tab: "skills", action: "basicAction", slug: "trip", named: false, name: "Trip" };
const TRIP = `.docker-pane [data-action="basicAction"][data-slug="trip"]`;
const want = (slug) => ({ ...trip, slug });

test("what leads there glows first: a folded dock, the tab, then the thing itself", () => {
  const fold = `.docker-folded [data-action="collapse"]`;
  assert.deepEqual(wayTo(trip, page(fold), data(), {}), { at: fold, last: false });
  assert.deepEqual(wayTo(trip, page(TAB("skills")), data(), {}), { at: TAB("skills"), last: false });
  assert.deepEqual(wayTo(trip, page(TAB("skills"), OPEN("skills"), TRIP), data(), {}), { at: TRIP, last: true });
});

test("in the Skills tab: the right group when another filter is on, then Show more", () => {
  const at = (slug, pick, extra) => wayTo(want(slug), page(OPEN("skills"), ...["hinder", "move", "talk", "hide"].map((g) => `[data-action="skillGroup"][data-group="${g}"]`), `[data-action="allSkills"]`), data(extra), { skillPick: { fight: pick } })?.at;
  assert.equal(at("request", "hinder"), `[data-action="skillGroup"][data-group="talk"]`);
  assert.equal(at("request", "by:athletics"), `[data-action="skillGroup"][data-group="talk"]`);
  assert.equal(at("balance", "hinder"), `[data-action="skillGroup"][data-group="move"]`);
  assert.equal(at("balance", "move"), `[data-action="allSkills"]`);
  assert.equal(at("steal", null), `[data-action="allSkills"]`);
  assert.equal(at("request", "talk", { skillLayout: { hidden: ["request"] } }), `[data-action="allSkills"]`, "also one they hid themselves");
  assert.equal(at("fly-a-kite", "hinder"), undefined, "nobody has that");
});

test("in the Spells tab: the tab inside it that has the spell", () => {
  const spells = data({ spells: [{ id: "a", groups: [{ spells: [{ name: "Fear" }] }] }, { id: "rituals", ritual: true, groups: [{ spells: [{ name: "Commune" }] }] }] });
  const way = (name, ui) => wayTo({ tab: "spells", action: "spell", slug: null, named: true, name }, page(OPEN("spells"), ...["spells", "rituals"].map((g) => `[data-action="spellView"][data-group="${g}"]`)), spells, ui);
  assert.deepEqual(way("Commune", {}), { at: `[data-action="spellView"][data-group="rituals"]`, last: false });
  assert.equal(way("Fear", { spellView: "rituals" }).at, `[data-action="spellView"][data-group="spells"]`);
  assert.equal(way("Wish", {}), null);
});

test("a skill glows on the line of skills, or the button it waits behind does", () => {
  const skill = (slug) => ({ tab: "skills", action: "skill", slug, named: false, name: slug });
  const shown = `.docker-pane .docker-skill:not([hidden])[data-action="skill"][data-slug="athletics"]`;
  assert.deepEqual(wayTo(skill("athletics"), page(OPEN("skills"), shown), data(), {}), { at: shown, last: true });
  const buttons = page(OPEN("skills"), `[data-action="skillStrip"]`, `[data-action="untrained"]`);
  assert.equal(wayTo(skill("thievery"), buttons, data(), {}).at, `[data-action="untrained"]`, "untrained, or no room for it");
  assert.equal(wayTo(skill("athletics"), buttons, data(), { hideSkillStrip: true }).at, `[data-action="skillStrip"]`);
  assert.equal(wayTo(skill("sailing-lore"), buttons, data(), {}), null);
});

test("other tabs: by name for what is one's own, and the basic actions behind their button", () => {
  const potion = { tab: "inventory", action: "consumable", slug: null, named: true, name: "Healing Potion" };
  assert.deepEqual(wayTo(potion, page(OPEN("inventory"), "consumable:Healing Potion"), data(), {}), { at: "consumable:Healing Potion", last: true });
  assert.equal(wayTo(potion, page(OPEN("inventory")), data(), {}), null);
  assert.equal(wayTo(potion, page(), data(), {}), null, "no such tab");
  const crawl = { tab: "actions", action: "basicAction", slug: "crawl", named: false, name: "Crawl" };
  assert.equal(wayTo(crawl, page(OPEN("actions"), `[data-action="allBasics"]`), data(), {}).at, `[data-action="allBasics"]`);
  const spells = { tab: "spells", action: "dockTab", slug: null, named: false, name: "Spells" };
  assert.deepEqual(wayTo(spells, page(TAB("spells")), data(), {}), { at: TAB("spells"), last: true });
});

/* ---------- what the GM points at ---------- */

const dockOf = (extra = {}) => ({
  actor: { hasPlayerOwner: true, name: "Rootfall" }, ui: {}, data: data(),
  element: { querySelector: (q) => (q === `[data-action="dockTab"][aria-expanded="true"]` ? { dataset: { tab: "skills" } } : null), querySelectorAll: () => [], addEventListener() {} }, ...extra,
});
/** A dock button; `inPane`: in the open drawer. */
function button(dataset, { inPane = true, text = "" } = {}) {
  const self = { dataset, textContent: text, querySelector: () => null, getAttribute: () => text };
  self.closest = (q) => (q === ".docker-pane" ? (inPane ? {} : null) : q.includes("data-action") ? self : null);
  return self;
}

test("a button becomes something every dock can look for", () => {
  assert.deepEqual(thingAt(button({ action: "basicAction", slug: "trip", label: "Trip" }), dockOf()), trip);
  assert.deepEqual(thingAt(button({ action: "dockTab", tab: "spells" }, { inPane: false, text: "Spells" }), dockOf()), { tab: "spells", action: "dockTab", slug: null, named: false, name: "Spells" });
  assert.deepEqual(thingAt(button({ action: "save", slug: "will", label: "Will" }, { inPane: false }), dockOf()), { tab: null, action: "save", slug: "will", named: false, name: "Will" });
  assert.deepEqual(thingAt(button({ action: "itemAction", id: "x", label: "Rage" }), dockOf()), { tab: "skills", action: "itemAction", slug: null, named: true, name: "Rage" });
  assert.deepEqual(thingAt(button({ hotbar: "3", does: "basicAction", detail: "action:trip" }, { inPane: false, text: "Trip" }), dockOf()), trip, "a slot on the bar leads to the tab: the players' bars are their own");
  assert.equal(thingAt(null, dockOf()), null);
});

test("everything else on the dock can be shown too", () => {
  const plain = (dataset, opts) => thingAt(button(dataset, { inPane: false, ...opts }), dockOf());
  // A slot on the bar leads to where the thing lives in the drawer.
  assert.deepEqual(plain({ hotbar: "3", does: "strikeAny", detail: "strike:0" }, { text: "Axe" }), { tab: "strikes", action: "strike", slug: null, named: true, name: "Axe" });
  assert.deepEqual(plain({ hotbar: "4", does: "spell", detail: "spell:abc" }, { text: "Heal" }), { tab: "spells", action: "spell", slug: null, named: true, name: "Heal" });
  assert.deepEqual(plain({ hotbar: "5", does: "skill", detail: "skill:athletics" }, { text: "Athletics" }), { tab: "skills", action: "skill", slug: "athletics", named: false, name: "Athletics" });
  assert.deepEqual(plain({ hotbar: "6", does: "save", detail: "save:will" }, { text: "Will" }), { tab: null, action: "save", slug: "will", named: false, name: "Will" });
  // Buttons that aren't things to drag: mode tabs, pages, side panel rows, glyphs, filters.
  assert.deepEqual(plain({ action: "barMode", mode: "combat" }, { text: "Combat bar" }), { tab: null, action: "barMode", slug: "combat", by: "mode", named: false, name: "Combat bar" });
  assert.deepEqual(plain({ action: "glyph", index: "1" }, { text: "Actions" }), { tab: null, action: "glyph", slug: null, named: false, name: "Actions" });
  assert.deepEqual(plain({ action: "reaction", rail: "0", slug: "shield-block" }, { text: "Shield Block" }), { tab: null, action: "reaction", slug: "shield-block", named: false, name: "Shield Block" });
  assert.deepEqual(thingAt(button({ action: "skillGroup", group: "move" }, { text: "Move" }), dockOf()), { tab: "skills", action: "skillGroup", slug: "move", by: "group", named: false, name: "Move" });
  // What belongs to this creature alone has no match elsewhere.
  assert.equal(plain({ action: "lookAt", uuid: "Actor.x" }, { text: "Ann" }), null);
  assert.equal(plain({ action: "unknownThing", id: "abc" }, { text: "?" }), null);
});

test("found again by the same mark on the players' docks", () => {
  const mode = { tab: null, action: "barMode", slug: "combat", by: "mode", named: false, name: "Combat bar" };
  const MODE = `[data-action="barMode"][data-mode="combat"]:not(.docker-pane *)`;
  assert.deepEqual(wayTo(mode, page(MODE), data(), {}), { at: MODE, last: true });
  assert.deepEqual(readWant(mode), mode);
  assert.equal(readWant({ ...mode, by: "x y" }), null);
  const strike = { tab: "strikes", action: "strike", slug: null, named: true, name: "Axe" };
  assert.equal(wayTo(strike, page(TAB("strikes")), data(), {}).at, TAB("strikes"));
});

test("a monster's own abilities, items and lores aren't given away", () => {
  const dragon = dockOf({ actor: { hasPlayerOwner: false, name: "Dragon" } });
  assert.equal(thingAt(button({ action: "itemAction", id: "x", label: "Dragon Breath" }), dragon), null);
  assert.equal(thingAt(button({ action: "condition", slug: "frightened", label: "Frightened" }, { inPane: false }), dragon), null);
  assert.equal(thingAt(button({ action: "skill", slug: "dragon-lore", label: "Dragon Lore" }), dragon), null);
  assert.equal(thingAt(button({ action: "basicAction", slug: "trip", label: "Trip" }), dragon).slug, "trip");
});

test("what arrives is checked before it is used", () => {
  assert.deepEqual(readWant(trip), trip);
  assert.equal(readWant({ ...trip, slug: 'x"], body' }), null);
  assert.equal(readWant({ ...trip, tab: "a b" }), null);
  assert.equal(readWant({ ...trip, name: 5 }), null);
  assert.equal(readWant({ stop: true }), null);
  assert.equal(readWant(null), null);
  assert.equal(readWant({ ...trip, name: "x".repeat(500) }).name.length, 80);
});

/* ---------- sending and ending it ---------- */

function world(users = []) {
  const said = [];
  globalThis.game = { settings: { get: () => true }, i18n: { localize: (k) => k.split(".").slice(2).join(".") }, users };
  globalThis.ui = { notifications: { info: (m) => said.push(m), warn: (m) => said.push(m) } };
  return said;
}

test("every player online gets it, GMs don't; a second press stops it", () => {
  const sent = [];
  const user = (name, extra = {}) => ({ name, active: true, isGM: false, query: async (_q, what) => void sent.push([name, what]), ...extra });
  world([user("Ann"), user("Bo", { active: false }), user("Gia", { isGM: true })]);
  const dock = dockOf();
  sendShown(dock, trip);
  assert.deepEqual(sent, [["Ann", trip]]);
  assert.deepEqual(dock.showing, trip);
  sendShown(dock, trip);
  assert.deepEqual(sent[1], ["Ann", { stop: true }]);
  assert.equal(dock.showing, null);
});

test("with no player online the GM is told, and nothing is marked", () => {
  const said = world([{ active: true, isGM: true }]);
  const dock = dockOf();
  sendShown(dock, trip);
  assert.deepEqual([said.length, dock.showing ?? null], [1, null]);
});

test("a player gets the glow, unless they turned it off; stopping ends it", () => {
  world();
  const dock = dockOf();
  receiveShown(dock, trip);
  assert.deepEqual(dock.glowing, trip);
  receiveShown(dock, { stop: true });
  assert.equal(dock.glowing, null);
  globalThis.game.settings.get = (_m, key) => key !== "gmGlowShow";
  receiveShown(dock, trip);
  assert.equal(dock.glowing, null);
  receiveShown(null, trip);
});

test("pressing the shown button ends the glow; pressing on the way doesn't", () => {
  world();
  const handlers = {};
  const classes = () => ({ add() {}, remove() {} });
  const it = { classList: classes(), contains: (x) => x === it, scrollIntoView() {} };
  const tab = { ...it, contains: (x) => x === tab };
  let open = false;
  const dock = dockOf({ element: {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    querySelectorAll: () => [],
    querySelector: (q) => (q.includes("dockTab") ? (q.includes("expanded") && !open ? null : tab) : q.includes(`"trip"`) ? it : null),
  } });
  attachShown(dock);
  receiveShown(dock, trip);
  handlers.click({ target: tab });
  assert.deepEqual(dock.glowing, trip);
  open = true;
  guide(dock);
  handlers.click({ target: it });
  assert.equal(dock.glowing, null);
});

test("what it keeps on the dock isn't a name the dock uses itself", () => {
  const read = (f) => readFileSync(new URL(`../scripts/ui/${f}`, import.meta.url), "utf8");
  const kept = new Set([...read("show-players.js").matchAll(/\bdock\.(\w+) = /g)].map((m) => m[1]));
  assert.ok(kept.size >= 4);
  const own = read("dock.js");
  assert.deepEqual([...kept].filter((name) => new RegExp(`this\\.${name}\\b`).test(own)), []);
});

test("the key, the setting and the texts are there", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const lang = JSON.parse(read("lang/en.json")).PF2E_DOCKER;
  for (const key of ["Note", "Missing", "Sent", "Stopped", "Nobody", "Hint", "Dismiss"]) assert.ok(lang.Dock.Shown[key], key);
  assert.ok(lang.Keys.ShowPlayers && lang.Keys.ShowPlayersHint && lang.Settings.gmGlowShow.Name && lang.Settings.gmGlowShow.Hint);
  assert.match(read("scripts/main.js"), /"showPlayers", \{[^}]*editable: \[\{ key: "KeyL", modifiers: \["Alt"\] \}\],\s*restricted: true/);
  assert.match(read("styles/docker.css"), /prefers-reduced-motion[^{]*\{[^}]*docker-glow/);
});
