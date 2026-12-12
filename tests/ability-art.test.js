// An ability that only has the system's stock picture (an action-cost glyph, the red book) gets the art of the
// same feat, action or bestiary ability in the system's compendiums. Its uses left go in the slot's corner.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.game ??= { i18n: { localize: (key) => key, format: (key) => key } };
const { isStockArt, abilityArt } = await import("../scripts/domain/strike-art.js");

test("action-cost glyphs and the red book are stock pictures", () => {
  assert.equal(isStockArt("systems/pf2e/icons/actions/OneAction.webp"), true);
  assert.equal(isStockArt("systems/sf2e/icons/actions/Reaction.webp"), true);
  assert.equal(isStockArt("icons/sundries/books/book-red-exclamation.webp"), true);
  assert.equal(isStockArt("icons/creatures/wings.webp"), false);
});

const abilities = new Map([["hunt-prey", "icons/hunt.webp"], ["evanescent-wings", "icons/wings.webp"]]);

test("an ability gets the compendium's art by its slug, then by its name", () => {
  assert.equal(abilityArt({ slug: "hunt-prey", name: "Hunt Prey" }, abilities), "icons/hunt.webp");
  assert.equal(abilityArt({ slug: null, name: "Evanescent Wings" }, abilities), "icons/wings.webp");
  assert.equal(abilityArt({ slug: "breath-weapon", name: "Breath Weapon" }, abilities), null);
});

const { actionList, setAbilityArt } = await import("../scripts/foundry/actor-data.js");

test("the actor's abilities show the art found for them; their own art stays", () => {
  setAbilityArt(abilities);
  const item = (id, name, img, slug = null) => ({ id, name, img, slug, type: "action", system: { actionType: { value: "action" }, actions: { value: 1 }, traits: { value: [] } } });
  const actor = { type: "npc", itemTypes: { action: [item("h", "Hunt Prey", "systems/pf2e/icons/actions/OneAction.webp", "hunt-prey"), item("o", "Own Art", "mine.webp"), item("b", "Breath Weapon", "systems/pf2e/icons/actions/TwoActions.webp")] } };
  const imgs = Object.fromEntries(actionList(actor).map((a) => [a.name, a.img]));
  assert.equal(imgs["Hunt Prey"], "icons/hunt.webp");
  assert.equal(imgs["Own Art"], "mine.webp");
  assert.equal(imgs["Breath Weapon"], "systems/pf2e/icons/actions/TwoActions.webp", "nothing found: the slot shows its name");
});

const { slotFace } = await import("../scripts/domain/bar.js");
const { slotsHtml, breakable } = await import("../scripts/ui/dock-view.js");

const data = (value) => ({ actions: [{ id: "w", name: "Evanescent Wings", img: "icons/wings.webp", glyph: "1", frequency: { value, max: 1 } }], strikes: [], economy: { attacks: 0 }, moment: "explore" });
const slot = { action: "itemAction", dataset: { id: "w" }, label: "Evanescent Wings", img: null, icon: null, glyph: "1" };

test("an ability's uses left are a count in the slot's corner, not a line of text", () => {
  const face = slotFace({ now: slot.dataset, ...slot }, data(1));
  assert.equal(face.count, "1");
  assert.equal(face.text, "");
  const html = slotsHtml({ ...data(1), hotbar: [slot, ...Array(9).fill(null)] }, (key) => key);
  assert.match(html, /<span class="docker-hb-count">1<\/span>/);
  assert.doesNotMatch(html, /Slot\.Left/);
});

test("used up, it says so as before", () => {
  const face = slotFace({ now: slot.dataset, ...slot }, data(0));
  assert.deepEqual([face.dim, face.text, face.count ?? ""], [true, "Slot.Used", ""]);
});

test("a name of eight letters or more may break at a syllable, with a hyphen", () => {
  assert.equal(breakable("Evanescent Wings").replaceAll("­", "|"), "Evanes|cent Wings");
});
