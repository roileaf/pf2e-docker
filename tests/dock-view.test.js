import test from "node:test";
import assert from "node:assert/strict";
import { STAT_ICONS, TAB_ICONS, dockHtml, esc, isUntrainedSkill, pictureFailed, railMode } from "../scripts/ui/dock-view.js";
import { healthBand, healthTone } from "../scripts/domain/health.js";

const data = () => ({
  name: "Kael <the Bold>",
  img: "kael.webp",
  levelLabel: "Fighter 7",
  isNpc: false,
  hp: { value: 86, max: 112, temp: 6, ratio: 86 / 112, tone: "good" },
  ac: 25,
  shieldRaised: true,
  shield: { hp: 20, max: 28 },
  perception: 15,
  speed: 25,
  saves: [{ slug: "fortitude", label: "Fortitude", short: "Fort", mod: 17 }],
  heroPoints: { value: 2, max: 3 },
  conditions: [{ slug: "frightened", label: "Frightened", value: 1, img: "f.webp" }],
  strikes: [{ index: 0, label: "Longsword", img: "s.webp", ready: true, traits: ["Versatile P"], variants: [{ index: 0, label: "+16" }, { index: 1, label: "+11" }, { index: 2, label: "+6" }], hasDamage: true }],
  actions: [{ id: "a1", name: "Sudden Charge", img: "a.webp", glyph: "2" }],
  basicActions: [{ slug: "seek", name: "Seek", img: "seek.webp", glyph: "1" }],
  skills: [{ slug: "athletics", label: "Athletics", mod: 16, rank: 2 }],
  spells: [],
  inventory: [],
  economy: { budget: 3, spent: 1, reactionUsed: false, attacks: 1 },
});

test("escapes names", () => {
  assert.equal(esc(`<a href="x">`), "&lt;a href=&quot;x&quot;&gt;");
  assert.match(dockHtml(data(), { tab: "strikes" }), /Kael &lt;the Bold&gt;/);
});

test("draws action glyphs with the PF2e font class, one spent", () => {
  const html = dockHtml(data(), { tab: "strikes" });
  assert.equal((html.match(/class="docker-act /g) ?? []).length, 3);
  assert.equal((html.match(/docker-act docker-spent/g) ?? []).length, 1);
  assert.match(html, /class="action-glyph docker-cost ">R</);
});

test("highlights the strike bonus for the next attack", () => {
  const html = dockHtml(data(), { tab: "strikes" });
  assert.match(html, /class="docker-next" data-action="strike" data-index="0" data-variant="1"/);
});

test("slowed shows a lost action glyph", () => {
  const d = data();
  d.economy.budget = 2;
  assert.equal((dockHtml(d, { tab: "strikes" }).match(/docker-lost/g) ?? []).length, 1);
});

test("actions spent past the budget show as an excess", () => {
  const d = data();
  assert.ok(!dockHtml(d, { tab: "strikes" }).includes("docker-over"));
  d.economy = { ...d.economy, budget: 3, spent: 5 };
  assert.match(dockHtml(d, { tab: "strikes" }), /docker-over[^>]*>[+]2</);
});

test("hides the economy row when the tracker is off", () => {
  const d = data();
  d.economy = null;
  assert.doesNotMatch(dockHtml(d, { tab: "strikes" }), /docker-act/);
});

test("actions tab shows cost glyphs", () => {
  const html = dockHtml(data(), { tab: "actions" });
  assert.match(html, /Sudden Charge<\/b><\/span><span class="action-glyph docker-cost ">2</);
});

test("unknown tab falls back to strikes", () => {
  assert.match(dockHtml(data(), { tab: "nope" }), /docker-strike/);
});

test("health bands and tones", () => {
  assert.equal(healthBand({ value: 10, max: 10 }), "unharmed");
  assert.equal(healthBand({ value: 4, max: 10 }), "bloodied");
  assert.equal(healthBand({ value: 0, max: 10 }), "down");
  assert.equal(healthTone({ value: 9, max: 10 }), "good");
  assert.equal(healthTone({ value: 2, max: 10 }), "bad");
});

test("skills tab shows each skill's actions, with glyphs for encounter actions", () => {
  const d = data();
  d.skills[0].actions = [
    { slug: "climb", name: "Climb", glyph: "1", kind: "" },
    { slug: "earn-income", name: "Earn Income", glyph: "", kind: "downtime" },
  ];
  d.perceptionActions = [{ slug: "seek", name: "Seek", glyph: "1", kind: "" }];
  const html = dockHtml(d, { tab: "skills" });
  assert.match(html, /data-slug="climb" data-statistic="athletics"[^>]*>Climb<span class="action-glyph docker-cost ">1</);
  assert.match(html, /docker-chip docker-chip-slow" data-action="basicAction" data-slug="earn-income"/);
  assert.match(html, /data-slug="seek" data-statistic="perception"/);
});

test("strike shows weapon buttons and attack skill actions show the MAP", () => {
  const d = data();
  d.strikes[0].auxiliary = [{ index: 0, label: "Draw (1H)", glyph: "1", options: [] }];
  d.strikes[0].versatile = [{ value: "piercing", label: "Piercing", glyph: "bow-arrow", selected: true }, { value: "slashing", label: "Slashing", glyph: "axe", selected: false }];
  let html = dockHtml(d, { tab: "strikes", openStrike: 0 });
  assert.match(html, /data-action="auxiliary" data-index="\d+" data-aux="0"[^>]*>Draw \(1H\)/);
  assert.match(html, /class="docker-on" data-action="versatile"[^>]*data-value="piercing"/);
  d.skills[0].actions = [{ slug: "trip", name: "Trip", glyph: "1", kind: "", attack: true }];
  d.economy = { ...(d.economy ?? {}), attacks: 1 };
  html = dockHtml(d, { tab: "skills" });
  assert.match(html, /data-slug="trip"[^>]*>Trip<span[^>]*>1<\/span><span class="docker-map-tag"[^>]*>−5</);
});

test("tabs run from what a turn needs most to what is for outside a fight", () => {
  const d = { ...data(), macros: [], spells: [{ id: "s", name: "Arcane", groups: [] }], exploration: [{ id: "e", name: "Search" }] };
  const order = [...dockHtml(d, { tab: null }).matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["strikes", "actions", "spells", "inventory", "skills", "exploration", "macros"]);
});

test("no Spells tab without spellcasting; a caster with nothing prepared keeps it, closed", () => {
  const d = { ...data(), spells: [], caster: false };
  const html = dockHtml(d, { tab: "spells" });
  assert.doesNotMatch(html, /Tabs\.spells/);
  assert.match(html, /class="docker-on" data-action="dockTab" data-tab="strikes"/);
  assert.match(dockHtml({ ...d, caster: true }, { tab: null }), /class="docker-tab-empty" disabled[^>]*aria-label="Tabs\.spells"/);
  assert.match(dockHtml({ ...d, caster: true }, { tab: null }), /class="docker-tab-empty" disabled title="Tabs\.spells · Empty\.Spells"/, "it keeps the reason it can't open");
});

test("monsters have no Exploration tab, characters without activities keep it, closed", () => {
  const d = { ...data(), exploration: [] };
  assert.doesNotMatch(dockHtml({ ...d, isNpc: true }, { tab: null }), /Tabs\.exploration/);
  assert.match(dockHtml({ ...d, isNpc: false }, { tab: null }), /class="docker-tab-empty" disabled[^>]*aria-label="Tabs\.exploration"/);
});

test("drawers start closed; the tab strip runs along the top, then the character and the bar", () => {
  const html = dockHtml({ ...data(), hotbar: Array(10).fill(null) }, { tab: null });
  assert.doesNotMatch(html, /docker-drawer|aria-expanded="true"/);
  assert.match(html, /docker-tabs[\s\S]*docker-main[\s\S]*docker-hero[\s\S]*docker-slots/);
  assert.doesNotMatch(html, /docker-main[\s\S]*docker-tabs/, "no footer row under the bar");
  assert.match(dockHtml(data(), { tab: "skills" }), /data-tab="skills" aria-expanded="true"/);
});

test("folded, only the top row and End turn are left", () => {
  const html = dockHtml({ ...data(), moment: "turn", endTurn: true, hotbar: Array(10).fill(null) }, { folded: true, tab: "strikes" });
  assert.match(html, /docker-folded[\s\S]*docker-act[\s\S]*data-action="endTurn"[\s\S]*data-action="collapse"/);
  assert.doesNotMatch(html, /docker-hero-top|data-hotbar|docker-tabs|docker-pane/);
});

test("a sheathed weapon leads with Draw; its choices wait behind an arrow", () => {
  const d = data();
  d.strikes[0] = { ...d.strikes[0], ready: false, auxiliary: [{ index: 0, label: "Draw 1H", annotation: "draw", glyph: "1", options: [] }] };
  const html = dockHtml(d, { tab: "strikes" });
  assert.match(html, /class="docker-go" data-action="auxiliary"/);
  assert.doesNotMatch(html, /data-action="strike"|docker-strike-tools/);
  assert.match(html, /data-action="strikeMore" data-index="0" aria-expanded="false"/);
  assert.match(dockHtml(d, { tab: "strikes", openStrike: 0 }), /docker-strike-tools/);
});

test("a fight hides the skill activities that take minutes, until asked", () => {
  const d = { ...data(), moment: "turn" };
  d.skills[0].actions = [{ slug: "climb", name: "Climb", glyph: "1" }, { slug: "earn-income", name: "Earn Income", glyph: "" }];
  assert.doesNotMatch(dockHtml(d, { tab: "skills" }), /earn-income/);
  assert.match(dockHtml(d, { tab: "skills" }), /data-action="allSkills"/);
  assert.match(dockHtml(d, { tab: "skills", allSkills: true }), /earn-income/);
});

test("the target line shows the AC only when it is known", () => {
  const top = (target) => dockHtml({ ...data(), target }, { folded: true });
  assert.match(top({ name: "Ogre", distance: "5 ft", offGuard: true, ac: 24 }), /Ogre[\s\S]*5 ft[\s\S]*OffGuard[\s\S]*AC 24/);
  assert.doesNotMatch(top({ name: "Ogre", distance: "5 ft" }), /AC \d/);
});

test("damage and healing have one way in: the HP number", () => {
  const html = dockHtml({ ...data(), isNpc: true, quickHp: true }, {});
  assert.match(html, /data-action="quickHp"/);
  assert.doesNotMatch(html, /adjustHp|docker-adjust/);
});

test("slots show no number while Foundry's macro bar has the keys", () => {
  const d = { ...data(), hotbar: Array(10).fill(null) };
  assert.match(dockHtml(d, {}), /data-hotbar="0"[^>]*><kbd>1</);
  assert.doesNotMatch(dockHtml({ ...d, slotKeys: false }, {}), /data-hotbar="0"[^>]*><kbd>/);
});

test("the stock feat picture gives way to the dock's own icon", () => {
  const d = data();
  d.actions = [{ id: "x", slug: "stand-still", name: "Stand Still", glyph: "R", img: "icons/sundries/books/book-red-exclamation.webp" }];
  assert.doesNotMatch(dockHtml(d, { tab: "actions" }), /book-red-exclamation/);
});

test("strikes don't say they are attacks", () => {
  const d = data();
  d.strikes[0].traits = [{ slug: "attack", label: "Attack" }, { slug: "agile", label: "Agile" }];
  const html = dockHtml(d, { tab: "strikes" });
  assert.match(html, /docker-trait"[^>]*>Agile</);
  assert.doesNotMatch(html, /docker-trait"[^>]*>Attack</);
});

test("a slot that costs more than is left shows how much in action symbols", () => {
  const d = { ...data(), moment: "turn", economy: { budget: 3, spent: 2, reactionUsed: false, attacks: 0 } };
  d.actions = [{ id: "sc", slug: "sudden-charge", name: "Sudden Charge", glyph: "2", img: "" }];
  d.hotbar = [{ action: "itemAction", dataset: { id: "sc" }, label: "Sudden Charge", glyph: "2" }, ...Array(9).fill(null)];
  assert.match(dockHtml(d, {}), /docker-dim[\s\S]*?Slot\.NeedsActions<\/span><span class="action-glyph docker-cost ">2</);
});

test("folded, the line keeps the hit points and the reactions with their keys", () => {
  const d = { ...data(), moment: "wait", quickHp: true, hp: { value: 12, max: 40, temp: 0, ratio: 0.3, tone: "bad" }, economy: { budget: 3, spent: 0, reactionUsed: false, attacks: 0 } };
  d.actions = [{ id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" }];
  const html = dockHtml(d, { folded: true });
  assert.match(html, /docker-fold-me[\s\S]*data-action="quickHp"[^>]*>12</);
  assert.match(html, /data-rail="0"[\s\S]*⇧1[\s\S]*Stand Still/);
});

test("folded off your turn, reactions are quiet pictures that still say their name to a screen reader", () => {
  const d = { ...data(), moment: "wait", actions: [{ id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" }] };
  assert.match(dockHtml(d, { folded: true }), /docker-foldend docker-fold-quiet"[\s\S]*data-rail="0"[^>]*aria-label="Stand Still"/);
  assert.doesNotMatch(dockHtml({ ...d, moment: "dying" }, { folded: true }), /docker-fold-quiet/, "a recovery check is due now");
});

test("the dock never says whose turn it is: the combat tracker does", () => {
  const d = { ...data(), moment: "wait", acting: "Agobard" };
  for (const folded of [true, false]) assert.doesNotMatch(dockHtml(d, { folded }), /docker-moment|Agobard/);
  // Nobody can say whose turn a hidden creature's is.
  assert.match(dockHtml({ ...d, acting: null }, { folded: true }), /docker-moment">Moment\.Wait</);
});

test("an unfolded dock with nothing to say about the turn has only the conditions in its row", () => {
  const quiet = { ...data(), economy: null, moment: "turn" };
  const row = dockHtml({ ...quiet, conditions: [], effects: [] }, {}).match(/<div class="docker-status">[\s\S]*?<\/div>\s*<nav/)[0];
  assert.match(row, /data-action="addCondition"/);
  assert.doesNotMatch(row, /docker-(?:moment|act|aim|plan)/, "nothing else to say about the turn");
  assert.match(dockHtml(quiet, { folded: true }), /docker-status/, "folded, the row is the whole dock");
  assert.match(dockHtml({ ...quiet, target: { name: "Ogre" } }, {}), /docker-status[\s\S]*Ogre/);
  assert.match(dockHtml({ ...quiet, moment: "explore" }, {}), /docker-status[\s\S]*Moment\.Explore/);
});

test("a picture that failed to load gives way to the icon it would have without one", () => {
  const d = data();
  d.actions = [{ id: "jr", slug: "judicious-retaliation", name: "Judicious Retaliation", glyph: "R", img: "worlds/gone/jr.webp" }];
  d.strikes[0].img = "worlds/gone/sword.webp";
  assert.match(dockHtml(d, { tab: "strikes", railOpen: true }), /<img class="docker-art" src="worlds\/gone\/jr\.webp"[^>]*data-icon="bolt"/);
  assert.match(pictureFailed("worlds/gone/jr.webp", "bolt"), /^<i class="docker-art[^>]*fa-bolt/);
  pictureFailed("worlds/gone/sword.webp", "khanda");
  const html = dockHtml(d, { tab: "strikes", railOpen: true });
  assert.doesNotMatch(html, /worlds\/gone/, "drawing the dock again doesn't ask for it again");
  assert.match(html, /<i class="docker-art[^>]*fa-khanda"[^>]*data-detail="strike:0"/);
});

const reaction = { id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" };

test("the bar is ten pictures by default; the wide tiles with names are a choice", () => {
  const d = { ...data(), hotbar: Array(10).fill(null) };
  const html = dockHtml(d, {});
  assert.match(html, /class="docker-slots docker-icons/);
  assert.equal((html.match(/data-hotbar="\d"/g) ?? []).length, 10);
  assert.match(html, /docker-wrap [^"]*docker-compact/, "the dock shrinks to the pictures");
  const wide = dockHtml({ ...d, iconsOnly: false }, {});
  assert.doesNotMatch(wide, /docker-icons|docker-compact/);
});

test("a picture slot without a hover card says its name and roll in its tooltip", () => {
  const d = { ...data(), hotbar: [{ action: "skill", dataset: { slug: "athletics" }, label: "Athletics" }, ...Array(9).fill(null)] };
  const html = dockHtml(d, {});
  assert.match(html, /data-hotbar="0"[^>]*title="Athletics · \+16[^"]*HotbarHint"/);
  d.hotbar[0] = { action: "itemAction", dataset: { id: "a1" }, now: { id: "a1" }, label: "Sudden Charge", glyph: "2" };
  assert.match(dockHtml(d, {}), /data-hotbar="0"[^>]*data-detail="item:a1"[^>]*aria-label="Sudden Charge"/);
});

test("reactions: hidden with none, in view off your turn, behind a toggle on it", () => {
  const rail = (entries) => ({ kind: "reactions", entries });
  assert.deepEqual(railMode(rail([]), "wait", {}), { show: false, toggleable: false, count: 0 });
  assert.deepEqual(railMode(rail([1, 2]), "wait", {}), { show: true, toggleable: false, count: 2 });
  assert.deepEqual(railMode(rail([1]), "turn", {}), { show: false, toggleable: true, count: 1 });
  assert.deepEqual(railMode(rail([1]), "turn", { railOpen: true }), { show: true, toggleable: true, count: 1 });
  for (const kind of ["dying", "init", "explore"]) {
    assert.deepEqual(railMode({ kind, entries: [1] }, "turn", {}), { show: true, toggleable: false, count: 1 });
    assert.deepEqual(railMode({ kind, entries: [] }, "turn", {}), { show: false, toggleable: false, count: 0 });
  }
});

test("the side panel leaves no empty column, and its toggle shows how many reactions wait", () => {
  const d = { ...data(), moment: "turn", hotbar: Array(10).fill(null) };
  const none = dockHtml(d, {});
  assert.doesNotMatch(none, /docker-rail[ "]|toggleRail/);
  assert.match(none, /docker-wrap [^"]*docker-no-rail/);
  d.actions = [reaction];
  const shut = dockHtml(d, {});
  assert.match(shut, /data-action="toggleRail" aria-expanded="false"[^>]*>[\s\S]*?>R<\/span><b>1<\/b>/);
  assert.doesNotMatch(shut, /<aside class="docker-rail/);
  const open = dockHtml(d, { railOpen: true });
  assert.match(open, /data-action="toggleRail" aria-expanded="true"/);
  assert.match(open, /<aside class="docker-rail docker-rail-reactions/);
  assert.doesNotMatch(open, /docker-no-rail/);
  const waiting = dockHtml({ ...d, moment: "wait" }, {});
  assert.match(waiting, /<aside class="docker-rail docker-rail-reactions/);
  assert.doesNotMatch(waiting, /toggleRail/, "off your turn they stay in view");
});

test("the tabs are icons that carry their names for when they are pointed at; Find, fold and End turn sit at the strip's end", () => {
  const html = dockHtml({ ...data(), endTurn: true, barUndo: true, hotbar: Array(10).fill(null) }, { tab: "skills" });
  const strip = html.match(/<nav class="docker-tabs">[\s\S]*?<\/nav>/)[0];
  assert.match(strip, new RegExp(`data-tab="strikes" aria-expanded="false" aria-label="Tabs.strikes"><i class="fa-solid fa-${TAB_ICONS.strikes}"[^>]*></i><span class="docker-peek">Tabs.strikes</span></button>`));
  assert.doesNotMatch(strip.match(/<button[^>]*data-tab="strikes"[^>]*>/)[0], /title=/, "the label says it; a tooltip would say it twice");
  assert.match(strip, /data-tab="skills" aria-expanded="true"[^>]*><i class="fa-solid fa-dice-d20"/);
  assert.match(strip, /docker-gap[\s\S]*data-action="search"[\s\S]*data-action="undoBar"[\s\S]*data-action="collapse"[\s\S]*data-action="endTurn"/);
  assert.doesNotMatch(strip, /> ?(Find|UndoBar)</, "icons, not words");
});

// PF2e HUD (Idle) draws these with chess-rook, person-running, brain, eye, shoe-prints and person-swimming,
// and its Spells sidebar with wand-magic-sparkles. The dock keeps its own look.
test("the dock's stat and tab icons are its own, not PF2e HUD's", () => {
  const theirs = { fortitude: "chess-rook", reflex: "person-running", will: "brain", perception: "eye", walk: "shoe-prints", swim: "person-swimming" };
  for (const [key, icon] of Object.entries(theirs)) assert.notEqual(STAT_ICONS[key], icon, key);
  assert.notEqual(TAB_ICONS.spells, "wand-magic-sparkles");
});

test("the zoom grip sits beside the handle that moves the dock", () => {
  assert.match(dockHtml(data(), {}), /<span class="docker-grip"[^>]*>[\s\S]*?<\/span><span class="docker-zoom" title="ZoomHint">/);
  assert.match(dockHtml(data(), { folded: true }), /docker-zoom/, "folded too");
});

test("defenses and speed are icons with their values; the full name shows in a tag while pointed at", () => {
  const d = { ...data(), movement: { action: "fly", label: "Fly", value: 40, canChange: false } };
  const defs = dockHtml(d, {}).match(/<div class="docker-defs">[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.match(defs, new RegExp(`aria-label="AC 25"><i class="fa-solid fa-${STAT_ICONS.ac}"[^>]*><\/i><b>25<\/b><span class="docker-peek">AC</span>`));
  assert.match(defs, new RegExp(`data-slug="fortitude" data-label="Fortitude" aria-label="Fortitude \\+17"><i class="fa-solid fa-${STAT_ICONS.fortitude}"[^>]*><\/i><b>\\+17<\/b><span class="docker-peek">Fortitude</span>`));
  assert.match(defs, new RegExp(`data-label="Perception" aria-label="Perception \\+15"><i class="fa-solid fa-${STAT_ICONS.perception}"[^>]*><\/i><b>\\+15<\/b><span class="docker-peek">Perception</span>`));
  assert.match(defs, /aria-label="Fly 40"><i class="fa-solid fa-dove"[^>]*><\/i><b>40<\/b><span class="docker-peek">Fly<\/span>/);
  assert.doesNotMatch(defs, /title="(AC|Fortitude|Perception|Fly)"/, "the tag, not a second browser tooltip");
});

test("conditions and effects end the turn row, after the reaction; the hero points stay with the character", () => {
  const d = { ...data(), effects: [{ id: "e1", label: "Bless", img: "b.webp" }] };
  const html = dockHtml(d, {});
  const status = html.match(/<div class="docker-status">[\s\S]*?<nav class="docker-tabs">/)[0];
  assert.match(status, /docker-react[\s\S]*<div class="docker-conds">[\s\S]*data-slug="frightened"[\s\S]*data-id="e1"[\s\S]*data-action="addCondition"/);
  assert.match(html, /<div class="docker-shelf"><div class="docker-heads">/, "the shelf is only the creatures and the handle");
  const hero = html.match(/<div class="docker-hero">[\s\S]*?<div class="docker-slots|<div class="docker-hero">[\s\S]*$/)[0];
  assert.match(hero, /docker-hero-points/);
  assert.doesNotMatch(hero, /docker-conds|addCondition/);
  assert.doesNotMatch(dockHtml(d, { folded: true }), /docker-conds/);
});

test("an open drawer floats above the dock, outside it", () => {
  const html = dockHtml({ ...data(), hotbar: Array(10).fill(null) }, { tab: "skills" });
  assert.match(html, /<div class="docker-wrap[^>]*>\s*<div class="docker-drawer">(?:<div class="docker-resize"[^>]*><\/div>)+<div class="docker-pane">[\s\S]*<div class="docker-shelf">[\s\S]*<div class="docker-dock">/);
  assert.deepEqual([...html.matchAll(/class="docker-resize" data-edge="(\w+)"/g)].map((m) => m[1]).sort(), ["e", "n", "ne", "nw", "w"], "every edge of an open drawer, bar the bottom, can be dragged");
  assert.doesNotMatch(html.split('<div class="docker-dock">')[1], /docker-drawer/);
  assert.doesNotMatch(dockHtml(data(), { tab: "skills", folded: true }), /docker-drawer/);
});

test("folded dock never gets compact containment, and detail slots carry their live status note", () => {
  const d = {
    ...data(),
    moment: "turn",
    economy: { budget: 3, spent: 2, reactionUsed: false, attacks: 0 },
    actions: [{ id: "sc", slug: "sudden-charge", name: "Sudden Charge", glyph: "2", img: "" }],
    hotbar: [{ action: "itemAction", now: { id: "sc" }, dataset: { id: "sc" }, label: "Sudden Charge", glyph: "2" }, ...Array(9).fill(null)],
  };
  assert.doesNotMatch(dockHtml(d, { folded: true }), /docker-compact/);
  assert.match(dockHtml(d, {}), /data-detail="item:sc"[^>]*data-slot-note="Slot\.NeedsActions"/);
});
