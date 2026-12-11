// What a language file must be able to change, and what must work with translated items.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { defaultBar, slotFace } = await import("../scripts/domain/bar.js");
const { healsWhenUsed } = await import("../scripts/foundry/actor-data.js");
const { rangeCheck, rangeOf } = await import("../scripts/foundry/range-finder.js");
const { cardHtml } = await import("../scripts/ui/creature-card.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");

const french = { "PF2E_DOCKER.Dock.Range.Unit": "pi", "PF2E_DOCKER.Dock.Range.FeetWords": "pieds, pied", "PF2E_DOCKER.Dock.Range.TouchWords": "contact" };
function useLanguage(lang, words = {}) {
  globalThis.game = { modules: { get: () => undefined }, i18n: { lang, localize: (key) => words[key] ?? key } };
}

test("ranges are read in the language's own words, and in English", () => {
  useLanguage("fr", french);
  const actor = { system: { attributes: { reach: { base: 10 } } } };
  const range = (value) => rangeOf(actor, { item: { type: "spell", system: { range: { value } } } });
  assert.deepEqual(range("30 pieds"), { label: "30 pi", max: 30 });
  assert.deepEqual(range("60 feet"), { label: "60 pi", max: 60 });
  assert.equal(range("Contact").max, 10);
  assert.equal(range("touch").max, 10);
  assert.equal(range("9 m"), null, "not feet");
  assert.equal(range("5 piedsX"), null, "whole words only");
  assert.equal(range("planétaire"), null);
  const bow = { type: "weapon", range: { increment: 60, max: 360 } };
  assert.equal(rangeCheck({ actor, distanceTo: () => 400 }, { item: bow }, {}).units, "pi");
});

test("Stride and Step give their distance in the language's unit", () => {
  const face = (slug) => slotFace({ action: "basicAction", dataset: { slug }, now: { slug }, label: slug }, { speed: 25 }, (key) => (key === "Range.Unit" ? "pi" : key)).text;
  assert.deepEqual([face("stride"), face("step")], ["25 pi", "5 pi"]);
});

test("a new bar finds the healing potion whatever its name is", () => {
  const item = (id, name, heals) => ({ id, name, heals, img: "", glyph: "1", quantity: 1, uses: null });
  const picked = (inventory) => defaultBar({ inventory }).filter((s) => s?.action === "consumable").map((s) => s.dataset.id);
  assert.deepEqual(picked([item("oil", "Huile", false), item("hp", "Potion de soins", true)]), ["hp"]);
  assert.deepEqual(picked([item("gel", "Healer's Gel", false)]), ["gel"], "by name when the system doesn't say");
});

test("healing is what the system says, not for the undead, and no secret is given away", () => {
  const potion = (damage, extra = {}) => ({ system: { damage }, ...extra });
  assert.equal(healsWhenUsed(potion({ kind: "healing", type: "vitality" })), true);
  assert.equal(healsWhenUsed(potion({ kind: "healing", type: "void" })), false);
  assert.equal(healsWhenUsed(potion({ kind: "damage", type: "fire" })), false);
  assert.equal(healsWhenUsed(potion(null)), false);
  assert.equal(healsWhenUsed(potion({ kind: "healing", type: "vitality" }, { isIdentified: false })), false);
});

test("the creature card's AC can be translated", () => {
  const html = cardHtml({ name: "Ogre", conditions: [], defenses: { ac: 21, saves: [], perception: null } }, (key) => (key === "AC" ? "CA" : key));
  assert.match(html, /CA<b>21</);
});

test("large sums are written the language's way, and an odd language code breaks nothing", () => {
  const purse = () => dockHtml({ name: "Kael", hp: {}, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [{ unit: "gp", value: 12345 }], groups: [] } }, { tab: "inventory" });
  useLanguage("de");
  assert.match(purse(), /<b>12\.345<\/b>/);
  useLanguage("zh_Hant");
  assert.match(purse(), /<b>12,345<\/b>/);
});
