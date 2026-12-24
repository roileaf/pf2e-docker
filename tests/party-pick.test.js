// The GM's dock with nothing selected offers the party: a click fills the dock with that member.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
globalThis.game ??= { i18n: { localize: (key) => key } };
const { emptyDockHtml } = await import("../scripts/ui/dock-view.js");
const { dockActor, pickActor } = await import("../scripts/ui/dock.js");

const tr = (key) => key;
const party = [
  { id: "c", name: "Celdar Stoneplow", img: "c.webp", ring: { ratio: 1, tone: "good" }, away: false, hint: "" },
  { id: "s", name: "Silva of the <Woods>", img: "s.webp", ring: { ratio: 0.5, tone: "warn" }, away: true, hint: "Away" },
];

test("the empty dock shows the party, each a button with their portrait and a short name", () => {
  const html = emptyDockHtml({ macros: null, party }, { tab: null }, tr);
  assert.match(html, /NoCreaturePick/);
  assert.equal(html.match(/data-action="pickMember"/g).length, 2);
  assert.match(html, /<button type="button" class="docker-pick-pm" data-action="pickMember" data-actor="c" aria-label="Celdar Stoneplow"><span class="docker-pick-portrait docker-pick-tone-good"><img src="c.webp" alt=""><\/span><small>Celdar<\/small><\/button>/);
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

test("Escape or a left click on the map lets go of a picked creature, as it releases a token", async () => {
  const { releasesPick } = await import("../scripts/ui/dock.js");
  assert.equal(releasesPick({ key: "Escape" }), true);
  assert.equal(releasesPick({ key: "Escape", typing: true }), false, "Escape in a field only leaves the field");
  assert.equal(releasesPick({ key: "Escape", menu: true }), false, "Escape closes the menu first");
  assert.equal(releasesPick({ key: "a" }), false);
  assert.equal(releasesPick({ button: 0, onBoard: true }), true);
  assert.equal(releasesPick({ button: 2, onBoard: true }), false, "right-drag pans");
  assert.equal(releasesPick({ button: 0, onBoard: false }), false, "a click on the dock or a window keeps it");
});

test("a creature picked by hand fills the dock until a token is selected, for the GM and for its owner", () => {
  const member = { isOwner: true, type: "character" };
  const token = { actor: { isOwner: true, type: "npc" } };
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.game = { ...globalThis.game, user: { isGM: true, character: null } };
  assert.equal(dockActor(), null);
  pickActor(member);
  assert.equal(dockActor(), member);
  canvas.tokens.controlled = [token];
  assert.equal(dockActor(), member, "a pick stays over a token selected before it (a familiar off the map, its owner still selected)");
  pickActor(null);
  assert.equal(dockActor(), token.actor, "once the pick ends, the selected token");
  canvas.tokens.controlled = [];
  const own = { isOwner: true, type: "familiar" };
  game.user = { isGM: false, character: { isOwner: true, type: "character" } };
  pickActor(own);
  assert.equal(dockActor(), own, "a player's pick of their own creature stays too");
  pickActor({ isOwner: false, type: "character" });
  assert.equal(dockActor(), game.user.character, "not one they don't own");
  pickActor(null);
  delete globalThis.canvas;
});

test("each member shows their hit points under the name, in their health's colour", () => {
  const withHp = [{ ...party[0], hp: { value: 63, max: 63, tone: "good" } }, { ...party[1], hp: null }];
  const html = emptyDockHtml({ macros: null, party: withHp }, { tab: null }, tr);
  assert.match(html, /<small>Celdar<\/small><b class="docker-pick-hp docker-tone-text-good">63\/63<\/b><\/button>/);
  assert.match(html, /<small>Silva<\/small><\/button>/, "nothing for hit points the GM can't read");
  // The numbers say the health; without them the edge of the portrait takes its colour.
  assert.match(html, /<span class="docker-pick-portrait"><img src="c.webp" alt=""><\/span><small>Celdar/);
  assert.match(html, /<span class="docker-pick-portrait docker-pick-tone-warn"><img src="s.webp" alt=""><\/span><small>Silva/);
});

test("the party's numbers: lines under the portrait, whole cards, or only on hover", async () => {
  const { pickFacts } = await import("../scripts/ui/dock-view.js");
  const conditions = ["Frightened 1", "Wounded 2", "Clumsy 1", "Drained 1", "Prone"].map((label) => ({ label, img: "c.webp" }));
  const member = { name: "Kael <x>", stats: { ac: 19, perception: 7, fortitude: 8, reflex: 10, will: -1 }, conditions, activity: "Scout", hint: "Away" };
  const lines = pickFacts(member, "lines", tr);
  assert.match(lines.html, /ac<\/i> 19<\/span><span><i>Pick\.Short\.perception<\/i> \+7/);
  assert.doesNotMatch(lines.html, /fortitude|Scout/);
  assert.equal(lines.html.match(/<img/g).length, 3);
  assert.match(lines.html, /<b>\+2<\/b>/, "the rest are counted");
  const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.equal(words(lines.card), "Kael &lt;x&gt; Pick.fortitude +8 Pick.reflex +10 Pick.will -1 Pick.Exploring: Scout Frightened 1 Wounded 2 Clumsy 1 Drained 1 Prone Away");
  assert.equal(lines.card.match(/<img/g).length, 5, "all of them, with their icons");
  const cards = pickFacts(member, "cards", tr);
  assert.match(cards.html, /fortitude<\/i> \+8[\s\S]*docker-pick-activity">Scout/);
  assert.doesNotMatch(cards.card, /fortitude/);
  const bare = pickFacts(member, "portraits", tr);
  assert.equal(bare.html, "");
  assert.match(words(bare.card), /Pick\.ac 19 Pick\.perception \+7 Pick\.fortitude/);
  assert.deepEqual(pickFacts({ stats: { ac: null } }, "lines", tr), { html: "", card: "" }, "nothing known, nothing said");
});

test("the look of the party is each GM's own setting, and the empty dock follows it", async () => {
  const { readFileSync } = await import("node:fs");
  const { registerSettings } = await import("../scripts/settings.js");
  const before = globalThis.game;
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; } } };
  registerSettings();
  globalThis.game = before;
  const { scope, default: usual, choices } = registered.dockParty;
  assert.deepEqual([scope, usual, Object.keys(choices)], ["client", "lines", ["lines", "cards", "portraits"]]);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  for (const key of ["Name", "Hint", ...Object.keys(choices)]) assert.equal(typeof lang.Settings.dockParty[key], "string", key);
  for (const key of ["ac", "perception", "fortitude", "reflex", "will"]) assert.ok(lang.Dock.Pick[key] && lang.Dock.Pick.Short[key], key);
  assert.match(emptyDockHtml({ party, partyLook: "cards" }, {}, tr), /class="docker-pick docker-pick-cards"[\s\S]*docker-pick-info/);
  assert.match(emptyDockHtml({ party, partyLook: "lines" }, {}, tr), /class="docker-pick">/);
  assert.match(emptyDockHtml({ party }, {}, tr), /data-actor="s" data-tooltip="[^"]*Away[^"]*" data-tooltip-class="docker-info" data-tooltip-direction="UP"/, "the hover text opens above, off the numbers under the portrait");
});

test("a party member's change redraws the GM's empty dock, nobody else's does", async () => {
  const { Dock } = await import("../scripts/ui/dock.js");
  const before = globalThis.game;
  const member = { type: "character" };
  const concerns = (actor, isGM = true) => {
    globalThis.game = { user: { isGM }, actors: { party: { members: [member] } } };
    return Dock.prototype.concerns.call({ actor: null, watched: new Set() }, actor);
  };
  assert.equal(concerns(member), true);
  assert.equal(concerns({ type: "npc" }), false);
  assert.equal(concerns(member, false), false);
  globalThis.game = before;
});

test("the GM's party checks sit under the prompt, on the left of the empty dock", () => {
  const html = emptyDockHtml({ macros: null, party, partyStrip: '<div class="docker-pc">checks</div>' }, { tab: null }, tr);
  assert.match(html, /<span class="docker-empty-left"><span class="docker-empty-note">[\s\S]*?NoCreaturePick<\/span><div class="docker-pc">checks<\/div><\/span><span class="docker-pick">/);
  assert.doesNotMatch(emptyDockHtml({ macros: null, party }, { tab: null }, tr), /docker-pc/);
});

test("switching from the faces: back to a token already selected, or kept in the dock when selecting fails", async () => {
  const { Dock } = await import("../scripts/ui/dock.js");
  const hero = { isOwner: true, type: "character" };
  const familiar = { isOwner: true, type: "familiar" };
  const heroToken = { actor: hero, visible: true, controlled: true, control: () => true };
  globalThis.canvas = { tokens: { controlled: [heroToken], placeables: [heroToken] } };
  globalThis.game = { ...globalThis.game, user: { isGM: false, character: hero } };
  const followed = [];
  const dock = { follow: (actor) => followed.push(actor) };
  // The familiar has no token: it stays in the dock though the hero is still selected.
  Dock.prototype.show.call(dock, familiar);
  assert.equal(dockActor(), familiar);
  // The hero again: their token is already selected, so selecting it changes nothing; the pick ends instead.
  Dock.prototype.show.call(dock, hero);
  assert.equal(dockActor(), hero);
  assert.deepEqual(followed, [familiar, hero]);
  // Another tool in use: Foundry won't select the token, so the creature is kept in the dock instead.
  heroToken.controlled = false;
  heroToken.control = () => false;
  canvas.tokens.controlled = [];
  Dock.prototype.show.call(dock, hero);
  assert.equal(dockActor(), hero);
  pickActor(null);
  delete globalThis.canvas;
});

test("switching from the faces selects your own token even when another module draws it hidden, but not one the GM hid", async () => {
  const { Dock } = await import("../scripts/ui/dock.js");
  const familiar = { isOwner: true, type: "familiar" };
  const selected = [];
  const token = (hidden) => ({ actor: familiar, visible: false, controlled: false, document: { hidden }, control: () => selected.push(hidden) > 0 });
  const dock = { follow: () => {} };
  globalThis.game = { ...globalThis.game, user: { isGM: false } };
  globalThis.canvas = { tokens: { controlled: [], placeables: [token(true), token(false)] } };
  Dock.prototype.show.call(dock, familiar);
  assert.deepEqual(selected, [false], "the token the GM hid is passed over; the one a module hides is selected");
  canvas.tokens.placeables = [token(true)];
  Dock.prototype.show.call(dock, familiar);
  assert.deepEqual(selected, [false], "only a GM-hidden token: nothing selected");
  assert.equal(dockActor(), familiar, "kept in the dock instead");
  pickActor(null);
  delete globalThis.canvas;
});

test("the party shares out the room beside the checks, up to a size; a second row keeps low", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-pick \{ --pick-h: 76px; flex: 1 1 0;[^}]*repeat\(auto-fit, minmax\(62px, 1fr\)\)/);
  assert.match(css, /\.docker-pick:has\(> :nth-child\(7\)\) \{ --pick-h: 58px; \}/);
  assert.match(css, /\.docker-wrap \.docker-pick-pm \{[^}]*width: 100%; max-width: 92px;/);
  assert.match(css, /\.docker-pick-portrait \{[^}]*height: var\(--pick-h\);/);
});
