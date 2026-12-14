// What players must not learn from the dock: unidentified items, blind rolls, creatures out of sight.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { detailCard } = await import("../scripts/ui/details.js");
const { DiceTray, diceHtml } = await import("../scripts/ui/clock.js");
const { seenTargets } = await import("../scripts/ui/overlay.js");

const i18n = { localize: (key) => key, format: (key) => key };

function unidentified(isIdentified = false) {
  // traitChatData the way PF2e gives it: mystified traits are excluded for everyone but the GM.
  const traits = ["magical", "fire"];
  return {
    name: "Strange sword", img: "s.webp", type: "weapon", level: 9, isIdentified,
    system: { traits: { value: traits, rarity: "rare" }, quantity: 1, description: { value: "<p>A sword.</p>" } },
    traitChatData: () => traits.map((value) => ({ value, excluded: value === "fire" && !isIdentified && !game.user.isGM })),
  };
}

async function cardFor(item, isGM) {
  globalThis.CONFIG = { PF2E: {} };
  foundry.applications.ux = { TextEditor: { implementation: { enrichHTML: async (html) => html } } };
  globalThis.game = { user: { isGM }, i18n };
  return detailCard({ items: new Map([["i", item]]) }, "item:i");
}

test("an effect with no description still gets a card; a bare NPC attack doesn't", async () => {
  const blank = (type) => ({ name: "Exploit Personal Antithesis", img: "e.webp", type, level: 1, system: { traits: { value: [] }, description: { value: "" } } });
  const html = await cardFor(blank("effect"), false);
  assert.match(html, /Exploit Personal Antithesis/);
  assert.match(html, /NoDescription/);
  assert.equal(await cardFor(blank("melee"), false), null);
});

test("an unidentified item keeps its level, rarity and telling traits from players", async () => {
  const html = await cardFor(unidentified(), false);
  assert.match(html, /magical/);
  assert.doesNotMatch(html, /fire|rare|LevelLabel/);
});

test("the GM, and everyone once it is identified, reads all of it", async () => {
  for (const html of [await cardFor(unidentified(), true), await cardFor(unidentified(true), false)]) {
    for (const word of [/magical/, /fire/, /rare/, /LevelLabel 9/]) assert.match(html, word);
  }
});

test("a spell's card says which spellcasting entry it is from", async () => {
  const spellcasting = { name: "Arcane Prepared Spells", system: { prepared: { value: "prepared" } }, statistic: { dc: { value: 21 }, check: { mod: 11 } } };
  const spell = { name: "Fear", type: "spell", rank: 1, spellcasting, system: { traits: { value: [] }, description: { value: "<p>Scary.</p>" } } };
  const html = await cardFor(spell, false);
  assert.match(html, /<dt>PF2E_DOCKER\.Dock\.Details\.From<\/dt><dd>Arcane Prepared Spells · PF2E_DOCKER\.Dock\.Details\.Prep\.prepared · PF2E_DOCKER\.Dock\.Details\.DC 21 · PF2E_DOCKER\.Dock\.Details\.Attack \+11<\/dd>/);
  assert.doesNotMatch(await cardFor({ ...spell, spellcasting: null }, false), /Details\.From/, "a spell from a scroll or wand isn't in an entry");
});

async function rolled({ blind, isGM }) {
  globalThis.game = { user: { isGM }, i18n, settings: { get: () => "blind" } };
  globalThis.ChatMessage = { getSpeaker: () => ({}) };
  globalThis.Roll = class { total = 17; async evaluate() { return this; } async toMessage() { return { blind }; } };
  const tray = Object.assign(Object.create(DiceTray.prototype), { pool: [], last: null, scheduleRefresh() {} });
  await tray.roll("1d20");
  return diceHtml(tray, (key) => key);
}

test("the dice tray doesn't tell the result of a blind roll", async () => {
  const html = await rolled({ blind: true, isGM: false });
  assert.doesNotMatch(html, /17/);
  assert.match(html, /1d20[\s\S]*Dice\.Blind/);
  assert.match(await rolled({ blind: false, isGM: false }), /1d20 = <b>17<\/b>/);
  assert.match(await rolled({ blind: true, isGM: true }), /1d20 = <b>17<\/b>/);
});

test("a target that went out of sight is not described any more", () => {
  const me = { actor: {} };
  const seen = { actor: {}, visible: true };
  globalThis.game = { user: { targets: new Set([me, { actor: {}, visible: false }, seen, { actor: null, visible: true }]) } };
  assert.deepEqual(seenTargets(me), [seen]);
});
