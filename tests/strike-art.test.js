// An NPC's attacks mostly come with the system's stock picture. The dock finds them real art: the matching weapon in
// the system's equipment compendium, or one of Foundry's own pictures for a natural attack.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.game ??= { i18n: { localize: (key) => key, format: (key) => key } };
const { strikeArt, isStockArt } = await import("../scripts/domain/strike-art.js");

const weapons = new Map([["composite-shortbow", "systems/pf2e/icons/equipment/weapons/composite-shortbow.webp"], ["glaive", "systems/pf2e/icons/equipment/weapons/glaive.webp"]]);

test("the system's stock pictures count as no picture", () => {
  assert.equal(isStockArt("systems/pf2e/icons/default-icons/melee.svg"), true);
  assert.equal(isStockArt("systems/sf2e/icons/default-icons/weapon.svg"), true);
  assert.equal(isStockArt("icons/svg/sword.svg"), true);
  assert.equal(isStockArt(""), true);
  assert.equal(isStockArt("my/axe.webp"), false);
});

test("a weapon attack gets the weapon's own picture, by its slug or its name", () => {
  assert.equal(strikeArt({ slug: "composite-shortbow", label: "Composite Shortbow" }, weapons), weapons.get("composite-shortbow"));
  assert.equal(strikeArt({ slug: null, label: "Glaive" }, weapons), weapons.get("glaive"));
});

test("a natural attack gets a picture of its kind, whatever else its name says", () => {
  assert.match(strikeArt({ slug: "jaws", label: "Jaws" }, weapons), /^icons\/creatures\/abilities\/mouth-teeth/);
  assert.match(strikeArt({ slug: "claw", label: "Claw" }, weapons), /^icons\/creatures\/claws\//);
  assert.match(strikeArt({ slug: "flaming-tail", label: "Flaming Tail" }, weapons), /tail/);
  assert.match(strikeArt({ slug: "fist", label: "Fist" }, weapons), /unarmed-punch-fist/);
});

test("with nothing that matches there is no picture", () => {
  assert.equal(strikeArt({ slug: "mind-lash", label: "Mind Lash" }, weapons), null);
});

const { strikeList, setWeaponArt } = await import("../scripts/foundry/actor-data.js");
const stock = "systems/pf2e/icons/default-icons/melee.svg";
const entry = (label, slug, item) => ({ type: "strike", label, slug, totalModifier: 15, item, variants: [{ label: "+15" }], damage() {}, altUsages: [] });

test("a strike with a stock picture shows the art found for it; its own art stays", () => {
  setWeaponArt(weapons);
  const [bow, axe, lash] = strikeList({ system: { actions: [
    entry("Composite Shortbow", "composite-shortbow", { img: stock, isRanged: true, range: { increment: 60 }, system: {} }),
    entry("Greataxe", "greataxe", { img: "own/greataxe.webp", system: {} }),
    entry("Mind Lash", "mind-lash", { img: stock, system: {} }),
  ] } });
  assert.equal(bow.img, weapons.get("composite-shortbow"));
  assert.equal(axe.img, "own/greataxe.webp");
  assert.equal(lash.img, stock, "nothing found: the dock draws its sword or bow");
});
