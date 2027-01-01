// Hovering a creature shows a small tag; a click opens its card. What each user may see on them, and where they go.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { tagHtml, tagPosition, tagView } = await import("../scripts/ui/target-card.js");
const { aimAt, cardHtml, cardView, clickAim, clickedToken, pickCreature } = await import("../scripts/ui/creature-card.js");
const { hitList, saveDcOn } = await import("../scripts/foundry/hits.js");
const { healthState } = await import("../scripts/domain/health.js");
const { creatureConditions, ringOf } = await import("../scripts/foundry/creature.js");

const tr = (key, data) => (data ? `${key}(${Object.values(data).join(",")})` : key);
const gm = { isGM: true };
const player = { isGM: false };

function ogre(extra = {}, token = {}) {
  return {
    name: "Ogre", visible: true, document: { playersCanSeeName: true }, ...token,
    actor: {
      type: "npc", level: 5, isOwner: false, alliance: "opposition", conditions: { active: [] },
      system: { attributes: { hp: { value: 30, max: 75 }, ac: { value: 21 } } },
      saves: { fortitude: { mod: 15, dc: { value: 25 } }, reflex: { mod: 9, dc: { value: 19 } }, will: { mod: 11, dc: { value: 21 } } },
      perception: { mod: 11, dc: { value: 21 } }, identificationDCs: { standard: { dc: 20 } }, ...extra,
    },
  };
}
const from = { distanceTo: () => 20, isFlanking: () => false };

function setup({ settings = {}, modules = {} } = {}) {
  globalThis.canvas = { scene: { grid: { units: "ft" } }, tokens: { controlled: [], placeables: [] } };
  globalThis.game = {
    user: player, combat: null, i18n: { localize: (k) => k, format: (k) => k },
    modules: { get: (id) => modules[id] }, settings: { get: (_m, k) => settings[k] ?? true },
  };
}

test("the tag: distance and health, then one useful thing", () => {
  setup();
  const tag = tagView(ogre(), { user: player, from });
  assert.equal(tag.distance, "20 ft");
  assert.equal(tag.fact, null);
  const html = tagHtml(tag, tr);
  assert.match(html, /20 ft[\s\S]*Band\.bloodied/);
  assert.doesNotMatch(html, /30|75|21/, "no numbers a player shouldn't have");
  assert.doesNotMatch(html, /Ogre/, "the token has its name already");
  const hurt = ogre({ conditions: { active: [{ slug: "frightened", name: "Frightened 2", value: 2, img: "f.webp" }, { slug: "prone", name: "Prone", img: "p.webp" }] } });
  assert.equal(tagView(hurt, { user: player, from }).fact.text, "Frightened 2");
  assert.match(tagHtml(tagView(hurt, { user: player, from, hits: [{ label: "Longsword", need: "8+" }] }), tr), /HitsWith\(Longsword,8\+\)/, "the roll needed comes first");
});

test("the GM's tag has the exact health, and the AC when there is no roll to show", () => {
  setup();
  const html = tagHtml(tagView(ogre(), { user: gm, from }), tr);
  assert.match(html, /Band\.bloodied<\/b><b[^>]*>30\/75/, "the players' word beside the numbers");
  assert.match(html, /AC 21/);
});

test("the tag leaves out a distance the dock shows already, and stays away with nothing to say", () => {
  setup({ modules: { "pf2e-visioner": { active: true, api: { hidesHealthEstimate: () => true } } } });
  assert.equal(tagView(ogre(), { user: player, from, distanceShown: true }), null);
  assert.equal(tagView(ogre(), { user: player, from }).distance, "20 ft");
});

test("the tag sits above the token, steps over Visioner's badges and goes below at the top edge", () => {
  const view = { width: 1000, height: 600 };
  const size = { width: 80, height: 40 };
  const token = { left: 100, right: 200, top: 200, bottom: 300 };
  assert.deepEqual(tagPosition(token, size, view), { left: 110, top: 152 });
  assert.equal(tagPosition(token, size, view, [{ left: 130, right: 170, top: 160, bottom: 196 }]).top, 112);
  assert.equal(tagPosition(token, size, view, [{ left: 600, right: 640, top: 160, bottom: 196 }]).top, 152, "another token's badge");
  assert.equal(tagPosition({ ...token, top: 20, bottom: 120 }, size, view).top, 128);
  assert.equal(tagPosition({ ...token, left: 0, right: 30 }, size, view).left, 8);
});

test("the card: a player sees what is known and question marks for the rest", () => {
  setup();
  const view = cardView(ogre(), { user: player, from, recall: true });
  const html = cardHtml(view, tr);
  assert.match(html, /Ogre/);
  assert.match(html, /Band\.bloodied/);
  assert.equal((html.match(/<b>\?<\/b>/g) ?? []).length, 5, "AC, three saves and Perception");
  assert.match(html, /data-card="recall"/);
  assert.doesNotMatch(html, /30\/75|data-card="damage"|Level/);
  assert.doesNotMatch(html, /\+15|\+9/);
});

test("the card lists effects with their time left; a player sees only what the token shows", () => {
  setup();
  const effect = (id, name, extra = {}, more = {}) => ({ id, name, slug: name.toLowerCase().replace(/[^a-z]+/g, "-"), img: `${id}.webp`, system: { duration: { unit: "minutes" }, tokenIcon: { show: true }, rules: [], ...extra }, ...more });
  const itemTypes = { effect: [
    effect("a", "Spell Effect: Bless", {}, { remainingDuration: { expired: false, remaining: 60 } }),
    effect("b", "Effect: Hidden Aura", { tokenIcon: { show: false } }),
    effect("c", "Secret Curse", { unidentified: true }),
    effect("d", "Effect: Over", {}, { isExpired: true }),
  ], affliction: [effect("e", "Giant Centipede Venom"), effect("f", "Effect: Homemade", {}, { slug: null })] };
  const names = (user) => {
    game.user = user;
    return cardView(ogre({ itemTypes }), { user, from }).effects.map((e) => e.label);
  };
  assert.deepEqual(names(gm), ["Bless", "Hidden Aura", "Secret Curse", "Giant Centipede Venom", "Homemade"]);
  assert.deepEqual(names(player), ["Bless", "Giant Centipede Venom", "Homemade"]);
  const html = cardHtml(cardView(ogre({ itemTypes }), { user: player, from }), tr);
  assert.match(html, /data-tooltip="Spell Effect: Bless&lt;br&gt;LeftLong\.Minute\(1\)"[^>]*><img src="a\.webp" alt=""><span>Bless<\/span><small>Left\.Minute\(1\)<\/small><\/span>/, "no rules text for a player");
  const read = cardHtml(cardView(ogre({ itemTypes, conditions: { active: [{ slug: "prone", name: "Prone", img: "p.webp" }] } }), { user: gm, from }), tr);
  assert.match(read, /data-detail="item:a" data-hint="LeftLong\.Minute\(1\)"[\s\S]*?docker-tc-info/);
  assert.match(read, /data-detail="condition:prone"[^>]*><img[^>]*>Prone<i class="[^"]*docker-tc-info/);
});

test("the card: the GM can have a creature in the air fall", () => {
  setup();
  assert.match(cardHtml(cardView(ogre(), { user: gm, from, fall: true }), tr), /data-card="fall"/);
  assert.doesNotMatch(cardHtml(cardView(ogre(), { user: gm, from }), tr), /data-card="fall"/);
});

test("the card: the GM sees defenses with the lowest save marked, and can change hit points", () => {
  setup();
  const html = cardHtml(cardView(ogre(), { user: gm, from, recall: true, adjust: true }), tr);
  assert.match(html, /30\/75/);
  assert.match(html, /AC<b>21<\/b>/);
  assert.match(html, /docker-tc-low[^>]*>Save\.reflex<b>\+9<\/b>/);
  assert.equal((html.match(/docker-tc-low/g) ?? []).length, 1);
  assert.match(html, /RecallDC[\s\S]*<b>20<\/b>/);
  assert.match(html, /data-card="damage"[\s\S]*data-card="heal"/);
  assert.doesNotMatch(html, /data-card="recall"/, "nothing to recall for the GM");
});

test("the card says what helps you: off-guard, cover and the roll that hits", () => {
  setup();
  const html = cardHtml(cardView(ogre(), { user: gm, from: { distanceTo: () => 5, isFlanking: () => true }, cover: "lesser", hits: [{ label: "Longsword", need: "8+" }] }), tr);
  assert.match(html, /OffGuard/);
  assert.match(html, /Cover\.lesser/);
  assert.match(html, /Hits<\/span><span><span class="docker-tc-chip">Longsword <b>8\+<\/b>/);
  assert.match(html, /AC<b><s>21<\/s> 19<\/b>/, "flanked, as the dock counts it");
});

test("a world that shares the roll needed shares the defenses behind it", () => {
  setup();
  assert.match(cardHtml(cardView(ogre(), { user: player, from, shared: true }), tr), /AC<b>21<\/b>/);
});

test("saves learned in Combater's Intel fill their question marks, vaguer ones stay a line of text", () => {
  const card = (values) => {
    setup({ modules: { "pf2e-combater": { active: true, api: { turn: { intel: () => ({ facts: [{ id: "saves", label: "Saves", values }, { id: "weaknesses", label: "Weaknesses", values: ["Fire 5"] }] }) } } } } });
    return cardHtml(cardView(ogre(), { user: player, from }), tr);
  };
  const exact = card(["Reflex DC 19"]);
  assert.match(exact, /Save\.reflex<b>\+9<\/b>/);
  assert.match(exact, /Save\.will<b>\?<\/b>/);
  assert.doesNotMatch(exact, /Saves/, "not said twice");
  assert.match(exact, /Weaknesses<\/span><span><span class="docker-tc-chip docker-tc-good">Fire 5</);
  assert.match(card(["Reflex low"]), /Saves<\/span><span><span class="docker-tc-chip">Reflex low</);
  // The GM reveals bands: the cell says the band, not a question mark.
  const banded = card(["Fortitude: Mid", "Reflex: Low", "Will DC 21"]);
  assert.match(banded, /Save\.fortitude<b>Mid<\/b>/);
  assert.match(banded, /docker-tc-good[^>]*>Save\.reflex<b>Low<\/b>/, "a low band is good news");
  assert.match(banded, /Save\.will<b>\+11<\/b>/);
  assert.doesNotMatch(banded, /Saves/, "not said twice");
});

test("AC and Perception learned in Combater's Intel fill their tiles, as numbers or bands", () => {
  const card = (facts) => {
    setup({ modules: { "pf2e-combater": { active: true, api: { turn: { intel: () => ({ facts }) } } } } });
    return cardHtml(cardView(ogre(), { user: player, from }), tr);
  };
  const exact = card([{ id: "ac", label: "AC", values: ["AC 23"] }, { id: "perception", label: "Perception", values: ["Perception DC 24"] }]);
  assert.match(exact, /AC<b>23<\/b>/);
  assert.match(exact, /Perception<b>\+14<\/b>/);
  assert.doesNotMatch(exact, /docker-intel-(ac|perception)/, "not said twice");
  const banded = card([{ id: "ac", label: "AC", values: ["AC: High"] }, { id: "perception", label: "Perception", values: ["Perception: Mid"] }]);
  assert.match(banded, /docker-tc-bad[^>]*>AC<b>High<\/b>/);
  assert.match(banded, /docker-tc-mid[^>]*>Perception<b>Mid<\/b>/);
  assert.match(card([{ id: "weaknesses", label: "Weaknesses", values: ["None"] }]), /docker-tc-chip docker-tc-none">None</);
});

test("party members: no question marks, and their numbers when their sheet is open to you", () => {
  setup();
  const seelah = (open) => ogre({ type: "character", alliance: "party", hasPlayerOwner: true, testUserPermission: (_u, level) => open && level === "OBSERVER" }, { name: "Seelah" });
  const closed = cardHtml(cardView(seelah(false), { user: player, from, recall: true, treat: true }), tr);
  assert.doesNotMatch(closed, /\?|data-card="recall"|30\/75/);
  assert.match(closed, /data-card="treat"/);
  assert.match(cardHtml(cardView(seelah(true), { user: player, from }), tr), /30\/75[\s\S]*AC<b>21<\/b>/);
});

test("the card's buttons fit the creature: target, select, and the GM's combatant switches", () => {
  setup();
  const html = cardHtml(cardView(ogre(), { user: gm, from, target: true, aimed: true, select: true, tools: { hidden: true, defeated: false, nameShown: false } }), tr);
  assert.match(html, /docker-on" data-card="target"/);
  assert.match(html, /data-card="select"/);
  assert.match(html, /docker-on" data-card="toggleHidden"/);
  assert.match(html, /data-card="toggleDefeated"[\s\S]*data-card="toggleName"/);
  assert.match(cardHtml(cardView(ogre(), { user: player, from, ping: true }), tr), /data-card="ping"/);
  const plain = cardHtml(cardView(ogre(), { user: player, from }), tr);
  assert.doesNotMatch(plain, /data-card=/);
});

// As PF2e stores them: some conditions are real items marked in their flags, others exist only in memory.
const dyingConditions = () => {
  const stored = (id, slug, by) => ({ id, slug, name: slug, img: `${slug}.webp`, flags: { pf2e: { grantedBy: by ? { id: by } : null } }, system: { references: {} } });
  return [{ ...stored("d", "dying"), name: "Dying 3", value: 3 }, stored("u", "unconscious", "d"), stored("b", "blinded", "u"), stored("p", "prone", "u"), { id: "o", slug: "off-guard", name: "Off-Guard", system: { references: { parent: { id: "p" } } } }];
};

test("the GM's card opens Combater's Intel editor, where there is one", () => {
  setup();
  assert.match(cardHtml(cardView(ogre(), { user: gm, from, editsIntel: true }), tr), /data-card="editIntel"/);
  assert.doesNotMatch(cardHtml(cardView(ogre(), { user: gm, from }), tr), /data-card="editIntel"/);
});

test("a condition that comes with another one isn't listed again", () => {
  assert.deepEqual(creatureConditions({ conditions: { active: dyingConditions() } }).map((c) => c.slug), ["dying"]);
  const fromSpell = { id: "f", slug: "frightened", name: "Frightened 1", flags: { pf2e: { grantedBy: { id: "an-effect" } } } };
  assert.deepEqual(creatureConditions({ conditions: { active: [fromSpell] } }).map((c) => c.slug), ["frightened"], "one that comes from an effect still is");
});

const fallen = (extra = {}) => ogre({
  type: "character", alliance: "party", hasPlayerOwner: true, conditions: { active: dyingConditions() }, hasCondition: (slug) => slug === "off-guard",
  system: { attributes: { hp: { value: 0, max: 63 }, ac: { value: 17 }, dying: { value: 3, max: 4, recoveryDC: 10 } } }, ...extra,
}, { name: "Celdar" });

test("a dying creature: how close to death and the recovery DC, once, in place of the empty bar", () => {
  setup();
  const html = cardHtml(cardView(fallen(), { user: gm, from }), tr);
  assert.match(html, /docker-tc-dying[\s\S]*Dying 3[\s\S]*DiesAt\(4\)[\s\S]*RecoveryDC\(13\)/);
  assert.equal((html.match(/Dying 3/g) ?? []).length, 1);
  assert.doesNotMatch(html, /docker-tc-bar|unconscious|blinded|prone|OffGuard/);
  assert.doesNotMatch(cardHtml(cardView(ogre(), { user: gm, from }), tr), /docker-tc-dying/);
});

test("a dying creature: First Aid and the recovery check come first, aiming steps back to an icon", () => {
  setup();
  const html = cardHtml(cardView(fallen(), { user: gm, from, target: true, select: true, firstAid: true, recover: true }), tr);
  assert.match(html, /docker-tc-main" data-card="firstAid"[\s\S]*data-card="recover"[\s\S]*docker-tc-icon[^>]*data-card="target"/);
  const calm = cardHtml(cardView(ogre(), { user: gm, from, target: true, select: true }), tr);
  assert.match(calm, /data-card="target"><i[^>]*><\/i>Aim/);
  assert.match(calm, /docker-tc-icon" data-card="select"/, "Select is an icon, so the buttons stay on one row");
});

test("creatures of the same name: the card says which one it is", () => {
  setup();
  assert.match(cardHtml(cardView(ogre(), { user: gm, from, number: 2 }), tr), /<b>Ogre 2<\/b>/);
});

test("the rolls that hit: every strike that reaches, easiest first, at its next penalty", () => {
  setup();
  const strike = (label, reach, mods, extra = {}) => ({ type: "strike", label, ready: true, item: { slug: label.toLowerCase(), isMelee: true, reach }, variants: mods.map((m) => ({ label: m })), ...extra });
  const actor = { system: { actions: [strike("Fist", 5, ["+9", "+5"]), strike("Axe", 5, ["+13", "+8 (MAP -5)"], { ready: false }), strike("Spear", 10, ["+12", "+7 (MAP -5)"])] }, getReach: ({ weapon }) => weapon.reach };
  const at = (distance) => ({ actor, distanceTo: () => distance });
  assert.deepEqual(hitList(at(5), ogre(), { ac: 21 }), [{ label: "Spear", need: "9+" }, { label: "Fist", need: "12+" }], "only what is in hand");
  assert.deepEqual(hitList(at(10), ogre(), { ac: 21, attacks: 1 }), [{ label: "Spear", need: "14+" }]);
  assert.deepEqual(hitList(at(30), ogre(), { ac: 21 }), [], "nothing reaches");
  const runed = { actor: { system: { actions: [strike("+1 Striking Longsword", 5, ["+12"], { item: { slug: "longsword", reach: 5, _source: { name: "Longsword" } } })] }, getReach: ({ weapon }) => weapon.reach }, distanceTo: () => 5 };
  assert.equal(hitList(runed, ogre(), { ac: 21 })[0].label, "Longsword", "no numbers beside the roll");
  assert.deepEqual(hitList(at(5), ogre(), {}), [], "AC not known");
  assert.deepEqual(hitList(at(5), ogre({ alliance: "party" }), { ac: 21 }), [], "not against allies");
});

test("what others may only guess, the ring doesn't give away", () => {
  const health = (value, reveal) => ({ value, max: 100, ratio: value / 100, temp: 5, tone: "good", state: healthState({ value, max: 100 }), reveal });
  assert.deepEqual(ringOf(health(71, true)), { ratio: 0.71, tone: "good", temp: 0.05 });
  assert.deepEqual(ringOf(health(71, false)), ringOf(health(52, false)));
  assert.deepEqual(ringOf(null), { ratio: 0, tone: "good", temp: 0 });
});

test("a click opens the card only where it selects nothing the dock would show", () => {
  const token = ogre({ isOwner: false });
  const own = ogre({ isOwner: true, type: "character" });
  const chest = ogre({ isOwner: true, type: "loot" });
  const click = { button: 0, moved: 2, tool: "select" };
  assert.equal(clickedToken(token, click, { dock: true }), token);
  assert.equal(clickedToken(own, click, { dock: true }), null);
  assert.equal(clickedToken(own, click, { dock: false }), own);
  assert.equal(clickedToken(chest, click, { dock: true }), null, "a chest is no creature");
  assert.equal(clickedToken({ actor: { type: "party" } }, click), null);
  for (const change of [{ button: 2 }, { moved: 40 }, { tool: "target" }, { shift: true }]) assert.equal(clickedToken(token, { ...click, ...change }, { dock: true }), null);
  assert.equal(clickedToken(null, click, { dock: true }), null);
});

test("a player's click targets someone else's token, and a second click keeps it", () => {
  const player = { isGM: false };
  const token = { actor: {}, isOwner: false, isTargeted: false };
  const click = { button: 0, moved: 2, tool: "select" };
  assert.deepEqual(clickAim(token, click, player), { on: true, releaseOthers: true });
  assert.deepEqual(clickAim({ ...token, isTargeted: true }, click, player), { on: true, releaseOthers: true });
  assert.deepEqual(clickAim(token, { ...click, shift: true }, player), { on: true, releaseOthers: false });
  assert.deepEqual(clickAim({ ...token, isTargeted: true }, { ...click, shift: true }, player), { on: false, releaseOthers: false });
  assert.equal(clickAim(token, click, { isGM: true }), null, "the GM's clicks select");
  assert.equal(clickAim({ ...token, isOwner: true }, click, player), null, "so do a player's on their own");
  assert.equal(clickAim(null, click, player), null);
  assert.equal(clickAim({ ...token, actor: { type: "loot" } }, click, player), null, "nor is a chest a target");
  for (const change of [{ button: 2 }, { moved: 40 }, { tool: "target" }, { alt: true }]) assert.equal(clickAim(token, { ...click, ...change }, player), null);
});

test("the roll that hits with a bow doesn't count flanking", () => {
  setup();
  const strike = (label, isRanged) => ({ type: "strike", label, ready: true, item: { slug: label.toLowerCase(), isRanged }, variants: [{ label: "+12" }] });
  const at = (isRanged) => ({ actor: { system: { actions: [strike("Weapon", isRanged)] }, getReach: () => 60 }, distanceTo: () => 5 });
  assert.equal(hitList(at(true), ogre(), { ac: 19, rangedAc: 21 })[0].need, "9+");
  assert.equal(hitList(at(false), ogre(), { ac: 19, rangedAc: 21 })[0].need, "7+");
});

test("a creature this user can't see is neither shown on the map nor targeted", () => {
  setup();
  const warnings = [];
  const moves = [];
  globalThis.ui = { notifications: { warn: (key) => warnings.push(key) } };
  canvas.animatePan = (to) => moves.push(to);
  const calls = [];
  const token = (visible) => ({ ...ogre({}, { visible }), center: { x: 1, y: 2 }, isTargeted: false, setTarget: (...args) => calls.push(args) });
  pickCreature({ token: token(false) });
  aimAt(token(false));
  assert.deepEqual([moves.length, calls.length, warnings.length], [0, 0, 2]);
  pickCreature({ token: token(true) });
  aimAt(token(true), { shiftKey: true });
  assert.deepEqual([moves.length, calls], [1, [[true, { releaseOthers: false }]]]);
});

test("who only knows the state gets the word, not a bar that looks like an amount", async () => {
  const { cardHtml } = await import("../scripts/ui/creature-card.js");
  const html = (reveal) => cardHtml({ name: "Ogre", conditions: [], tools: null, health: { value: 40, max: 50, temp: 0, ratio: 0.8, tone: "good", state: healthState({ value: 40, max: 50 }), reveal } }, (key) => key);
  assert.match(html(false), /Band\.scratched/);
  assert.doesNotMatch(html(false), /docker-tc-bar/);
  assert.match(html(true), /40\/50[\s\S]*docker-tc-bar[^>]*--ratio:80%/);
});

test("the dock has its target's distance only while there is no card to open", async () => {
  const { dockHasDistance } = await import("../scripts/ui/target-card.js");
  const settings = { creatureCardEnabled: true, creatureCardShow: true };
  setup();
  game.settings = { get: (_module, key) => settings[key] };
  assert.equal(dockHasDistance({ dock: true, aimed: true }), false, "the hover tag says it");
  settings.creatureCardShow = false;
  assert.equal(dockHasDistance({ dock: true, aimed: true }), true);
  assert.equal(dockHasDistance({ dock: true, aimed: false }), false);
  assert.equal(dockHasDistance({ dock: false, aimed: true }), false);
});

test("the card says when its name is hidden from the players", () => {
  const card = (nameShown) => cardHtml({ name: "Ogre", conditions: [], tools: { hidden: false, defeated: false, nameShown } }, (key) => key);
  assert.match(card(false), /<header>[\s\S]*fa-signature-slash[\s\S]*<\/header>/);
  for (const shown of [true, null]) assert.doesNotMatch(card(shown), /signature-slash/);
});

test("opened from the dock, the card sits above its button", async () => {
  const { cardAbove } = await import("../scripts/ui/creature-card.js");
  const card = { width: 272, height: 200 };
  const view = { width: 1000, height: 800 };
  assert.deepEqual(cardAbove({ left: 600, right: 800, top: 700, bottom: 730 }, card, view), { left: 528, top: 492 });
  assert.deepEqual(cardAbove({ left: 10, right: 100, top: 700, bottom: 730 }, card, view).left, 8, "never off the left edge");
  assert.equal(cardAbove({ left: 600, right: 800, top: 40, bottom: 70 }, card, view).top, 78, "under it when the dock is at the top");
});

test("the card opens Combater's Intel once the party has learned something, strikes and actions included", () => {
  const facts = [{ id: "strikes", label: "Strikes", values: ["Jaws", "Claw"] }, { id: "actions", label: "Actions", values: ["Subsonic Harmonics"] }];
  const combater = (intel) => ({ "pf2e-combater": { active: true, api: { turn: { intel: () => intel, showIntel: async () => true } } } });
  setup({ modules: combater({ facts, note: "" }) });
  const view = cardView(ogre(), { user: player, from, recall: true, intel: true });
  assert.equal(view.intelOpen, true);
  assert.equal(view.recall, true, "more can still be learned");
  assert.match(cardHtml(view, tr), /docker-tc-intel"><header>[\s\S]*data-card="intel"[^>]*>Open</, "opened from the intel header");
  setup({ modules: combater(null) });
  assert.equal(cardView(ogre(), { user: player, from, intel: true }).intelOpen, false, "nothing learned yet");
  setup({ modules: combater({ facts, note: "" }) });
  assert.equal(cardView(ogre(), { user: player, from }).intelOpen, false, "not offered without Combater's window");
});

const spell = (name, range, extra = {}) => ({ id: name, name, type: "spell", rank: 1, isAttack: true, isCantrip: true, isMelee: range === "touch", system: { range: { value: range } }, ...extra });
const caster = (spells, entry = {}, actor = {}) => ({ type: "character", itemTypes: { action: [] }, system: { actions: [] }, getReach: () => 5, spellcasting: { regular: [{ statistic: { check: { mod: 12 }, dc: { value: 22 } }, spells, ...entry }] }, ...actor });
const standing = (actor, distance) => ({ actor, distanceTo: () => distance });

test("spell attacks are one entry: those in range that can still be cast, at the multiple attack penalty", () => {
  setup();
  const spells = [spell("Ignition", "30 feet"), spell("Gouging Claw", "touch"), spell("Fear", "30 feet", { isAttack: false })];
  assert.deepEqual(hitList(standing(caster(spells), 30), ogre(), { ac: 21 }), [{ label: "Spell attack", need: "9+", names: ["Ignition"] }]);
  assert.deepEqual(hitList(standing(caster(spells), 5), ogre(), { ac: 19, rangedAc: 21 }), [{ label: "Spell attack", need: "7+", names: ["Ignition", "Gouging Claw"] }], "flanking counts for the one that touches");
  assert.equal(hitList(standing(caster(spells), 30), ogre(), { ac: 21, attacks: 1 })[0].need, "14+");
  assert.deepEqual(hitList(standing(caster(spells), 60), ogre(), { ac: 21 }), []);
  const bolt = spell("Thunderstrike", "120 feet", { isCantrip: false });
  const hits = (entry, extra = {}) => hitList(standing(caster([{ ...bolt, ...extra }], entry), 30), ogre(), { ac: 21 }).length;
  assert.equal(hits({ isPrepared: true, system: { slots: { slot1: { prepared: [{ id: "Thunderstrike", expended: true }] } } } }), 0, "already cast");
  assert.equal(hits({ isPrepared: true, system: { slots: { slot1: { prepared: [{ id: "Thunderstrike", expended: false }] } } } }), 1);
  assert.equal(hits({ isSpontaneous: true, system: { slots: { slot1: { value: 0 }, slot2: { value: 1 } } } }), 0, "no slot of its rank");
  assert.equal(hits({ isSpontaneous: true, system: { slots: { slot1: { value: 0 }, slot2: { value: 1 } } } }, { system: { ...bolt.system, location: { signature: true } } }), 1, "a signature spell takes a higher one");
});

test("Elemental Blasts: from afar within their range, up close with flanking", () => {
  setup();
  const maps = { map0: "+12", map1: "+7 (MAP -5)", map2: "+2 (MAP -10)" };
  game.pf2e = { ElementalBlast: class { configs = [{ element: "fire", label: "Fire Blast", ready: true, damageTypes: [], maps: { melee: maps, ranged: maps }, range: { max: 60, increment: null } }]; actionCost = 1; } };
  const kineticist = caster([], {}, { itemTypes: { action: [{ slug: "elemental-blast" }] }, rollOptions: { all: { "self:effect:kinetic-aura": true } }, spellcasting: { regular: [] }, classDC: { dc: { value: 20 } } });
  assert.deepEqual(hitList(standing(kineticist, 60), ogre(), { ac: 19, rangedAc: 21 }), [{ label: "Fire Blast", need: "9+" }]);
  assert.deepEqual(hitList(standing(kineticist, 5), ogre(), { ac: 19, rangedAc: 21, attacks: 1 }), [{ label: "Fire Blast", need: "12+" }]);
  assert.deepEqual(hitList(standing(kineticist, 65), ogre(), { ac: 21 }), []);
  assert.equal(saveDcOn(standing(kineticist, 5), ogre()), 20, "impulses use the class DC");
});

test("the save DC: the best spell DC, for foes only", () => {
  setup();
  assert.equal(saveDcOn(standing(caster([]), 5), ogre()), 22);
  assert.equal(saveDcOn(standing(caster([]), 5), ogre({ alliance: "party" })), null);
  assert.equal(saveDcOn(standing(caster([], {}, { spellcasting: { regular: [] }, classDC: { dc: { value: 20 } } }), 5), ogre()), null, "a fighter's class DC isn't one for spells");
});

test("the tag compares two attacks; the card lists them all, and what the creature saves on", () => {
  setup({ settings: { rollNeededShared: false } });
  const hits = [{ label: "Spell attack", need: "9+", names: ["Ignition"] }, { label: "Staff", need: "14+" }, { label: "Fist", need: "15+" }];
  assert.match(tagHtml(tagView(ogre(), { user: gm, from, hits }), tr), /docker-tag-hits">Hits <b>9\+<\/b> Spell attack · <b>14\+<\/b> Staff<\/small>/);
  const html = cardHtml(cardView(ogre(), { user: gm, from, hits, saveDC: 22 }), tr);
  assert.match(html, /docker-tc-good" data-tooltip="Ignition">Spell attack <b>9\+<[\s\S]*Staff <b>14\+<[\s\S]*Fist <b>15\+</);
  assert.match(html, /SavesOn<\/span><span><span class="docker-tc-chip">Save.fortitude <b>7\+<[\s\S]*docker-tc-good">Save.reflex <b>13\+<[\s\S]*Save.will <b>11\+</);
  assert.doesNotMatch(cardHtml(cardView(ogre(), { user: player, from, saveDC: 22 }), tr), /SavesOn/, "nothing learned, nothing given away");
  assert.doesNotMatch(cardHtml(cardView(ogre(), { user: gm, from }), tr), /docker-tc-rolls/);
});

test("a thrown weapon out of reach counts its throw, with the range penalty", () => {
  setup();
  const thrown = { type: "strike", label: "Javelin", ready: true, item: { slug: "javelin", isRanged: true, range: { increment: 30, max: 180 } }, variants: [{ label: "+10" }] };
  const actor = { system: { actions: [{ type: "strike", label: "Javelin", ready: true, item: { slug: "javelin", isMelee: true }, variants: [{ label: "+12" }], altUsages: [thrown] }] }, getReach: () => 5 };
  assert.deepEqual(hitList(standing(actor, 5), ogre(), { ac: 21 }), [{ label: "Javelin", need: "9+" }], "one entry, the easier way");
  assert.deepEqual(hitList(standing(actor, 40), ogre(), { ac: 21 }), [{ label: "Javelin", need: "13+" }]);
});
