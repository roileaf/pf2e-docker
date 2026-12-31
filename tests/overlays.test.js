import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
// The overlays extend Foundry's ApplicationV2; a bare stand-in is enough to test their pure view functions.
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { buildCommands, searchCommands } = await import("../scripts/ui/search.js");
const { countBeyond, ribbonHtml, ribbonView } = await import("../scripts/ui/ribbon.js");
const { partyHtml, partyView } = await import("../scripts/ui/party.js");
const { diceHtml, poolFormula } = await import("../scripts/ui/clock.js");
const { healthState } = await import("../scripts/domain/health.js");
const { ringOf } = await import("../scripts/foundry/creature.js");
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
  assert.equal(searchCommands(commands, "long dam")[0].label, "Longsword");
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
  assert.match(html, new RegExp(`docker-rb-round"><b>Round ${view.round}</b>`), "the round in full, not R4");
  assert.match(html, /docker-rb-current[^"]*" data-combatant="a" data-combatant-id="a" aria-label="Kael/);
  assert.match(html, /data-combatant="b" data-combatant-id="b" aria-label="Unknown/);
  assert.match(html, /Band\.bloodied/);
  assert.doesNotMatch(html, /previousTurn|endCombat/);
  assert.match(ribbonHtml(ribbonView(combat, { isGM: true }), tr), /data-action="nextTurn"/);
});

test("party frames show numbers only when revealed", () => {
  const html = partyHtml([
    { id: "1", name: "Ed", img: "e.webp", onScene: true, active: true, conditions: [], health: { value: 40, max: 58, temp: 0, ratio: 0.69, tone: "good", reveal: true } },
    { id: "2", name: "Silva", img: "s.webp", onScene: false, active: false, conditions: [], health: { value: 10, max: 48, temp: 0, ratio: 0.2, tone: "bad", state: healthState({ value: 10, max: 48 }), reveal: false } },
  ], tr);
  assert.match(html, /docker-pm-active[^>]*data-actor="1"[\s\S]*40\/58/);
  assert.doesNotMatch(html, /10\/48/);
  assert.match(html, /docker-pm-away/);
});

test("dice pool formula and tray", () => {
  assert.equal(poolFormula(["d6", "d8", "d6"]), "2d6 + 1d8");
  assert.match(diceHtml({ pool: ["d6", "d6"] }, tr), /2d6[\s\S]*rollPool/);
  assert.match(diceHtml({ last: { formula: "1d20", total: 17 } }, tr), /1d20 = <b>17<\/b>/);
});

test("the roll needed is coloured by its odds, on the bar and on spells", () => {
  const slots = [{ action: "strikeAny", dataset: { index: 0 }, label: "Sword", glyph: "1" }];
  const strike = { index: 0, label: "Sword", ready: true, variants: [{ index: 0, label: "+10" }] };
  const bar = (ac) => slotsHtml({ hotbar: slots, moment: "turn", strikes: [strike], target: { ac } }, tr);
  assert.match(bar(18), /docker-need" data-need="8" data-odds="good">8\+</);
  assert.match(bar(24), /data-odds="fair">14\+</);
  assert.match(bar(30), /data-odds="poor">20\+</);
  const spell = { id: "i", name: "Ignition", attack: true, mod: 10, rank: 1, slot: 0, glyph: "2", cost: true };
  const spells = [{ id: "e", name: "Arcane", groups: [{ id: "cantrips", label: "Cantrips", spells: [spell] }] }];
  const tab = dockHtml({ name: "A", hp: {}, saves: [], conditions: [], strikes: [], actions: [], skills: [], inventory: [], spells, target: { ac: 30 } }, { tab: "spells" }, tr);
  assert.match(tab, /data-odds="poor">20\+</);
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
    { name: "Ed", mod: 5, total: 25, die: 20, degree: 3 },
    { name: "Silva", mod: 8, total: 9, die: 1, degree: 0 },
    { name: "Rootfall", mod: -1, total: 12, die: 13, degree: 1 },
    { name: "Bob", mod: null, total: null, die: null, degree: null },
  ], 20, tr);
  assert.match(html, /DC 20/);
  assert.match(html, /docker-criticalSuccess"><td class="docker-check-name">Ed<\/td><td class="docker-check-mod"><span>\+5<\/span><\/td><td class="docker-check-die docker-nat20"><span><i class="fa-solid fa-dice-d20"><\/i>20<\/span><\/td><td class="docker-check-total"><b class="docker-nat20" data-tooltip="Degree\.criticalSuccess"[^>]*>25<\/b>/);
  assert.match(html, /<b class="docker-nat1" data-tooltip="Degree\.criticalFailure"[^>]*>9<\/b>/);
  assert.match(html, /<td class="docker-check-name">Rootfall<\/td><td class="docker-check-mod"><span>−1<\/span><\/td>/);
  assert.match(html, /<td class="docker-check-name">Bob<\/td><td class="docker-check-mod"><\/td><td class="docker-check-die "><\/td><td class="docker-check-total"><b class="">—/);
  assert.doesNotMatch(partyCheckHtml("x", [{ name: "Ed", total: 12, die: 7, degree: null }], null, tr), /Degree|DC/);
});

test("party frames: the GM's stats on hover and the check strip only when asked for", () => {
  const member = { id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: { ac: 21, perception: 14, stealth: 13, will: 13 } };
  const gm = partyHtml([member], tr, { checks: true, labels: { perception: "Perc", stealth: "Stealth" } });
  assert.match(gm, /class="docker-pc"[\s\S]*data-check="perception"[^>]*>Perc[\s\S]*data-check="stealth"[^>]*>Stealth[\s\S]*data-check-menu[\s\S]*docker-pc-dc/);
  assert.match(gm, /data-tooltip="[^"]*AC 21 · Perc \+14/);
  const player = partyHtml([{ ...member, stats: null }], tr);
  assert.doesNotMatch(player, /docker-pc|AC 21|Perc/);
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
const rowsOf = (html) => html.split("<li ").slice(1);
function encounter(names, current, extra = {}) {
  const turns = names.map((name, i) => ({ id: name, name, isOwner: true, initiative: 30 - i, actor: creature(name), ...extra[name] }));
  return { started: true, round: 2, turns, combatant: turns.find((c) => c.id === current) };
}

test("the tracker starts with who acts now and marks where the next round begins", () => {
  const view = ribbonView(encounter(["A", "B", "C", "D"], "C"), { isGM: true });
  assert.deepEqual(view.entries.map((e) => [e.id, e.current, e.newRound]), [["C", true, false], ["D", false, false], ["A", false, true], ["B", false, false]]);
  const html = ribbonHtml(view, (key, data) => (data ? key + Object.values(data) : key));
  assert.match(html, /docker-rb-current[^>]*data-combatant="C"[\s\S]*data-combatant="D"[\s\S]*RoundStart3[\s\S]*data-combatant="A"/);
  assert.equal((html.match(/docker-rb-wrap/g) ?? []).length, 1);
  assert.equal(ribbonView(encounter(["A", "B"], "A"), { isGM: true }).entries.some((e) => e.newRound), false, "the round ends with the last one shown");
  const first = ribbonHtml(ribbonView(encounter(["A", "B"], "A"), { isGM: true }), (key, data) => (data ? key + Object.values(data) : key));
  assert.match(first, /data-combatant="B"[\s\S]*RoundStart3<\/li><\/ol>/, "then the line comes last, so the tracker keeps its width");
  assert.equal((first.match(/docker-rb-wrap/g) ?? []).length, 1);
});

test("a hidden creature's turn: players see who comes next, nobody as acting", () => {
  const combat = encounter(["A", "B", "C"], "B", { B: { hidden: true } });
  assert.deepEqual(ribbonView(combat, { isGM: false }).entries.map((e) => [e.id, e.current]), [["C", false], ["A", false]]);
});

test("the GM sees which names the players don't", () => {
  const combat = encounter(["A", "B"], "A", { B: { playersCanSeeName: false } });
  const rows = (user, options) => rowsOf(ribbonHtml(ribbonView(combat, user, options), tr));
  const [shown, hidden] = rows({ isGM: true });
  assert.doesNotMatch(shown, /signature-slash|NameHidden/);
  assert.match(hidden, /aria-label="[^"]*NameHidden[\s\S]*<i class="docker-rb-veil fa-solid fa-signature-slash"><\/i>[\s\S]*docker-rb-name/);
  assert.doesNotMatch(rows({ isGM: true }, { tokenNames: false })[1], /signature-slash/, "every name is shown when tokens don't decide");
  assert.doesNotMatch(rows({ isGM: false })[1], /signature-slash/, "players see only that it is unknown");
});

test("the defeated say so instead of their health", () => {
  const combat = encounter(["A", "B", "C"], "A", { B: { isDefeated: true } });
  const view = ribbonView(combat, { isGM: true });
  assert.match(rowsOf(ribbonHtml(view, tr))[1], /docker-rb-note">Down</);
});

test("everyone's health is written out: numbers for those who may read them, a word for the rest", () => {
  const ally = { isOwner: false, actor: creature("B", { testUserPermission: (_user, level) => level === "OBSERVER", system: { attributes: { hp: { value: 12, max: 48, temp: 3 } } } }) };
  const foe = { isOwner: false, actor: creature("C", { hasPlayerOwner: false, system: { attributes: { hp: { value: 30, max: 100 } } } }) };
  const rows = rowsOf(ribbonHtml(ribbonView(encounter(["A", "B", "C", "D"], "A", { B: ally, C: foe, D: { actor: null } }), { isGM: false }), tr));
  assert.match(rows[0], /docker-rb-note[^>]*>5\/10</);
  assert.match(rows[1], /docker-rb-note docker-tone-text-bad">12\/48 <span class="docker-temp">\+3</, "an ally's numbers, as in the party frames");
  assert.match(rows[2], /docker-rb-note docker-tone-text-bad">Band\.bloodied</);
  assert.doesNotMatch(rows[2], /30/);
  assert.match(rows[3], /docker-rb-note"></, "nothing to say about a creature without HP");
});

test("conditions stand beside the portrait, the worst first, also on the creature acting", () => {
  const ail = (...slugs) => ({ actor: creature("x", { conditions: { active: slugs.map((slug) => ({ slug, name: slug, img: `${slug}.webp` })) } }) });
  const rows = rowsOf(ribbonHtml(ribbonView(encounter(["A", "B"], "A", { A: ail("prone", "frightened", "dying"), B: ail("prone", "fatigued", "stunned", "sickened") }), { isGM: true }), tr));
  const icons = (row) => [...row.split("docker-rb-conds")[1].split("</span>")[0].matchAll(/src="(\w+)\.webp"/g)].map((m) => m[1]);
  assert.deepEqual(icons(rows[0]), ["dying", "frightened", "prone"]);
  assert.deepEqual(icons(rows[1]), ["stunned", "sickened"]);
  assert.match(rows[1], /<b>\+2<\/b>/);
  assert.match(rows[1], /aria-label="[^"]*stunned, sickened, prone, fatigued/, "all of them on hover");
});

test("the tracker marks the creatures you target", () => {
  const rows = rowsOf(ribbonHtml(ribbonView(encounter(["A", "B"], "A", { B: { token: { object: { isTargeted: true } } } }), { isGM: true }), tr));
  assert.doesNotMatch(rows[0], /docker-rb-aim/);
  assert.match(rows[1], /docker-rb-aim/);
});

test("where a click opens the creature card, the pictures carry no conditions or target mark; hovering still says them", () => {
  const combat = encounter(["A"], "A", { A: { token: { object: { isTargeted: true } }, actor: creature("x", { conditions: { active: [{ slug: "prone", name: "Prone", img: "prone.webp" }] } }) } });
  const html = ribbonHtml(ribbonView(combat, { isGM: true }), tr, { bare: true });
  assert.match(html, /docker-rb-bare/);
  assert.doesNotMatch(html, /docker-rb-conds|docker-rb-aim|prone\.webp/);
  assert.match(html, /aria-label="[^"]*Prone[^"]*Targeted/);
});

test("one tooltip at a time: the tracker's rows have the hover card instead of Foundry's, and the pictures on them none of their own", () => {
  const combat = encounter(["A", "B"], "A", { B: { name: "Rock <b>&</b> Roll", initiative: null } });
  for (const row of rowsOf(ribbonHtml(ribbonView(combat, { isGM: true }, { reactionOf: () => true }), tr))) assert.doesNotMatch(row.split("</li>")[0].replace(/<button[^>]*>/g, ""), / title="|data-tooltip/);
  assert.match(ribbonHtml(ribbonView(combat, { isGM: true }), tr), /aria-label="Rock &lt;b&gt;/, "a name's own signs stay text");
  const member = { id: "a", name: "Kael", img: "k.webp", onScene: true, conditions: [{ label: "Prone", img: "p.webp" }], health: null, stats: null };
  assert.doesNotMatch(partyHtml([member], tr), / title="/);
});

test("a long list counts who is out of sight", () => {
  const rects = Array.from({ length: 6 }, (_, i) => ({ left: i * 50, right: i * 50 + 50 }));
  assert.equal(countBeyond(rects, 300), 0);
  assert.equal(countBeyond(rects, 290), 0, "a sliver cut off still counts as seen");
  assert.equal(countBeyond(rects, 210), 2);
  assert.match(ribbonHtml(ribbonView(encounter(["A"], "A"), { isGM: true }), tr), /data-action="ribbonRest" hidden/);
});

test("before the start: what everyone rolled, in order", () => {
  const combat = { ...encounter(["A", "B"], null, { B: { initiative: null } }), started: false, round: 0 };
  const html = ribbonHtml(ribbonView(combat, { isGM: true }), (key, data) => (data ? key + Object.values(data) : key));
  assert.match(html, /data-combatant="A"[\s\S]*docker-rb-note">30<[\s\S]*data-combatant="B"[\s\S]*ToRoll/);
  assert.doesNotMatch(html, /5\/10<|docker-rb-wrap/);
});

test("the tracker always shows the reaction of creatures this user runs, ready or spent", () => {
  const combat = encounter(["A", "B", "C"], "A", { B: { isOwner: false } });
  const reactionOf = (c) => ({ A: false, B: false, C: true })[c.id];
  const rows = ribbonHtml(ribbonView(combat, { isGM: false }, { reactionOf }), tr).split("<li ").slice(1);
  assert.match(rows[0], /docker-rb-re docker-ready"[^>]*ReactionReady/);
  assert.doesNotMatch(rows[1], /docker-rb-re/, "not this player's to know");
  assert.match(rows[2], /docker-rb-re docker-spent"[^>]*ReactionUsed/);
  assert.match(ribbonHtml(ribbonView(combat, { isGM: false }, { reactionOf }), tr, { docked: "C" }).split("<li ")[3], /docker-rb-re docker-spent"/, "also while the dock shows it");
});

test("other modules' reaction badges aren't hidden until hover either", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  const rules = css.split("}").filter((rule) => /combater-tracker-reaction|pf2e-guarder-reactions/.test(rule.split("{")[0]));
  assert.ok(rules.length);
  for (const rule of rules) assert.doesNotMatch(rule.split("{")[1], /opacity: 0\b(?!\.)/);
  assert.doesNotMatch(css, /docker-rb-docked \.pf2e-combater-tracker-actions \{ display: none/);
});

test("creatures of the same name are numbered, whoever acts first", () => {
  const same = (id) => ({ id, name: "Celdar" });
  const numbers = (combat, user = { isGM: true }) => Object.fromEntries(ribbonView(combat, user).entries.map((e) => [e.id, e.number]));
  const combat = encounter(["A", "B", "C"], "C", { A: { name: "Celdar" }, C: { name: "Celdar" } });
  assert.deepEqual(numbers(combat), { C: 2, A: 1, B: null });
  combat.combatants = [combat.turns[2], combat.turns[0], combat.turns[1]];
  assert.deepEqual(numbers(combat), { C: 1, A: 2, B: null }, "in the order they joined, which initiative doesn't change");
  const rows = rowsOf(ribbonHtml(ribbonView(combat, { isGM: true }), tr));
  assert.match(rows[0], /aria-label="Celdar 1 ·[\s\S]*docker-rb-name"><span>Celdar<\/span> <em>1<\/em></);
  assert.doesNotMatch(rows.at(-1), /<em>/);
  // A number must not give away a hidden creature or a name.
  const ambush = encounter(["A", "B", "C"], "A", { A: { name: "Goblin", isOwner: false }, B: { ...same("B"), name: "Goblin", hidden: true, isOwner: false }, C: { name: "Goblin", isOwner: false, playersCanSeeName: false } });
  assert.deepEqual(numbers(ambush, { isGM: false }), { A: null, C: null });
});

test("a player tells two creatures they can't name apart, without learning the names are the same", () => {
  const unnamed = (name) => ({ name, isOwner: false, playersCanSeeName: false });
  const combat = encounter(["A", "B", "C", "D"], "A", { B: unnamed("Ogre"), C: unnamed("Redcap"), D: { ...unnamed("Ogre"), hidden: true } });
  const numbers = (c) => ribbonView(c, { isGM: false }).entries.map((e) => [e.id, e.name, e.number]);
  assert.deepEqual(numbers(combat), [["A", "A", null], ["B", null, 1], ["C", null, 2]]);
  assert.deepEqual(numbers(encounter(["A", "B"], "A", { B: unnamed("Ogre") })), [["A", "A", null], ["B", null, null]], "a single one needs no number");
  assert.match(ribbonHtml(ribbonView(combat, { isGM: false }), tr), /aria-label="Unknown 1 ·/);
});

test("a player's tracker marks their own creature and only says who is hurt", () => {
  const ally = (value) => ({ isOwner: false, actor: creature("x", { system: { attributes: { hp: { value, max: 10 } } } }) });
  const combat = encounter(["A", "B", "C"], "B", { B: ally(10), C: ally(6) });
  const rows = Object.fromEntries(rowsOf(ribbonHtml(ribbonView(combat, { isGM: false }), tr)).filter((row) => row.includes("data-combatant=")).map((row) => [row.match(/data-combatant="(\w)"/)[1], row]));
  assert.match(rows.A, /docker-rb-own/);
  assert.doesNotMatch(rows.C, /docker-rb-own/);
  assert.doesNotMatch(ribbonHtml(ribbonView(combat, { isGM: true }), tr), /docker-rb-own/, "the GM runs them all");
  assert.match(rows.B, /aria-label="B · Band\.unharmed[\s\S]*docker-rb-note"><\/small>/, "its full green ring says it");
  assert.match(rows.C, />Band\.hurt<\/small>/);
});

test("ring and words agree on how bad it is", () => {
  const tone = (value) => ringOf({ reveal: false, state: healthState({ value, max: 100 }) }).tone;
  assert.deepEqual([100, 80, 60, 40, 10].map(tone), ["good", "good", "warn", "bad", "bad"]);
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-tone-text-good \{ color: var\(--docker-good\)/);
});

test("a party frame's tooltip says in words what the ring shows", () => {
  const ezren = creature("Ezren", { id: "e", isOwner: false });
  globalThis.canvas = { scene: { grid: { units: "ft" } }, tokens: { controlled: [], placeables: [{ actor: ezren, visible: true }] } };
  assert.match(partyHtml(partyView([ezren], { user: { isGM: false } }), tr), /data-tooltip="Ezren · Band\.hurt&lt;br&gt;/);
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
  assert.match(partyHtml(partyView([ezren], { from, fighting: true, user: { isGM: false } }), tr), /data-tooltip="Frightened 2"[\s\S]*data-tooltip="Prone"/);
});

const bareDock = (extra) => dockHtml({ name: "Kael", img: "", hp: { value: 0, max: 10 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], inventory: [], exploration: [], skills: [], hotbar: [null], economy: { budget: 3, spent: 0, attacks: 0 }, planTools: { autoFill: true }, ...extra }, {}, tr);

test("dying: no actions to count or plan, and the bar is greyed", () => {
  const dying = bareDock({ moment: "dying" });
  assert.match(dying, /docker-slots [^"]*docker-waiting/);
  assert.doesNotMatch(dying, /docker-act |docker-map|data-action="autoFill"|data-action="reaction"/);
  assert.match(dying, /data-action="recovery"/);
  const turn = bareDock({ moment: "turn" });
  assert.match(turn, /docker-act [\s\S]*docker-map[\s\S]*data-action="autoFill"/);
  assert.doesNotMatch(turn, /docker-waiting/);
});

test("rolling initiative: a long skill name never hides its bonus", () => {
  const html = bareDock({ moment: "init", initiative: [{ value: "intimidation", name: "Intimidation", mod: 12, label: "Intimidation +12" }] });
  assert.match(html, /docker-hb-name">Intimidation<\/span><b>\+12<\/b>/);
});

test("the party frames say what a click does", () => {
  const tips = (html) => [...html.matchAll(/data-tooltip="([^"]*)"/g)].map((m) => m[1].split("&lt;br&gt;").at(-1)).filter((tip) => tip.includes("Hint."));
  const member = { id: "a", name: "Kael", img: "k.webp", onScene: true, conditions: [], health: null, stats: null };
  assert.match(tips(partyHtml([{ ...member, own: true, owner: true }], tr))[0], /Hint\.Select · Hint\.Target · Hint\.Sheet/);
  assert.match(tips(partyHtml([member], tr))[0], /Hint\.Show · Hint\.Target(?! · )/);
});

test("a row says who it is to a screen reader, without the instructions", () => {
  assert.match(ribbonHtml(ribbonView(encounter(["A"], "A"), { isGM: true }), tr), /data-combatant-id="A"[^>]*aria-label="A · 5\/10 · InitiativeOf"/);
});

test("a party member out of sight isn't called away, unless the GM hid the token", () => {
  const ezren = creature("Ezren", { id: "e" });
  const label = (placeables, isGM = false) => {
    globalThis.canvas = { scene: {}, tokens: { controlled: [], placeables } };
    return /\((\w+)\)/.exec(partyHtml(partyView([ezren], { user: { isGM } }), tr))?.[1] ?? "";
  };
  assert.equal(label([{ actor: ezren, visible: true, document: {} }]), "");
  assert.equal(label([{ actor: ezren, visible: false, document: {} }]), "OutOfSight");
  assert.equal(label([]), "NotOnScene");
  assert.equal(label([{ actor: ezren, visible: false, document: { hidden: true } }]), "NotOnScene", "that it is here is the GM's secret");
});

test("hiding a creature from the card says what it hides", () => {
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  const words = Object.values(lang).find((part) => part?.Reveal && part?.Undefeated);
  assert.match(words.Hide, /tracker/i);
  assert.match(words.Reveal, /tracker/i);
});

test("a second press while the search box is opening doesn't open another", async () => {
  const { once } = await import("../scripts/ui/search.js");
  let runs = 0;
  let done;
  const open = once(() => { runs++; return new Promise((resolve) => { done = resolve; }); });
  const first = open();
  open();
  assert.equal(runs, 1);
  done();
  await first;
  open();
  assert.equal(runs, 2, "later it opens again");
  done();
  await assert.rejects(once(async () => { throw new Error("x"); })());
});

test("the tracker measures whether it overflows only when its width or its creatures change", async () => {
  const { cardsFit, overflowFor } = await import("../scripts/ui/ribbon.js");
  const card = (offsetLeft) => ({ offsetLeft, offsetWidth: 60 });
  const list = (clientWidth) => ({ clientWidth, scrollWidth: 900, firstElementChild: card(20), lastElementChild: card(360) });
  assert.deepEqual([cardsFit(list(400)), cardsFit(list(300)), cardsFit({})], [true, false, true], "cards still sliding don't count");
  let measured = 0;
  const measure = () => { measured++; return true; };
  const memo = {};
  assert.equal(overflowFor(memo, { width: 600, count: 8 }, measure), true);
  assert.equal(overflowFor(memo, { width: 600, count: 8 }, measure), true);
  assert.equal(measured, 1, "a redraw of the same list doesn't measure again");
  overflowFor(memo, { width: 640, count: 8 }, measure);
  overflowFor(memo, { width: 640, count: 9 }, measure);
  assert.equal(measured, 3);
});
