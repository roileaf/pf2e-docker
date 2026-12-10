import test from "node:test";
import assert from "node:assert/strict";
// The overlays extend Foundry's ApplicationV2; a bare stand-in is enough to test their pure view functions.
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { buildCommands, searchCommands } = await import("../scripts/ui/search.js");
const { ribbonHtml, ribbonView } = await import("../scripts/ui/ribbon.js");
const { partyHtml, partyView } = await import("../scripts/ui/party.js");
const { clockHtml, diceHtml, poolFormula } = await import("../scripts/ui/clock.js");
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
  assert.match(html, /docker-rb-current[^"]*" data-combatant="a" data-combatant-id="a" title="Kael/);
  assert.match(html, /data-combatant="b" data-combatant-id="b" title="Unknown/);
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

test("dice pool formula and clock render", () => {
  assert.equal(poolFormula(["d6", "d8", "d6"]), "2d6 + 1d8");
  assert.match(diceHtml({ pool: ["d6", "d6"] }, tr), /2d6[\s\S]*rollPool/);
  assert.match(diceHtml({ last: { formula: "1d20", total: 17 } }, tr), /1d20 = <b>17<\/b>/);
  assert.match(clockHtml({ date: "Oathday", time: "08:38", dayFraction: 0.5 }), /left:50\.0%/);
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

test("party frames: the GM's stats on hover and the check strip only when asked for", () => {
  const member = { id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: { ac: 21, perception: 14, stealth: 13, will: 13 } };
  const gm = partyHtml([member], tr, { checks: true, labels: { perception: "Perc", stealth: "Stealth" } });
  assert.match(gm, /class="docker-pc"[\s\S]*data-check="perception"[^>]*>Perc[\s\S]*data-check="stealth"[^>]*>Stealth[\s\S]*data-check-menu[\s\S]*docker-pc-dc/);
  assert.match(gm, /data-tooltip="[^"]*AC 21 · Perc \+14/);
  const player = partyHtml([{ ...member, stats: null }], tr);
  assert.doesNotMatch(player, /docker-pc|data-tooltip/);
});

test("ribbon GM tools: the difficulty chip (hide and defeated are on the creature's card)", () => {
  const pc = { id: "a", name: "Kael", isOwner: true, hidden: false, initiative: 20, actor: { hasPlayerOwner: true, system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const npc = { id: "b", name: "Goblin", isOwner: true, hidden: true, initiative: 10, actor: { system: { attributes: { hp: { value: 5, max: 10 } } } } };
  const combat = { started: true, round: 1, turns: [pc, npc] };
  combat.combatant = pc;
  const rating = { rating: "severe", xp: 120, partyLevel: 5, size: 4 };
  const html = ribbonHtml(ribbonView(combat, { isGM: true }, { rating, tools: true }), tr);
  assert.match(html, /docker-rb-hidden[^"]*" data-combatant="b"/);
  assert.match(html, /docker-rating-severe[^>]*>Rating\.severe/);
  const plain = ribbonHtml(ribbonView(combat, { isGM: true }), tr);
  assert.doesNotMatch(plain, /docker-rb-rating/);
  assert.doesNotMatch(ribbonHtml(ribbonView(combat, { isGM: false }, { rating, tools: true }), tr), /docker-rb-rating/);
});

test("space savers: one-line party rows, party hidden in combat, End turn without the slot row", () => {
  const member = { id: "a", name: "Kael", img: "k.webp", active: false, onScene: true, conditions: [], health: null, stats: { ac: 20, perception: 7, stealth: 9, will: 8 } };
  const compact = partyHtml([member], tr, { compact: true });
  assert.match(compact, /docker-pm-compact/);
  assert.match(compact, /data-tooltip="[^"]*AC 20/);
  assert.equal(partyHtml([member], tr, { hidden: true }), "");
  assert.match(partyHtml([member], tr, { hidden: true, checks: true }), /data-check/);
  assert.doesNotMatch(partyHtml([member], tr, { hidden: true, checks: true }), /docker-party"/);
  const dock = (endTurn) => dockHtml({ name: "A", hp: {}, saves: [], conditions: [], strikes: [], actions: [], skills: [], spells: [], inventory: [], hotbar: null, endTurn }, {}, tr);
  assert.match(dock(true), /data-action="endTurn"/);
  assert.doesNotMatch(dock(false), /data-action="endTurn"|data-hotbar/);
});

const creature = (name, extra = {}) => ({ name, hasPlayerOwner: true, conditions: { active: [] }, system: { attributes: { hp: { value: 5, max: 10 } } }, ...extra });
function encounter(names, current, extra = {}) {
  const turns = names.map((name, i) => ({ id: name, name, isOwner: true, initiative: 30 - i, actor: creature(name), ...extra[name] }));
  return { started: true, round: 2, turns, combatant: turns.find((c) => c.id === current) };
}

test("the tracker starts with who acts now and marks where the next round begins", () => {
  const view = ribbonView(encounter(["A", "B", "C", "D"], "C"), { isGM: true });
  assert.deepEqual(view.entries.map((e) => [e.id, e.turnsAway, e.newRound]), [["C", 0, false], ["D", 1, false], ["A", 2, true], ["B", 3, false]]);
  const html = ribbonHtml(view, (key, data) => (data ? key + Object.values(data) : key));
  assert.match(html, /data-combatant="C"[\s\S]*NowTurn[\s\S]*data-combatant="D"[\s\S]*NextUp[\s\S]*RoundStart3[\s\S]*data-combatant="A"[\s\S]*InTurns2/);
  assert.equal((html.match(/docker-rb-wrap/g) ?? []).length, 1);
  assert.equal(ribbonView(encounter(["A", "B"], "A"), { isGM: true }).entries.some((e) => e.newRound), false, "the round ends with the last one shown");
});

test("a hidden creature's turn: players see who comes next, nobody as acting", () => {
  const combat = encounter(["A", "B", "C"], "B", { B: { hidden: true } });
  assert.deepEqual(ribbonView(combat, { isGM: false }).entries.map((e) => [e.id, e.turnsAway]), [["C", 1], ["A", 2]]);
});

test("the defeated don't count as turns when the encounter skips them", () => {
  const combat = encounter(["A", "B", "C"], "A", { B: { isDefeated: true } });
  combat.settings = { skipDefeated: true };
  const view = ribbonView(combat, { isGM: true });
  assert.deepEqual(view.entries.map((e) => [e.id, e.turnsAway]), [["A", 0], ["B", null], ["C", 1]]);
  assert.match(ribbonHtml(view, tr), /data-combatant="B"[\s\S]*Down/);
});

test("a condition says more than the place in line, but not more than Now and Next", () => {
  const frightened = { actor: creature("x", { conditions: { active: [{ slug: "frightened", name: "Frightened 1", img: "f" }] } }) };
  const html = ribbonHtml(ribbonView(encounter(["A", "B", "C"], "A", { B: frightened, C: frightened }), { isGM: true }), tr);
  const rows = html.split("<li ").slice(1);
  assert.match(rows[1], /<small[^>]*>NextUp/);
  assert.match(rows[2], /<small[^>]*>Frightened 1/);
});

test("before the start: what everyone rolled, in order", () => {
  const combat = { ...encounter(["A", "B"], null, { B: { initiative: null } }), started: false, round: 0 };
  const html = ribbonHtml(ribbonView(combat, { isGM: true }), (key, data) => (data ? key + Object.values(data) : key));
  assert.match(html, /data-combatant="A"[\s\S]*Rolled30[\s\S]*data-combatant="B"[\s\S]*ToRoll/);
  assert.doesNotMatch(html, /NowTurn|docker-rb-wrap/);
});

test("the tracker lights the reaction of creatures this user runs", () => {
  const combat = encounter(["A", "B", "C"], "A", { B: { isOwner: false } });
  const reactionOf = (c) => ({ A: false, B: false, C: true })[c.id];
  const rows = ribbonHtml(ribbonView(combat, { isGM: false }, { reactionOf }), tr).split("<li ").slice(1);
  assert.match(rows[0], /docker-rb-re"[^>]*ReactionReady/);
  assert.doesNotMatch(rows[1], /docker-rb-re/);
  assert.match(rows[2], /docker-rb-re docker-spent"[^>]*ReactionUsed/);
  assert.doesNotMatch(ribbonHtml(ribbonView(combat, { isGM: false }, { reactionOf }), tr, { docked: "A" }).split("<li ")[1], /docker-rb-re/, "the dock shows it");
});

test("party frames: distance in a fight, the activity outside it, your own character left out", () => {
  globalThis.canvas = { scene: { grid: { units: "ft" } }, tokens: { controlled: [], placeables: [] } };
  const activity = { id: "s", name: "Search", system: { traits: { value: ["exploration"] } } };
  const ezren = creature("Ezren", { id: "e", isOwner: true, items: new Map([["s", activity]]), system: { attributes: { hp: { value: 5, max: 10 } }, exploration: ["s", "gone"] } });
  const kael = creature("Kael", { id: "k" });
  canvas.tokens.placeables = [{ actor: ezren, visible: true }, { actor: kael, visible: true }];
  const from = { distanceTo: () => 25 };
  const fight = partyView([kael, ezren], { skip: kael, from, fighting: true, user: { isGM: false } });
  assert.deepEqual(fight.map((m) => [m.name, m.note]), [["Ezren", "25 ft"]]);
  const calm = partyView([kael, ezren], { from, fighting: false, user: { isGM: false } });
  assert.deepEqual(calm.map((m) => [m.name, m.note]), [["Kael", ""], ["Ezren", "Search"]]);
  assert.match(partyHtml(fight, tr), /data-actor="e"[\s\S]*Ezren[\s\S]*25 ft[\s\S]*5[\s\S]*10/);
  ezren.conditions.active = [{ slug: "prone", name: "Prone", img: "p.webp" }, { slug: "frightened", name: "Frightened 2", img: "f.webp" }];
  assert.match(partyHtml(partyView([ezren], { from, fighting: true, user: { isGM: false } }), tr), /title="Prone"[\s\S]*title="Frightened 2"/);
});
