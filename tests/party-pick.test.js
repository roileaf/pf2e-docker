// The GM's dock with nothing selected offers the party: a click fills the dock with that member.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
globalThis.game ??= { i18n: { localize: (key) => key } };
const { emptyDockHtml } = await import("../scripts/ui/dock-view.js");
const { dockActor, pickActor } = await import("../scripts/ui/dock.js");

const tr = (key) => key;
const party = [
  { id: "c", name: "Celdar Stoneplow", img: "c.webp", ring: { ratio: 1, tone: "good" }, away: false, hint: "Celdar Stoneplow\nHP 63/63 · AC 22" },
  { id: "s", name: "Silva of the <Woods>", img: "s.webp", ring: { ratio: 0.5, tone: "warn" }, away: true, hint: "Silva" },
];

test("the empty dock shows the party, each a button with a health ring and a short name", () => {
  const html = emptyDockHtml({ macros: null, party }, { tab: null }, tr);
  assert.match(html, /NoCreaturePick/);
  assert.equal(html.match(/data-action="pickMember"/g).length, 2);
  assert.match(html, /<button type="button" class="docker-pick-pm" data-action="pickMember" data-actor="c" data-tooltip="Celdar Stoneplow&lt;br&gt;HP 63\/63 · AC 22">.*docker-tone-good.*<small>Celdar<\/small><\/button>/s);
  assert.match(html, /class="docker-pick-pm docker-pick-away" data-action="pickMember" data-actor="s"/);
  assert.match(html, /<small>Silva<\/small>/, "the first word of the name");
  assert.doesNotMatch(html, /<Woods>/);
});

test("without a party to pick from it says what it said before", () => {
  const html = emptyDockHtml({ macros: null, party: [] }, { tab: null }, tr);
  assert.match(html, /NoCreature</);
  assert.doesNotMatch(html, /pickMember/);
});

test("with nothing selected the dock stays for the GM who has a party to pick from, or when pinned", async () => {
  const { emptyStays } = await import("../scripts/ui/dock.js");
  assert.equal(emptyStays({ pinned: false, gm: true, party: 5 }), true);
  assert.equal(emptyStays({ pinned: false, gm: true, party: 0 }), false);
  assert.equal(emptyStays({ pinned: false, gm: false, party: 5 }), false, "a player's dock has their own character");
  assert.equal(emptyStays({ pinned: true, gm: false, party: 0 }), true);
});

test("a member picked without a token fills the GM's dock until a token is selected", () => {
  const member = { isOwner: true, type: "character" };
  const token = { actor: { isOwner: true, type: "npc" } };
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.game = { ...globalThis.game, user: { isGM: true, character: null } };
  assert.equal(dockActor(), null);
  pickActor(member);
  assert.equal(dockActor(), member);
  canvas.tokens.controlled = [token];
  assert.equal(dockActor(), token.actor, "a selected token comes first");
  pickActor(null);
  canvas.tokens.controlled = [];
  assert.equal(dockActor(), null);
  game.user = { isGM: false, character: null };
  pickActor(member);
  assert.equal(dockActor(), null, "only the GM picks");
  pickActor(null);
  delete globalThis.canvas;
});

test("each member shows their hit points under the name, in their health's colour", () => {
  const withHp = [{ ...party[0], hp: { value: 63, max: 63, tone: "good" } }, { ...party[1], hp: null }];
  const html = emptyDockHtml({ macros: null, party: withHp }, { tab: null }, tr);
  assert.match(html, /<small>Celdar<\/small><b class="docker-pick-hp docker-tone-text-good">63\/63<\/b><\/button>/);
  assert.match(html, /<small>Silva<\/small><\/button>/, "nothing for hit points the GM can't read");
});

test("the GM's party checks sit under the prompt, on the left of the empty dock", () => {
  const html = emptyDockHtml({ macros: null, party, partyStrip: '<div class="docker-pc">checks</div>' }, { tab: null }, tr);
  assert.match(html, /<span class="docker-empty-left"><span class="docker-empty-note">[\s\S]*?NoCreaturePick<\/span><div class="docker-pc">checks<\/div><\/span><span class="docker-pick">/);
  assert.doesNotMatch(emptyDockHtml({ macros: null, party }, { tab: null }, tr), /docker-pc/);
});
