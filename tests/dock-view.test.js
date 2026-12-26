import test from "node:test";
import assert from "node:assert/strict";
import { dockHtml, esc, pictureFailed, toolsBesideHp } from "../scripts/ui/dock-view.js";
import { healthState, healthTone } from "../scripts/domain/health.js";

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
  gear: { coins: [{ unit: "gp", value: 5 }], bulk: null, invested: null, groups: [] },
  economy: { budget: 3, spent: 1, reactionUsed: false, attacks: 1 },
});

test("more icons than fit beside the name stand on the hit points' line", () => {
  const html = (hp, extra) => dockHtml({ ...data(), heroPoints: null, editsIntel: true, sides: { alliance: "opposition", adjustment: "normal" }, toggles: [{ label: "Rage", checked: false }], hp: { ...data().hp, ...hp }, ...extra }, {}, (key) => key);
  const line = /docker-tools-line[^"]*">[\s\S]*?togglesMenu[\s\S]*?editIntel/;
  assert.match(html({ value: 6, max: 6, temp: 0 }), line);
  assert.doesNotMatch(html({ value: 6, max: 6, temp: 0 }), /docker-tools-rows/);
  assert.deepEqual([[45, 60, 0], [305, 305, 0], [305, 305, 20]].map(([value, max, temp]) => toolsBesideHp({ value, max, temp }, 5)), ["wide", "close", ""]);
  assert.doesNotMatch(html({ value: 1305, max: 1305, temp: 20 }), line);
  assert.doesNotMatch(html({ value: 6, max: 6, temp: 0 }, { heroPoints: { key: "heroPoints", value: 1, max: 3 } }), line);
});

test("beside long hit points the icons stand in two rows: what changes the creature, then what tells about it", () => {
  const html = (extra) => dockHtml({ ...data(), heroPoints: null, hp: { ...data().hp, value: 1305, max: 1305, temp: 20 }, ...extra }, {}, (key) => key);
  const npc = { editsIntel: true, sides: { alliance: "opposition", adjustment: null }, toggles: [{ label: "Rage", checked: false }] };
  const [, first, second] = html(npc).match(/docker-tools-rows"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/div>/);
  assert.match(first, /togglesMenu/);
  assert.doesNotMatch(first, /editIntel/);
  assert.match(second, /editIntel/);
  assert.doesNotMatch(html({ editsIntel: true, toggles: [] }), /docker-tools-rows/);
  assert.doesNotMatch(html({ ...npc, heroPoints: { key: "heroPoints", value: 1, max: 3 } }), /docker-tools-rows/, "hero points are the second row");
});

test("the brain button is there only when the creature's intel can be edited", () => {
  const html = (extra) => dockHtml({ ...data(), ...extra }, {}, (key) => key);
  assert.match(html({ editsIntel: true }), /docker-tools">[\s\S]*data-action="editIntel"[^>]*aria-label="EditIntel"><i class="fa-solid fa-brain">/);
  assert.doesNotMatch(html({}), /editIntel/);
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

test("the next attack is named by its penalty", () => {
  const note = (attacks) => dockHtml({ ...data(), economy: { ...data().economy, attacks } }, { tab: null }).match(/class="docker-map"[^>]*>([^<]*)</)[1];
  assert.deepEqual([0, 1, 2, 3].map(note), ["MapNone", "MapSecond", "MapThird", "MapThird"]);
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

test("health states and tones", () => {
  assert.equal(healthState({ value: 10, max: 10 }).key, "unharmed");
  assert.equal(healthState({ value: 4, max: 10 }).key, "bloodied");
  assert.equal(healthState({ value: 0, max: 10 }).key, "down");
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
  const html = ["move", "find", "other"].map((group) => dockHtml(d, { tab: "skills", skillPick: { calm: group } })).join("");
  assert.match(html, /data-slug="climb" data-statistic="athletics"[^>]*><span class="docker-chip-name">Climb<\/span><span class="action-glyph docker-cost ">1</);
  assert.match(html, /data-slug="earn-income"[^>]*><span class="docker-chip-name">Earn Income<\/span><b>/);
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
  html = dockHtml(d, { tab: "skills", skillPick: { calm: "hinder" } });
  assert.match(html, /data-slug="trip"[^>]*><span[^>]*>Trip<\/span><span[^>]*>1<\/span><span class="docker-map-tag"[^>]*>−5</);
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
  assert.match(html, /class="docker-k-strikes docker-on" data-action="dockTab" data-tab="strikes"/);
  assert.match(dockHtml({ ...d, caster: true }, { tab: null }), /class="docker-tab-empty" disabled[^>]*>Tabs\.spells</);
});

test("no Inventory tab on a creature that carries nothing", () => {
  const nothing = { coins: [], bulk: null, invested: null, groups: [] };
  for (const gear of [nothing, undefined]) {
    const html = dockHtml({ ...data(), gear }, { tab: "inventory" });
    assert.doesNotMatch(html, /Tabs\.inventory|Empty\.Inventory/);
    assert.match(html, /class="docker-k-strikes docker-on"/, "open on the creature before, it falls back");
  }
  assert.match(dockHtml(data(), { tab: null }), /data-tab="inventory"/, "a purse is something");
});

test("monsters have no Exploration tab, characters without activities keep it, closed", () => {
  const d = { ...data(), exploration: [] };
  assert.doesNotMatch(dockHtml({ ...d, isNpc: true }, { tab: null }), /Tabs\.exploration/);
  assert.match(dockHtml({ ...d, isNpc: false }, { tab: null }), /class="docker-tab-empty" disabled[^>]*>Tabs\.exploration</);
});

test("a fight has no Exploration tab, and closes it when it was open", () => {
  const d = (moment) => ({ ...data(), moment, exploration: [{ id: "e", name: "Search", img: "s.webp" }] });
  for (const moment of ["turn", "wait", "dying"]) {
    const html = dockHtml(d(moment), { tab: "exploration" });
    assert.doesNotMatch(html, /Tabs\.exploration|docker-drawer/, moment);
  }
  for (const moment of ["explore", "init"]) assert.match(dockHtml(d(moment), { tab: "exploration" }), /docker-drawer docker-k-exploration/, "what you do on the way in decides how you roll initiative");
});

test("the side panel is there only when it has something in it", () => {
  const d = { ...data(), moment: "turn", hotbar: Array(10).fill(null) };
  const without = dockHtml(d, { tab: null });
  assert.doesNotMatch(without, /<aside class="docker-rail|Rail\./);
  assert.match(without, /class="docker-main docker-no-rail"/);
  const reaction = { id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" };
  assert.doesNotMatch(dockHtml({ ...d, actions: [reaction] }, { tab: null }), /docker-no-rail/);
});

test("drawers start closed; the bar, the character and the side panel are there", () => {
  const actions = [{ id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" }];
  const html = dockHtml({ ...data(), moment: "turn", actions, hotbar: Array(10).fill(null) }, { tab: null });
  assert.doesNotMatch(html, /docker-drawer|aria-expanded="true"/);
  assert.match(html, /docker-tabs[\s\S]*docker-hero[\s\S]*docker-slots[\s\S]*docker-rail/);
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
  const other = { tab: "skills", skillPick: { fight: "other" } };
  assert.doesNotMatch(dockHtml(d, other), /earn-income/);
  assert.match(dockHtml(d, other), /data-action="allSkills"/);
  assert.match(dockHtml(d, { ...other, allSkills: true }), /earn-income/);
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

test("a feat with only the stock picture shows that picture, as its sheet does", () => {
  const d = data();
  d.actions = [{ id: "x", slug: "stand-still", name: "Stand Still", glyph: "R", img: "icons/sundries/books/book-red-exclamation.webp" }];
  assert.match(dockHtml(d, {}), /book-red-exclamation/);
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

test("folded off your turn, reactions still show their names", () => {
  const d = { ...data(), moment: "wait", actions: [{ id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" }] };
  const html = dockHtml(d, { folded: true });
  assert.match(html, /docker-foldend"[\s\S]*data-rail="0"[\s\S]*docker-hb-name">Stand Still</);
  assert.doesNotMatch(html, /docker-fold-quiet/);
});

test("whose turn it is shows only while the initiative tracker doesn't", () => {
  const d = { ...data(), moment: "wait", acting: "Agobard" };
  for (const folded of [true, false]) {
    assert.match(dockHtml(d, { folded }), /docker-moment">Moment\.Turn</);
    assert.doesNotMatch(dockHtml({ ...d, trackerShown: true }, { folded }), /docker-moment/);
  }
  // The tracker can't say whose turn a hidden creature's is.
  assert.match(dockHtml({ ...d, acting: null, trackerShown: true }, { folded: true }), /Moment\.Wait/);
});

test("a picture that failed to load gives way to the icon it would have without one", () => {
  const d = data();
  d.actions = [{ id: "jr", slug: "judicious-retaliation", name: "Judicious Retaliation", glyph: "R", img: "worlds/gone/jr.webp" }];
  d.strikes[0].img = "worlds/gone/sword.webp";
  assert.match(dockHtml(d, { tab: "strikes" }), /<img class="docker-art" src="worlds\/gone\/jr\.webp"[^>]*data-icon="bolt"/);
  assert.match(pictureFailed("worlds/gone/jr.webp", "bolt"), /^<i class="docker-art[^>]*fa-bolt/);
  pictureFailed("worlds/gone/sword.webp", "khanda");
  const html = dockHtml(d, { tab: "strikes" });
  assert.doesNotMatch(html, /worlds\/gone/, "drawing the dock again doesn't ask for it again");
  assert.match(html, /<i class="docker-art[^>]*fa-khanda"[^>]*data-detail="strike:0"/);
});

test("you're next: said on the dock, folded or open, with or without the tracker", () => {
  const d = { ...data(), moment: "wait", acting: "Agobard", trackerShown: true, upNext: true };
  for (const folded of [true, false]) assert.match(dockHtml(d, { folded }), /docker-upnext"[^>]*>.*Moment\.Next</);
  assert.match(dockHtml({ ...d, isNpc: true }, {}), /Moment\.NextNpc</, "the GM isn't the one who acts");
  assert.doesNotMatch(dockHtml({ ...d, acting: null }, {}), /Moment\.Wait/, "one line about waiting is enough");
  assert.doesNotMatch(dockHtml({ ...d, upNext: false }, {}), /docker-upnext/);
});

test("a turn that starts stunned says how many actions that takes", () => {
  const words = { LostOne: "{name}: 1 action lost", LostSome: "{name}: {n} actions lost", LostAll: "{name}: no actions this turn" };
  const t = (key) => words[key] ?? key;
  const at = (value, budget, moment = "turn", slug = "stunned") => dockHtml({ ...data(), moment, economy: { budget, spent: 0, reactionUsed: false, attacks: 0 }, conditions: [{ slug, label: "Stunned", value, img: "s.webp" }] }, {}, t);
  assert.match(at(1, 2), /docker-lost-note"[^>]*data-tooltip="LostStunned"[^>]*>Stunned 1: 1 action lost</);
  assert.match(at(2, 1), /Stunned 2: 2 actions lost</);
  assert.match(at(3, 0), /Stunned 3: no actions this turn</);
  assert.match(at(1, 2, "turn", "slowed"), /data-tooltip="LostSlowed"/);
  assert.doesNotMatch(at(2, 1, "wait"), /docker-lost-note/);
});

test("an effect shows how long it lasts, beside its counter", () => {
  const t = (key) => ({ "Left.Round": "{n}r", "Left.Hour": "{n}h", "LeftLong.Round": "Rounds left: {n}" })[key] ?? key;
  const effect = (extra) => ({ id: "e", label: "Bless", img: "b.webp", value: null, remaining: null, ...extra });
  const html = (extra, moment = "turn") => dockHtml({ ...data(), moment, effects: [effect(extra)] }, {}, t);
  assert.match(html({ remaining: 18 }), /data-hint="Rounds left: 3\nEffectHint"[\s\S]*docker-cond-left ">3r</);
  assert.match(html({ remaining: 6 }), /docker-cond-left docker-last">1r</);
  assert.match(html({ remaining: 7200 }, "explore"), /docker-cond-left ">2h</);
  assert.match(html({ remaining: 18, value: 2 }), /docker-cond-val">2<[\s\S]*docker-cond-left ">3r</);
  assert.doesNotMatch(html({}), /docker-cond-left/);
});

test("effects and the target are on the turn line; folded, only the target", () => {
  const d = { ...data(), effects: [], target: { name: "Ogre" } };
  const html = dockHtml(d, {});
  const line = html.slice(html.indexOf('class="docker-status"'), html.indexOf('class="docker-main"'));
  assert.match(line, /docker-conds"[^>]*aria-label="EffectsRow"[\s\S]*data-action="addCondition"[\s\S]*docker-aim/);
  assert.match(dockHtml({ ...d, endTurn: true }, {}), /<div class="docker-end"><div class="docker-aim">[\s\S]*?<\/div><button[^>]*data-action="endTurn"/, "End turn never wraps away from the target");
  assert.equal(html.split("docker-aim").length, 2, "once");
  assert.match(html, /docker-corner"[\s\S]*docker-hero-points/);
  const folded = dockHtml(d, { folded: true });
  assert.doesNotMatch(folded, /docker-conds/);
  assert.match(folded.slice(folded.indexOf('class="docker-status"')), /docker-aim/);
});

test("the target opens its card, which has the distance and the AC", () => {
  const target = { name: "Ogre", distance: "5 ft", ac: 15, offGuard: true, more: 1 };
  const html = dockHtml({ ...data(), target: { ...target, card: true } }, {});
  const note = html.match(/<button[^>]*class="docker-aim[\s\S]*?<\/button>/)[0];
  assert.match(note, /data-action="targetCard"[\s\S]*Ogre[\s\S]*OffGuard[\s\S]*\+1/);
  assert.doesNotMatch(note, /5 ft|15/);
  // With the creature card switched off there is nothing to open, so the line says it.
  const plain = dockHtml({ ...data(), target }, {});
  assert.doesNotMatch(plain, /targetCard/);
  assert.match(plain, /docker-aim[\s\S]*5 ft[\s\S]*15/);
});

test("a brain beside the target recalls knowledge about it, where the card offers it too", () => {
  const html = (recall, extra = {}) => dockHtml({ ...data(), target: { name: "Ogre", card: true, recall, ...extra } }, {});
  const brain = (text) => text.match(/<button[^>]*data-action="targetRecall"[^>]*>[\s\S]*?<\/button>/)?.[0];
  assert.match(brain(html({ blocked: "" })), /aria-label="TargetRecall: Ogre"[^>]*><i class="[^"]*fa-brain/);
  assert.doesNotMatch(brain(html({ blocked: "" })), /disabled/);
  assert.match(brain(html({ blocked: "Already failed" })), /disabled[^>]*Already failed/);
  assert.equal(brain(html(null)), undefined, "GMs and party members");
  assert.ok(brain(html({ blocked: "" }, { card: false })), "also without the creature card");
  assert.match(html({ blocked: "" }), /data-action="targetCard"[\s\S]*data-action="targetRecall"/);
});

test("reactions are beside the bar, not in the tab as well", () => {
  const d = { ...data(), actions: [{ id: "bw", slug: "breath-weapon", name: "Breath Weapon", glyph: "2", img: "" }, { id: "wd", slug: "wing-deflection", name: "Wing Deflection", glyph: "R", img: "" }] };
  const drawer = (extra) => { const html = dockHtml({ ...d, ...extra }, { tab: "actions" }); return html.slice(html.indexOf("docker-drawer"), html.indexOf('class="docker-heads"')).replaceAll("­", ""); };
  assert.match(drawer({ moment: "turn" }), /Breath Weapon/);
  assert.doesNotMatch(drawer({ moment: "turn" }), /Wing Deflection/);
  // While exploring the panel beside the bar shows activities instead.
  assert.match(drawer({ moment: "explore", exploration: [{ id: "s", name: "Scout" }] }), /Wing Deflection/);
});

test("the tabs are words on the dock's top edge, with Find, the fold button and the handle; folded, only the handle", () => {
  const edge = (ui) => { const html = dockHtml({ ...data(), macros: [], spells: [], caster: true }, ui); return html.slice(html.indexOf('class="docker-heads"'), html.indexOf('class="docker-dock ')); };
  assert.match(edge({ tab: "strikes" }), /data-tab="strikes"[^>]*>Tabs\.strikes<[\s\S]*data-action="search"[\s\S]*data-action="collapse"[\s\S]*docker-grip/);
  assert.doesNotMatch(edge({ tab: "strikes" }), /data-tab="\w+"[^>]*><i/, "no pictures to learn");
  assert.doesNotMatch(edge({ folded: true }), /docker-tabs|data-action="collapse"/);
  assert.match(edge({ folded: true }), /docker-grip/);
});

test("a player's other creatures get a row of their own above the tabs, so the tabs keep the dock's width", () => {
  const heads = [{ uuid: "Actor.a", name: "Ashes", img: "a.webp", hp: 53, ratio: 1, tone: "good", on: true }, { uuid: "Actor.s", name: "Spark", img: "s.webp", hp: 50, ratio: 1, tone: "good", on: false }];
  const html = dockHtml({ ...data(), heads }, { tab: "strikes" });
  const faces = html.indexOf('class="docker-faces"');
  const edge = html.indexOf('class="docker-heads"');
  assert.ok(faces > -1 && faces < edge, "the faces come first");
  assert.equal((html.slice(faces, edge).match(/data-action="lookAt"/g) ?? []).length, 2);
  assert.doesNotMatch(html.slice(edge, html.indexOf('class="docker-dock ')), /lookAt/, "none in the tab row");
  assert.doesNotMatch(dockHtml(data(), { tab: "strikes" }), /docker-faces/, "no row without them");
});

test("the Spells tab names the entry, even the only one, with how it casts, its DC and attack", () => {
  const entry = { id: "w", name: "Arcane Prepared Spells", kind: "prepared", dc: 21, mod: 11, groups: [{ id: "1", label: "1st", spells: [{ id: "f", name: "Fear", slot: 0, rank: 1 }] }] };
  const html = dockHtml({ ...data(), spells: [entry] }, { tab: "spells" });
  assert.match(html, /<h4 class="docker-spell-entry">Arcane Prepared Spells<small>Details\.Prep\.prepared · Details\.DC 21 · Details\.Attack \+11<\/small><\/h4>/);
  assert.match(dockHtml({ ...data(), spells: [{ ...entry, kind: "items", dc: null, mod: null }] }, { tab: "spells" }), /<h4 class="docker-spell-entry">Arcane Prepared Spells<\/h4>/, "nothing to add, and no word for that kind");
});

test("a tab, its panel and its slots share one colour", () => {
  const slot = (action, dataset = {}) => ({ action, dataset, label: action, img: null, icon: null, glyph: "1" });
  const bar = [slot("strikeAny", { index: "0" }), slot("basicAction", { slug: "stride" }), slot("basicAction", { slug: "trip", statistic: "athletics" }), slot("consumable", { id: "x" }), slot("spell", { id: "y" })];
  const actions = [{ id: "ss", slug: "stand-still", name: "Stand Still", glyph: "R", img: "" }];
  const html = dockHtml({ ...data(), moment: "turn", actions, hotbar: [...bar, ...Array(5).fill(null)] }, { tab: "strikes" });
  assert.match(html, /class="docker-drawer docker-k-strikes"/);
  for (const key of ["strikes", "actions", "inventory", "skills"]) assert.match(html, new RegExp(`class="docker-k-${key}[^"]*" data-action="dockTab" data-tab="${key}"`));
  const kinds = [...html.matchAll(/class="docker-hb docker-k-(\w+)[^"]*" data-hotbar/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["strikes", "actions", "skills", "inventory", "spells"]);
  assert.match(html, /docker-rail-reactions docker-k-reactions/);
});

test("the dock shows the moment and how hurt the creature is", () => {
  const html = (d) => dockHtml({ ...data(), ...d }, {});
  assert.match(html({ moment: "turn" }), /class="docker-dock docker-m-turn"/);
  assert.match(html({ hp: { value: 5, max: 50, temp: 0, ratio: 0.1, tone: "bad" } }), /class="docker-hero docker-h-bad"/);
});

test("a reaction that is blocked, not used, says so", () => {
  const actions = [{ id: "r", name: "Shield Block", slug: "shield-block", glyph: "R" }];
  const html = (economy) => dockHtml({ ...data(), actions, moment: "wait", economy: { budget: 3, spent: 0, attacks: 0, reactionUsed: true, ...economy } }, {});
  assert.match(html({ reactionBlocked: "No reaction until its first turn" }), /Slot\.ReactionBlocked/);
  assert.match(html({ reactionBlocked: "No reaction until its first turn" }), /data-action="reaction" data-tooltip="No reaction until its first turn"/);
  assert.match(html({}), /Slot\.ReactionUsed/);
});

test("off the creature's turn the GM can change its reaction, not its actions", () => {
  const html = (reactionReadOnly) => dockHtml({ ...data(), moment: "wait", economy: { budget: 3, spent: 0, attacks: 0, reactionUsed: true, readOnly: true, reactionReadOnly } }, {});
  assert.match(html(false), /docker-actions docker-readonly/);
  assert.match(html(false), /class="docker-react docker-spent" data-action="reaction" data-tooltip="Reaction"/);
  assert.match(html(true), /class="docker-react docker-spent docker-readonly" data-action="reaction" data-tooltip="ReactionCombater"/);
});

test("an open drawer is a panel of its own above the dock, so the bar stays put", () => {
  const html = dockHtml(data(), { tab: "strikes" });
  assert.ok(html.indexOf("docker-drawer") < html.indexOf("docker-heads"));
  const main = (x) => x.slice(x.indexOf('class="docker-main"'));
  assert.equal(main(html), main(dockHtml(data(), { tab: null })));
  assert.doesNotMatch(dockHtml(data(), { tab: "strikes", folded: true }), /docker-drawer/);
});

test("a lone list of rituals still has its name, and mythic points theirs", () => {
  const html = dockHtml({ ...data(), heroPoints: { key: "mythicPoints", value: 2, max: 3 }, spells: [{ id: "rituals", ritual: true, name: "Rituals", groups: [{ id: "6", label: "6th", spells: [{ id: "r", name: "Commune", glyph: "1 day" }] }] }] }, { tab: "spells" });
  assert.match(html, /<h4 class="docker-spell-entry">Rituals<\/h4>[\s\S]*Commune[\s\S]*1 day/);
  assert.match(html, /docker-hero-points">Mythic /);
});

test("a pinned dock without a creature keeps the user's macros and says how to fill it", async () => {
  const { emptyDockHtml } = await import("../scripts/ui/dock-view.js");
  const pages = [{ page: 1, macros: [{ slot: 1, uuid: "Macro.a", name: "Light", img: "a.webp" }] }];
  const closed = emptyDockHtml({ macros: { pages } }, { tab: null, scale: 1 }, (key) => key);
  assert.match(closed, /class="docker-wrap docker-unfilled"/);
  assert.match(closed, /data-action="dockTab" data-tab="macros"/);
  assert.match(closed, /NoCreature/);
  assert.match(closed, /docker-grip/, "it can still be moved");
  assert.doesNotMatch(closed, /docker-drawer/);
  const open = emptyDockHtml({ macros: { pages } }, { tab: "macros", scale: 1 }, (key) => key);
  assert.match(open, /docker-drawer docker-k-macros[\s\S]*data-uuid="Macro\.a"/);
  assert.doesNotMatch(emptyDockHtml({ macros: null }, { tab: "macros" }, (key) => key), /docker-drawer|data-tab="macros"/, "no Macros tab, nothing to open");
});

test("Area Fire shows its DC and its two actions, and isn't the next attack in line", () => {
  const d = data();
  const area = { kind: "area-fire", label: "Area Fire", cost: 2, dc: 20 };
  d.strikes = [{ index: 0, label: "Flamethrower", img: "f.webp", ready: true, traits: [], variants: [{ index: 0, label: "DC 20", title: "Area Fire (DC 20)" }], hasDamage: false, area,
    altUsages: [{ index: 0, label: "Ranged", variants: [{ index: 0, label: "+9" }, { index: 1, label: "+4" }], hasDamage: true, area: null }] }];
  d.economy.attacks = 0;
  const html = dockHtml(d, { tab: "strikes", openStrike: 0 });
  assert.match(html, /data-action="strike" data-index="0" data-variant="0" data-alt=""[^>]*>DC 20<span class="action-glyph docker-cost[^"]*">2<\/span><\/button>/);
  assert.doesNotMatch(html, /class="docker-next"[^>]*data-index="0" data-variant="0" data-alt=""/);
  assert.match(html, /class="docker-next" data-action="strike" data-index="0" data-variant="0" data-alt="0"/, "its plain Strike still is");
});

test("passives are listed under the actions, an aura tinted with its radius; a click posts it", () => {
  const passives = [{ id: "p1", name: "Frightful Presence", img: "p.webp", aura: true, radius: 90 }, { id: "p2", name: "Darkvision", img: "d.webp", aura: false, radius: null }];
  const html = dockHtml({ ...data(), isNpc: true, passives }, { tab: "actions" });
  assert.match(html, /Groups\.Passives/);
  assert.match(html, /class="docker-card docker-passive docker-aura" data-action="itemAction" data-detail="item:p1" data-id="p1">.*Frightful Presence.*<small>90 ft<\/small>/s);
  assert.match(html, /class="docker-card docker-passive" data-action="itemAction" data-detail="item:p2" data-id="p2">/);
  assert.ok(html.indexOf("Sudden Charge") < html.indexOf("Frightful Presence"));
  assert.doesNotMatch(dockHtml({ ...data(), passives: [] }, { tab: "actions" }), /Groups\.Passives/);
});

test("Toolbelt's hero actions are a group of their own on the actions tab", () => {
  const heroActions = { actions: [{ uuid: "J.a", name: "Reverse Strike" }], usable: true, noPoint: false, draw: 1, discard: 0, canTrade: true, isGM: false };
  const html = dockHtml({ ...data(), heroActions }, { tab: "actions" });
  assert.match(html, /HeroActions\.Title/);
  assert.match(html, /class="docker-card " data-action="heroAction" data-detail="hero:J\.a" data-uuid="J\.a"/);
  assert.match(html, /data-action="heroDraw"[^>]*>.*Draw \(1\)/s);
  assert.match(html, /data-action="heroTrade"/);
  assert.doesNotMatch(html, /data-action="heroGive"/);
  const spent = dockHtml({ ...data(), heroActions: { ...heroActions, usable: false, noPoint: true } }, { tab: "actions" });
  assert.match(spent, /class="docker-card docker-expended" data-action="heroAction"/);
  assert.doesNotMatch(dockHtml({ ...data(), heroActions: null }, { tab: "actions" }), /HeroActions\.Title/);
});

test("an item's bulk is a small weight mark on its amount's lower edge, not a line of its own", () => {
  const gear = { coins: [], bulk: null, invested: null, groups: [{ kind: "carried", label: "Carried", items: [{ id: "e1", name: "Elixir of Life (Minor)", img: "e.webp", usable: true, quantity: 4, countable: true, bulk: "L", invested: null, glyph: "1" }] }] };
  const html = dockHtml({ ...data(), gear }, { tab: "inventory" });
  assert.match(html, /<span class="docker-amount"><input type="number" class="docker-qty-input"[^>]*><span class="docker-bulk docker-bulk-badge" aria-label="Gear\.Bulk L">L<\/span><\/span>/, "a badge on the amount's corner");
  assert.doesNotMatch(html, /<small>[^<]*Gear\.Bulk/);
});

test("without an amount, the bulk still sits where an amount's corner would be", () => {
  const gear = { coins: [], bulk: null, invested: null, groups: [{ kind: "carried", label: "Carried", items: [{ id: "w1", name: "Fiddle", img: "f.webp", usable: false, countable: false, bulk: "1", invested: null }] }] };
  const html = dockHtml({ ...data(), gear }, { tab: "inventory" });
  assert.match(html, /<span class="docker-amount docker-no-qty"><span class="docker-bulk docker-bulk-on"[^>]*><i class="fa-solid fa-weight-hanging"><\/i><b>1<\/b><\/span><\/span>/);
  const long = dockHtml({ ...data(), gear: { ...gear, groups: [{ ...gear.groups[0], items: [{ ...gear.groups[0].items[0], bulk: "5; 8L" }] }] } }, { tab: "inventory" });
  assert.match(long, /<span class="docker-bulk"[^>]*><i class="fa-solid fa-weight-hanging"><\/i>5; 8L<\/span>/, "too long for the weight: beside it");
});

test("no hover text that only says what is on show, or what a click plainly does", () => {
  const html = dockHtml({ ...data(), hotbar: [null], pages: { page: 0, count: 1, more: false, mode: "explore" } }, { tab: "actions" });
  assert.doesNotMatch(html, /data-tooltip="HotbarEmpty"/, "an empty slot says Drag here already");
  assert.doesNotMatch(html, /data-action="collapse" data-tooltip/, "the chevron folds");
  assert.doesNotMatch(html, /data-tooltip="ResizeHint"/, "the cursor shows a drawer edge resizes");
  assert.doesNotMatch(html, /BarMode\.Hint/, "the mode buttons say only which bar");
});

test("no Strikes tab on a creature with no strikes or blasts; an open one falls back to Actions", () => {
  const html = dockHtml({ ...data(), strikes: [], blasts: [] }, { tab: "strikes" });
  assert.doesNotMatch(html, /data-tab="strikes"|Empty\.Strikes/);
  assert.match(html, /class="docker-k-actions docker-on"/);
  assert.match(dockHtml({ ...data(), strikes: [], blasts: [{ id: "b" }] }, { tab: null }), /data-tab="strikes"/, "a kineticist's blast is a strike");
});

test("tabs that don't fit go into a More menu, never the open one", async () => {
  const { fitTabs, tabsOut } = await import("../scripts/ui/tab-fit.js");
  // A strip room for three names: each tab overflows while more than three are on it.
  const cls = (on) => { const set = new Set(on ? ["docker-on"] : []); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: () => {} }; };
  const tabs = ["strikes", "actions", "spells", "skills", "macros"].map((key, i) => ({ dataset: { key }, classList: cls(i === 4), textContent: key, disabled: false, clientWidth: 50 }));
  const shown = () => tabs.filter((b) => !b.classList.contains("docker-tab-out")).length;
  for (const b of tabs) Object.defineProperty(b, "scrollWidth", { get: () => (shown() > 3 ? 80 : 40) });
  const more = { classList: cls(false) };
  const nav = { querySelector: () => more, querySelectorAll: () => tabs };
  const root = { querySelector: () => nav, querySelectorAll: () => tabs.filter((b) => b.classList.contains("docker-tab-out")) };
  fitTabs(root);
  assert.equal(more.classList.contains("is-shown"), true);
  assert.deepEqual(tabsOut(root).map((x) => x.key), ["spells", "skills"]);
  assert.equal(tabs[4].classList.contains("docker-tab-out"), false, "the open tab stays");
});
