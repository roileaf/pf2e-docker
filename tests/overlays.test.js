import test from "node:test";
import assert from "node:assert/strict";
// The overlays extend Foundry's ApplicationV2; a bare stand-in is enough to test their pure view functions.
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { buildCommands, searchCommands } = await import("../scripts/ui/search.js");
const { ribbonHtml, ribbonView } = await import("../scripts/ui/ribbon.js");
const { partyHtml } = await import("../scripts/ui/party.js");
const { clockHtml, diceHtml, poolFormula } = await import("../scripts/ui/clock.js");
const { targetHtml } = await import("../scripts/ui/target-card.js");
const { dockHtml, slotsHtml } = await import("../scripts/ui/dock-view.js");

const tr = (key) => key;

test("search finds strikes, skill actions and spells; every word must match", () => {
  const commands = buildCommands({
    strikes: [{ index: 0, label: "Longsword", img: "s.webp", variants: [{ index: 0, label: "+13" }], hasDamage: true, auxiliary: [] }],
    skills: [{ slug: "athletics", label: "Athletics", actions: [{ slug: "trip", name: "Trip", glyph: "1" }] }],
    spells: [{ id: "e1", name: "Arcane", groups: [{ id: 1, label: "1st Rank", spells: [{ id: "s1", name: "Fear", rank: 1, slot: 0, cost: true, glyph: "2" }] }] }],
    saves: [], basicActions: [], actions: [], inventory: [], exploration: [],
  }, tr);
  assert.equal(searchCommands(commands, "trip")[0].dataset.statistic, "athletics");
  assert.equal(searchCommands(commands, "long dam")[0].action, "damage");
  assert.equal(searchCommands(commands, "fear")[0].dataset.entry, "e1");
  assert.deepEqual(searchCommands(commands, "fear zzz"), []);
});

test("ribbon hides hidden combatants and health numbers from players", () => {
  const combat = {
    started: true, round: 2,
    turns: [
      { id: "a", name: "Kael", isOwner: true, hidden: false, initiative: 21, actor: { system: { attributes: { hp: { value: 50, max: 100 } } }, hasPlayerOwner: true } },
      { id: "b", name: "Redcap", isOwner: false, hidden: false, playersCanSeeName: false, initiative: 19, actor: { system: { attributes: { hp: { value: 30, max: 100 } } } } },
      { id: "c", name: "Ambusher", isOwner: false, hidden: true, initiative: 15, actor: null },
    ],
  };
  combat.combatant = combat.turns[0];
  const view = ribbonView(combat, { isGM: false });
  assert.equal(view.entries.length, 2);
  const html = ribbonHtml(view, tr);
  assert.match(html, /docker-rb-current[^"]*" data-combatant="a" data-combatant-id="a" title="Kael"/);
  assert.match(html, /data-combatant="b" data-combatant-id="b" title="Unknown"/);
  assert.match(html, /Band\.bloodied/);
  assert.doesNotMatch(html, /previousTurn|endCombat/);
  assert.match(ribbonHtml(ribbonView(combat, { isGM: true }), tr), /data-action="nextTurn"/);
});

test("party frames show numbers only when revealed", () => {
  const html = partyHtml([
    { id: "1", name: "Ed", img: "e.webp", onScene: true, active: true, conditions: [], health: { value: 40, max: 58, temp: 0, ratio: 0.69, tone: "good", reveal: true } },
    { id: "2", name: "Silva", img: "s.webp", onScene: false, active: false, conditions: [], health: { value: 10, max: 48, temp: 0, ratio: 0.2, tone: "bad", reveal: false } },
  ], tr);
  assert.match(html, /docker-pm-active[^>]*data-actor="1"[\s\S]*40\/58/);
  assert.doesNotMatch(html, /10\/48/);
  assert.match(html, /docker-pm-away/);
});

test("dice pool formula, clock and hover card render", () => {
  assert.equal(poolFormula(["d6", "d8", "d6"]), "2d6 + 1d8");
  assert.match(diceHtml({ pool: ["d6", "d6"] }, tr), /2d6[\s\S]*rollPool/);
  assert.match(diceHtml({ last: { formula: "1d20", total: 17 } }, tr), /1d20 = <b>17<\/b>/);
  assert.match(clockHtml({ date: "Oathday", time: "08:38", dayFraction: 0.5 }), /left:50\.0%/);
  const card = targetHtml({ name: "Redcap", level: null, health: { band: "hurt", reveal: false }, conditions: [{ label: "Off-Guard" }], distance: "20 ft", gm: null, player: true }, tr);
  assert.match(card, /Band\.hurt/);
  assert.match(card, /20 ft/);
  assert.match(card, /RecallHint/); // as the brain icon's tooltip
});

test("the bar: filled and empty slots", () => {
  const slots = Array.from({ length: 10 }, () => null);
  slots[0] = { action: "strike", dataset: {}, label: "Longsword +13", img: "s.webp", glyph: "1" };
  const html = slotsHtml({ hotbar: slots, moment: "turn" }, tr);
  assert.equal((html.match(/data-hotbar=/g) ?? []).length, 10);
  assert.match(html, /data-hotbar="0" draggable="true"[^>]*><kbd>1<\/kbd><img/);
  assert.match(html, /data-hotbar="9"[^>]*><kbd>0<\/kbd>/);
});

test("ribbon: GM gets encounter controls, players get End turn on their own turn", () => {
  const pc = { id: "a", name: "Kael", isOwner: true, hidden: false, initiative: null, actor: { hasPlayerOwner: true, system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const npc = { id: "b", name: "Goblin", isOwner: false, hidden: false, initiative: null, actor: { system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const prep = { started: false, round: 0, turns: [pc, npc] };
  const gmPrep = ribbonHtml(ribbonView(prep, { isGM: true }), tr);
  assert.match(gmPrep, /data-action="startCombat"/);
  assert.match(gmPrep, /data-action="rollNPC"/);
  assert.match(gmPrep, /data-action="rollInitiative" data-combatant="a"/);
  // Players can roll for their own combatant only, and see no encounter controls before it starts.
  const playerPrep = ribbonHtml(ribbonView({ ...prep, isOwnerOnly: true, turns: [pc, { ...npc, isOwner: false }] }, { isGM: false }), tr);
  assert.match(playerPrep, /rollInitiative" data-combatant="a"/);
  assert.doesNotMatch(playerPrep, /rollInitiative" data-combatant="b"/);
  assert.doesNotMatch(playerPrep, /startCombat/);
  const running = { started: true, round: 1, turns: [{ ...pc, initiative: 20 }, { ...npc, initiative: 10 }] };
  running.combatant = running.turns[0];
  const gm = ribbonHtml(ribbonView(running, { isGM: true }), tr);
  // Previous/next turn are buttons; the rest sits in the Encounter menu (listed on its button).
  for (const action of ["previousTurn", "nextTurn"]) assert.match(gm, new RegExp(`data-action="${action}"`));
  assert.match(gm, /data-action="ribbonMore" data-items="previousRound nextRound toggleSceneLink clearMovement endCombat"/);
  assert.doesNotMatch(gm, /rollNPC/);
  assert.match(ribbonHtml(ribbonView(running, { isGM: false }), tr), /docker-rb-begin" data-action="nextTurn">EndTurn/);
});

test("stat grade picks the nearest column, ties go toward Moderate", async () => {
  const { gradeStat } = await import("../scripts/domain/scale.js");
  const table = { 13: { Extreme: 29, High: 26, Moderate: 23, Low: 20, Terrible: 18 } };
  assert.equal(gradeStat(table, 13, 24).key, "Moderate");
  assert.equal(gradeStat(table, 13, 25).key, "High");
  assert.equal(gradeStat(table, 13, 30).key, "Extreme");
  assert.equal(gradeStat(table, 30, 30), null); // clamped to 24, absent in this table
  assert.equal(gradeStat(table, 13, Number.NaN), null);
});

test("hover card: GM line carries AC, saves, Perception and the Recall Knowledge DC", () => {
  const card = targetHtml({
    name: "Giant Centipede", level: -1, health: { value: 8, max: 8, tone: "good", reveal: true }, conditions: [], distance: "5 ft", player: false,
    gm: { ac: 15, saves: [{ slug: "fortitude", mod: 3 }], perception: 6, rk: 13 },
  }, tr);
  assert.match(card, /<header><b>Giant Centipede<\/b><small>Level<\/small><span class="docker-tc-hp[^"]*">8\/8<\/span><\/header>/);
  assert.match(card, /AC <b>15<\/b>[\s\S]*Save\.fortitude<b>\+3<\/b>[\s\S]*Perception <b>\+6<\/b>[\s\S]*<b>13<\/b>/);
  assert.doesNotMatch(card, /RecallHint/);
});

test("search ranks a skill's own actions above names that only contain the letters", () => {
  const commands = buildCommands({
    strikes: [], actions: [], basicActions: [], saves: [], inventory: [], exploration: [], spells: [],
    skills: [
      { slug: "athletics", label: "Athletics", actions: [{ slug: "trip", name: "Trip", glyph: "1" }] },
      { slug: "diplomacy", label: "Diplomacy", actions: [{ slug: "gather-information", name: "Gather Information" }] },
    ],
  }, (key) => key);
  const names = searchCommands(commands, "ath").map((c) => c.label);
  assert.deepEqual(names.slice(0, 2), ["Athletics", "Trip"]);
  assert.ok(!names.includes("Gather Information")); // mid-word hit, dropped while better ones exist
  assert.deepEqual(searchCommands(commands, "ather").map((c) => c.label), ["Gather Information"]); // shown when it's all there is
});

test("secret party check card: totals, natural 20/1 and degrees against a DC", async () => {
  const { partyCheckHtml } = await import("../scripts/foundry/gm.js");
  const html = partyCheckHtml("Secret check: Perception", [
    { name: "Ed", total: 25, die: 20, degree: 3 },
    { name: "Silva", total: 9, die: 1, degree: 0 },
    { name: "Bob", total: null, die: null, degree: null },
  ], 20, tr);
  assert.match(html, /DC 20/);
  assert.match(html, /docker-criticalSuccess"><td>Ed<\/td><td class="docker-nat20">25/);
  assert.match(html, /docker-nat1">9[\s\S]*Degree\.criticalFailure/);
  assert.match(html, /<td>Bob<\/td><td class="">—/);
  assert.doesNotMatch(partyCheckHtml("x", [{ name: "Ed", total: 12, die: 7, degree: null }], null, tr), /Degree|DC/);
});

test("party frames: GM stats line and check strip only when asked for", () => {
  const member = { id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: { ac: 21, perception: 14, stealth: 13, will: 13 } };
  const gm = partyHtml([member], tr, { checks: true, labels: { perception: "Perc", stealth: "Stealth" } });
  assert.match(gm, /class="docker-pc"[\s\S]*data-check="perception"[^>]*>Perc[\s\S]*data-check="stealth"[^>]*>Stealth[\s\S]*data-check-menu[\s\S]*docker-pc-dc/);
  assert.match(gm, /AC <b>21<\/b>[\s\S]*Perc <b>\+14<\/b>/);
  const player = partyHtml([{ ...member, stats: null }], tr);
  assert.doesNotMatch(player, /docker-pc|docker-pm-stats/);
});

test("ribbon GM tools: hide/defeated per combatant and the difficulty chip", () => {
  const pc = { id: "a", name: "Kael", isOwner: true, hidden: false, initiative: 20, actor: { hasPlayerOwner: true, system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const npc = { id: "b", name: "Goblin", isOwner: true, hidden: true, initiative: 10, actor: { system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const combat = { started: true, round: 1, turns: [pc, npc] };
  combat.combatant = pc;
  const rating = { rating: "severe", xp: 120, partyLevel: 5, size: 4 };
  const html = ribbonHtml(ribbonView(combat, { isGM: true }, { rating, tools: true }), tr);
  assert.match(html, /data-combatant="b" data-action="toggleHidden"/);
  assert.match(html, /docker-on" data-combatant="b" data-action="toggleHidden"/); // already hidden
  assert.match(html, /data-action="toggleDefeated"/);
  assert.match(html, /docker-rating-severe[^>]*>Rating\.severe/);
  const plain = ribbonHtml(ribbonView(combat, { isGM: true }), tr);
  assert.doesNotMatch(plain, /toggleHidden|docker-rb-rating/);
  assert.doesNotMatch(ribbonHtml(ribbonView(combat, { isGM: false }, { rating, tools: true }), tr), /toggleHidden|docker-rb-rating/);
});

test("space savers: one-line party rows, party hidden in combat, End turn without the slot row", () => {
  const member = { id: "a", name: "Kael", img: "k.webp", active: false, onScene: true, conditions: [], health: null, stats: { ac: 20, perception: 7, stealth: 9, will: 8 } };
  const compact = partyHtml([member], tr, { compact: true });
  assert.match(compact, /docker-pm-compact/);
  assert.match(compact, /data-tooltip="[^"]*AC 20/);
  assert.doesNotMatch(compact, /docker-pm-stats/);
  assert.equal(partyHtml([member], tr, { hidden: true }), "");
  assert.match(partyHtml([member], tr, { hidden: true, checks: true }), /data-check/);
  assert.doesNotMatch(partyHtml([member], tr, { hidden: true, checks: true }), /docker-party"/);
  const dock = (endTurn) => dockHtml({ name: "A", hp: {}, saves: [], conditions: [], strikes: [], actions: [], skills: [], spells: [], inventory: [], hotbar: null, endTurn }, {}, tr);
  assert.match(dock(true), /data-action="endTurn"/);
  assert.doesNotMatch(dock(false), /data-action="endTurn"|data-hotbar/);
});
