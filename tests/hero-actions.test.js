import test from "node:test";
import assert from "node:assert/strict";
import { deckPages, heroActionData, heroActionView, knownPages } from "../scripts/foundry/hero-actions.js";

const deck = (extra = {}) => ({ actions: [{ uuid: "J.a", name: "Reverse Strike" }, { uuid: "J.b", name: "Critical Moment" }], canUse: true, mustDraw: false, mustDiscard: false, diff: 0, canTrade: 2, ...extra });

test("Toolbelt's hero actions become cards that may be used while a hero point is left", () => {
  const view = heroActionView(deck(), { points: 2 });
  assert.deepEqual(view.actions, [{ uuid: "J.a", name: "Reverse Strike" }, { uuid: "J.b", name: "Critical Moment" }]);
  assert.equal(view.usable, true);
  assert.equal(view.canTrade, true);
  assert.equal(view.draw, 0);
  assert.equal(heroActionView(deck(), { points: 0 }).usable, false);
  assert.equal(heroActionView(deck(), { points: 0 }).noPoint, true);
});

test("hero actions say how many to draw or discard", () => {
  assert.equal(heroActionView(deck({ mustDraw: true, diff: 1 }), { points: 3 }).draw, 1);
  const over = heroActionView(deck({ mustDiscard: true, diff: 1, canUse: false, canTrade: false }), { points: 1 });
  assert.equal(over.discard, 1);
  assert.equal(over.usable, false);
  assert.equal(over.canTrade, false);
});

test("no hero actions without Toolbelt, with the tool off, or for a creature that isn't a character", () => {
  const actor = { type: "character" };
  assert.equal(heroActionData(actor), null);
  globalThis.game = { toolbelt: { getToolSetting: () => false, api: { heroActions: { getHeroActionsTemplateData: () => deck() } } }, user: { isGM: true } };
  try {
    assert.equal(heroActionData(actor), null);
    game.toolbelt.getToolSetting = (tool, key) => tool === "heroActions" && key === "enabled";
    assert.equal(heroActionData({ type: "npc" }), null);
    const view = heroActionData(actor, 1);
    assert.equal(view.actions.length, 2);
    assert.equal(view.isGM, true);
  } finally {
    delete globalThis.game;
  }
});

test("Give: the deck's compendium pages are known while Toolbelt names its cards", () => {
  const results = [
    { documentUuid: "Compendium.pf2e.journals.JournalEntry.J.JournalEntryPage.a" },
    { description: "@UUID[Compendium.pf2e.journals.JournalEntry.J.JournalEntryPage.b]" },
    { description: "@UUID[Compendium.pf2e.journals.JournalEntry.J.JournalEntryPage.b]{Named}" },
    { documentUuid: "JournalEntry.world.JournalEntryPage.c" },
    { description: "plain text" },
  ];
  const pages = deckPages(results);
  assert.deepEqual(pages, ["Compendium.pf2e.journals.JournalEntry.J.JournalEntryPage.a", "Compendium.pf2e.journals.JournalEntry.J.JournalEntryPage.b"]);
  const original = (uuid) => { throw new Error(`no ${uuid}`); };
  const sync = knownPages(new Map([[pages[0], { name: "Reverse Strike" }]]), original);
  assert.equal(sync(pages[0]).name, "Reverse Strike");
  assert.throws(() => sync("Actor.x"), /no Actor\.x/);
});
