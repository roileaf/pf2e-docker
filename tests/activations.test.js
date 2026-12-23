// Spells to cast from scrolls and wands, and the Spells tab's own tabs they are under.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { activationList } = await import("../scripts/foundry/activations.js");
const { pickedView, spellViews, viewOf } = await import("../scripts/domain/spell-views.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");
const { resolveDetail } = await import("../scripts/ui/details.js");
const { slotFromElement } = await import("../scripts/ui/hotbar.js");

const entry = { category: "items" };
const holds = (id, kind, name, { rank = 1, held = true, uses = { value: 1, max: 1 }, quantity = 1, time = "2" } = {}) => {
  const item = { id, name: `${kind} of ${name}`, category: kind, isEquipped: held, uses, quantity, system: { equipped: {} } };
  const spell = { id: `s-${id}`, name, img: `${id}.webp`, rank, parentItem: item, system: { time: { value: time } } };
  return Object.assign(new Map([[spell.id, spell]]), { entry });
};
const own = Object.assign(new Map([["fear", { id: "fear", name: "Fear" }]]), { entry: { category: "prepared" } });
const actor = (...collections) => ({ spellcasting: { collections: new Map(collections.map((c, i) => [String(i), c])) } });
const read = { roll: () => ({ save: "fortitude", saveLabel: "Fortitude", dc: 21, attack: false, mod: 11 }), stats: () => ({ kind: null, dc: 21, mod: 11 }) };

const list = (...collections) => activationList(actor(own, ...collections), read);
const dock = (extra, ui) => dockHtml({ name: "Silva", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [], groups: [] }, ...extra }, { tab: "spells", ...ui });
const arcane = { id: "w", name: "Arcane", groups: [{ id: "1", label: "1st", spells: [{ id: "f", name: "Fear", slot: 0, rank: 1 }] }] };
const rituals = { id: "rituals", ritual: true, name: "Rituals", groups: [{ id: "6", label: "6th", spells: [{ id: "c", name: "Commune", slot: 0, rank: 6 }] }] };

test("only what is cast from an item, scrolls first; one not in hand costs its drawing", () => {
  const found = list(holds("wand", "wand", "Breathe Fire", { uses: { value: 0, max: 1 } }), holds("slow", "scroll", "Slow", { rank: 3, held: false }), holds("bless", "scroll", "Bless", { quantity: 2 }));
  assert.deepEqual(found.map((a) => [a.id, a.name, a.held, a.used, a.glyph]), [["bless", "Bless", true, false, "2"], ["slow", "Slow", false, false, "1"], ["wand", "Breathe Fire", true, true, "2"]]);
  assert.deepEqual(activationList({}, read), []);
});

test("the tab: cast from the item, draw first what isn't in hand, a used wand greyed", () => {
  const html = dock({ activations: list(holds("wand", "wand", "Breathe Fire", { uses: { value: 0, max: 1 } }), holds("slow", "scroll", "Slow", { rank: 3, held: false }), holds("haste", "scroll", "Haste", { rank: 3 })) });
  const card = (id) => html.match(new RegExp(`<button[^>]*data-id="${id}"[\\s\\S]*?</button>`))[0];
  assert.match(card("haste"), /data-action="consumable" data-detail="cast:haste"/);
  assert.doesNotMatch(card("haste"), /data-draw/);
  assert.match(card("haste"), /Fortitude 21/);
  assert.match(card("slow"), /data-draw="1"[\s\S]*Activations\.Draw/);
  assert.match(card("wand"), /docker-expended[\s\S]*Slot\.Used/);
  assert.match(html, /SpellViews\.activations<small>Details\.DC 21 · Details\.Attack \+11<\/small>/);
  assert.doesNotMatch(html, /docker-spell-views/, "nothing else to go to");
});

test("tabs in the tab: only those with something in them, the first until another is picked", () => {
  const data = { spells: [arcane, rituals], activations: list(holds("haste", "scroll", "Haste")) };
  assert.deepEqual(spellViews(data).map(({ key }) => key), ["spells", "rituals", "activations"]);
  assert.equal(pickedView("activations", { spells: [arcane] }).key, "spells", "gone with the last scroll");
  assert.equal(pickedView(null, {}), null);
  const first = dock(data);
  assert.match(first, /data-action="spellView" data-group="spells" aria-pressed="true"/);
  assert.match(first, />Fear|F.*ear/);
  assert.doesNotMatch(first, /Commune|data-id="haste"/);
  assert.match(dock(data, { spellView: "rituals" }), /Commune/);
  assert.match(dock(data, { spellView: "activations" }), /data-id="haste"/);
  assert.doesNotMatch(dock({ spells: [arcane] }), /docker-spell-views/);
  assert.equal(viewOf({ action: "spell", name: "Commune" }, data), "rituals");
  assert.equal(viewOf({ action: "consumable", name: "Haste" }, data), "activations");
  assert.equal(viewOf({ action: "spell", name: "Wish" }, data), null);
});

test("the hover card is the spell's, the sheet the scroll's; on the bar it is the scroll, not its drawing", () => {
  const scroll = { id: "slow", embeddedSpell: { name: "Slow" } };
  assert.deepEqual(resolveDetail({ items: new Map([["slow", scroll]]) }, "cast:slow"), { item: scroll.embeddedSpell, opens: scroll });
  const element = { dataset: { action: "consumable", id: "slow", draw: "1", detail: "cast:slow", hint: "x" }, closest: () => null, querySelector: () => null, textContent: "Slow" };
  assert.deepEqual(slotFromElement(element).dataset, { id: "slow" });
});
