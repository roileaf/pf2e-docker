// What the GM revealed in PF2e Bestiary Tracking, on a player's creature card.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { bestiaryFacts, joinFacts } = await import("../scripts/foundry/bestiary.js");
const { cardHtml, cardView } = await import("../scripts/ui/creature-card.js");
const tr = (key) => key;

const page = (system = {}) => ({ type: "pf2e-bestiary-tracking.creature", system: {
  uuid: "Actor.kobold", hidden: false, name: { value: "Kobold" }, ac: { revealed: false, value: 19, category: "High" },
  saves: { fortitude: { revealed: false, value: 9 }, reflex: { revealed: true, value: 12, category: "High" }, will: { revealed: false, value: 6 } },
  senses: { perception: { revealed: false, value: 9 } }, weaknesses: {}, resistances: {}, immunities: {}, ...system } });

function setup({ pages = [page()], active = true, options = {}, settings = {} } = {}) {
  const theirs = { "bestiary-tracking": "j1", "vague-descriptions": { properties: {} }, "detailed-information-toggles": {}, sameNameDuplicates: false, ...options };
  globalThis.CONFIG = { PF2E: { weaknessTypes: { cold: "cold" } } };
  globalThis.canvas = { scene: { grid: { units: "ft" } }, tokens: { controlled: [], placeables: [] } };
  globalThis.game = {
    user: { isGM: false }, combat: null, i18n: { localize: (k) => k, format: (k, d) => (d?.list ? `${k} ${d.list}` : k) }, journal: { get: (id) => (id === "j1" ? { pages } : null) },
    modules: { get: (id) => (id === "pf2e-bestiary-tracking" ? { active } : undefined) },
    settings: { get: (m, k) => (m === "pf2e-bestiary-tracking" ? theirs[k] : settings[k] ?? true) },
  };
}
const actor = { type: "npc", name: "Kobold", uuid: "Scene.s.Token.t.Actor.kobold", level: 3, isOwner: false, alliance: "opposition", conditions: { active: [] },
  system: { attributes: { hp: { value: 36, max: 48 }, ac: { value: 19 } } }, saves: { fortitude: { mod: 9 }, reflex: { mod: 12 }, will: { mod: 6 } }, perception: { mod: 9 } };
const token = { name: "Kobold", visible: true, actor, document: { playersCanSeeName: true, baseActor: { uuid: "Actor.kobold", name: "Kobold" }, actor } };

test("only what is revealed comes through, by the creature the token was made from", () => {
  setup();
  assert.deepEqual(bestiaryFacts(token.document), { uuid: "Actor.kobold", values: { reflex: 12 }, bands: {}, facts: [] });
  setup({ pages: [page({ hidden: true })] });
  assert.equal(bestiaryFacts(token.document), null, "a hidden creature");
  setup({ pages: [page({ uuid: "Actor.other" })] });
  assert.equal(bestiaryFacts(token.document), null);
  setup({ pages: [page({ uuid: "Actor.other" })], options: { sameNameDuplicates: true } });
  assert.equal(bestiaryFacts(token.document).values.reflex, 12, "same name, when that is on there");
  setup({ active: false });
  assert.equal(bestiaryFacts(token.document), null);
  setup({ settings: { targetIntelShow: false } });
  assert.equal(bestiaryFacts(token.document), null);
});

test("vague descriptions and the GM's own words never give the number away", () => {
  setup({ options: { "vague-descriptions": { properties: { saves: true, weaknesses: true } } }, pages: [page({
    ac: { revealed: true, value: 19, custom: "Hard to hit in its shell" },
    weaknesses: { a: { revealed: true, type: "cold", value: 3, category: "Low" } } })] });
  const facts = bestiaryFacts(token.document);
  assert.deepEqual(facts.values, {});
  assert.deepEqual(facts.bands, { reflex: "High" });
  assert.deepEqual(facts.facts.map((f) => f.values), [["Hard to hit in its shell"], ["Cold (Low)"]]);
  assert.doesNotMatch(JSON.stringify(facts), /19|12|3/);
});

test("amounts and exceptions wait for their own mark when the GM reveals them apart", () => {
  const resistances = { a: { revealed: true, label: "Physical", value: 5, valueRevealed: false, exceptions: { b: { label: "Silver", revealed: false } } }, c: { revealed: false, label: "Fire", value: 5 } };
  setup({ options: { "detailed-information-toggles": { iwr: true, exceptionsDouble: true } }, pages: [page({ resistances })] });
  assert.deepEqual(bestiaryFacts(token.document).facts[0].values, ["Physical"]);
  setup({ pages: [page({ resistances })] });
  assert.match(bestiaryFacts(token.document).facts[0].values[0], /^Physical 5 \(.*Silver\)$/);
});

test("on the card it takes the question mark's place, with the page a click away", () => {
  setup({ pages: [page({ weaknesses: { a: { revealed: true, label: "Cold", value: 3 } } })] });
  const html = cardHtml(cardView(token, { user: { isGM: false } }), tr);
  assert.match(html, /Save\.reflex<b>\+12/);
  assert.match(html, /AC<b>\?/);
  assert.match(html, /Cold 3/);
  assert.match(html, /data-card="bestiary"/);
  assert.equal(cardView(token, { user: { isGM: true } }).bestiaryOpen, null, "the GM sees everything already");
});

test("what Combater's Intel and the bestiary both have shows once", () => {
  const row = (id, ...values) => ({ id, label: id, values });
  assert.deepEqual(joinFacts([row("weaknesses", "Cold 3")], [row("weaknesses", "cold", "Fire 2"), row("immunities", "Sleep")]), [row("weaknesses", "Cold 3", "Fire 2"), row("immunities", "Sleep")]);
  assert.deepEqual(joinFacts([row("weaknesses", "Cold")], [row("weaknesses", "Cold 3")]), [row("weaknesses", "Cold 3")]);
});
