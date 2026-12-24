import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
globalThis.CONFIG = { ...globalThis.CONFIG, PF2E: { skills: { thievery: { label: "Thievery" }, religion: { label: "Religion" } }, saves: {}, proficiencyLevels: ["Untrained", "Trained", "Expert", "Master", "Legendary"] } };
globalThis.game = { ...globalThis.game, user: { isGM: true }, i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) } };
const { askCard, askRows, hazardDockHtml } = await import("../scripts/ui/hazard.js");
const { dockActor } = await import("../scripts/ui/dock.js");
const { candidates, countAnswer, showsHazard } = await import("../scripts/foundry/hazard.js");
const { hazarderPool, hazarderState, mayAttempt, mayRun, spendTo } = await import("../scripts/foundry/hazarder.js");
const { isTracking } = await import("../scripts/foundry/economy-store.js");

const t = (key) => localize(`PF2E_DOCKER.Dock.${key}`);
const check = (extra = {}) => ({ skill: "thievery", dc: 21, rank: 2, label: "Disable Pillar", traits: [], ...extra });
const hazard = (extra = {}) => ({
  name: "Pillar", img: "p.webp", level: 4, complex: true, hp: null, ac: 20, hardness: null, stealth: 21, saves: [], iwr: [], strikes: [], reactions: [], actions: [], passives: [],
  routine: "It spins.", notice: [check({ skill: "perception", dc: 21, rank: 1, label: "" })], disable: { text: "Jam it.", checks: [check()] }, hidden: true, onScene: true, disabled: false, endTurn: false, targets: 0, hazarder: null, pool: null, mayRun: false, ...extra,
});
const draw = (extra) => hazardDockHtml({ hazard: hazard(extra) }, { tab: null }, t);

test("a hazard alone: how it is noticed and disabled, each with Ask, and the GM's marks", () => {
  const html = draw();
  assert.match(html, /Thievery DC 21, expert/);
  assert.equal(html.match(/data-action="hazardAsk"/g).length, 2);
  assert.match(html, /data-action="hazardMark"/);
  assert.match(html, /Reveal token/);
  assert.doesNotMatch(html, /hazardTrigger|docker-hp-btn/, "no Hazarder, no hit points");
});

test("no space is left empty: without Strikes the middle takes the buttons, and the texts keep the whole width", () => {
  const parts = (extra) => draw(extra).split('<div class="docker-hazard-rows">');
  const armed = { status: "armed", started: false, disabled: false, options: [] };
  const [top, rows] = parts({ hazarder: armed });
  assert.match(top, /hazardTrigger[\s\S]*DC 21, trained/);
  assert.match(rows, /It spins[\s\S]*Thievery DC 21/);
  assert.doesNotMatch(rows, /hazardTrigger|DC 21, trained/);
  const [alone, below] = parts();
  assert.match(alone, /DC 21, trained[\s\S]*data-action="hazardMark"/, "without Hazarder the GM's own mark goes there");
  assert.doesNotMatch(below, /hazardMark/);
  const again = parts({ hazarder: { ...armed, started: true } })[0];
  assert.match(again, /docker-tool" data-action="hazardReset"[\s\S]*docker-tool" data-action="hazardPlan"/, "five buttons: icons");
  const [own, rest] = parts({ passives: [{ id: "x", name: "Spikes", img: "s.webp" }], hazarder: armed });
  assert.match(own, /Spikes/);
  assert.match(rest, /hazardTrigger[\s\S]*DC 21, trained[\s\S]*It spins[\s\S]*Thievery DC 21/);
});

test("a lone Stealth stands under the name; with other numbers it is one of them", () => {
  assert.doesNotMatch(draw({ ac: null }), /docker-defs/);
  assert.match(draw({ ac: null }), /<b>21<\/b><\/small>/);
  assert.equal(draw().match(/class="docker-def"/g).length, 2);
});

test("the end of the turn stays in reach wherever the routine is", () => {
  for (const extra of [{}, { complex: false, routine: "" }, { passives: [{ id: "x", name: "Spikes", img: "s.webp" }] }]) {
    assert.equal(draw({ endTurn: true, ...extra }).match(/data-action="endTurn"/g).length, 1);
  }
});

test("a disable text without a check shows the text and no Ask", () => {
  const html = draw({ notice: [], disable: { text: "Survival DC 20.", checks: [] } });
  assert.match(html, /Survival DC 20/);
  assert.doesNotMatch(html, /hazardAsk/);
});

test("with Hazarder: its options with their successes, its buttons and the actions left", () => {
  const options = [{ instanceKey: "c1:0", instanceLabel: "Head 1", disableId: "d1", skill: "religion", dc: 20, minRank: 2, have: 1, successesLeft: 2 }];
  const html = draw({ hazarder: { status: "active", started: true, disabled: false, options }, pool: { total: 3, spent: 1, left: 2, canSpend: true }, mayRun: true });
  assert.match(html, /Head 1/);
  assert.match(html, /1 of 3 successes/);
  assert.equal(html.match(/docker-act/g).length - html.match(/docker-actions/g).length, 3);
  assert.match(html, /2 actions left this turn/);
  assert.match(html, /data-action="hazardCount"/);
  assert.match(html, /data-action="hazardReset"/);
  assert.doesNotMatch(html, /hazardMark|hazardTrigger|Disable Pillar/, "Hazarder keeps the count, and it is running already");
});

test("another GM runs Hazarder: its buttons are off", () => {
  const html = draw({ hazarder: { status: "armed", started: false, disabled: false, options: [] }, mayRun: false });
  assert.match(html, /data-action="hazardTrigger" disabled/);
  assert.match(html, /Disable Pillar/, "no options of Hazarder's: the text's own");
});

const all = (have, need) => ({ text: "Jam it.", checks: [check({ count: "all" }), check({ skill: "religion", count: "all" })], counts: [{ key: "all", have, need }] });

test("without Hazarder the GM counts: one row of dots for all checks, and Mark disabled lights up when they are full", () => {
  const html = draw({ disable: all(1, 3) });
  assert.equal(html.match(/data-action="hazardDot"/g).length, 3);
  assert.equal(html.match(/class="docker-on" data-action="hazardDot"/g).length, 1);
  assert.match(html, /data-action="hazardNeed"[^>]*>1\/3</);
  assert.doesNotMatch(html, /docker-hazard-ready/);
  assert.match(draw({ disable: all(3, 3) }), /docker-hazard-ready" data-action="hazardMark"/);
  assert.doesNotMatch(draw({ disable: all(3, 3), disabled: true }), /hazardDot/);
});

test("checks with numbers of their own have their own dots; those that share one have it once", () => {
  const checks = [check({ count: "a" }), check({ skill: "religion", count: "a" }), check({ dc: 19, count: "b" })];
  const html = draw({ disable: { text: "", checks, counts: [{ key: "a", have: 0, need: 2 }, { key: "b", have: 0, need: 1 }] } });
  assert.equal(html.match(/data-action="hazardNeed"/g).length, 2);
  assert.match(html, /Religion DC 21, expert<\/b><span class="docker-hazard-pips/);
  assert.doesNotMatch(html, /docker-hazard-total/);
});

test("names and labels are text, not markup", () => {
  assert.doesNotMatch(draw({ name: "<img onerror=x>", disable: { text: "", checks: [check({ label: "<img onerror=x>" })] } }), /<img onerror/);
});

const asked = (extra = {}) => ({ id: "a", what: "disable", skill: "thievery", dc: 21, name: "Pillar", message: { id: "m" }, answer: null, ...extra });
const player = { gm: false, name: "Merisiel", mod: "+14", known: true };
const gm = { gm: true, name: "Merisiel", hazard: "Secret Pit", waiting: true };

test("the player's card never says the DC, nor the name of what they haven't found", () => {
  const disable = askCard(asked(), player);
  assert.match(disable, /Roll Thievery/);
  assert.doesNotMatch(disable, /21/);
  const notice = askCard(asked({ what: "notice", skill: "perception", name: null }), { ...player, hazard: "Secret Pit" });
  assert.doesNotMatch(notice, /Secret Pit|21/);
});

test("a secret Seek: the player learns only that it was rolled", () => {
  const html = askCard(asked({ what: "notice", skill: "perception", answer: { total: 33, outcome: "success" } }), { ...player, secret: true, known: true });
  assert.match(html, /Only the GM sees/);
  assert.doesNotMatch(html, /33|success/);
});

test("the GM's card: who it waits for, then the result and what to do with it", () => {
  assert.match(askCard(asked(), gm), /Waiting for Merisiel/);
  assert.match(askCard(asked(), gm), /DC 21/);
  const done = askCard(asked({ answer: { total: 25, outcome: "success" } }), { ...gm, next: "disable" });
  assert.match(done, /25 success/);
  assert.match(done, /data-in="mark"/);
  assert.doesNotMatch(done, /rollFor/);
  const count = { have: 0, need: 3 };
  assert.match(askCard(asked({ answer: { total: 25, outcome: "success" } }), { ...gm, next: "count", count }), /data-in="count"[\s\S]*Count success/);
  assert.match(askCard(asked({ answer: { total: 35, outcome: "criticalSuccess" } }), { ...gm, next: "count", count }), /Count 2 successes/);
});

test("an answer is counted once, on the token, and never past what it takes", async () => {
  const kept = {};
  const token = { actor: { system: { details: { disable: "@Check[thievery|dc:21]; three successes are required" } } }, getFlag: () => ({ all: { have: 2 } }), setFlag: async (_scope, key, value) => { kept[key] = value; } };
  const marks = [];
  const answered = { token, count: "all", answer: { outcome: "criticalSuccess" }, message: { setFlag: async (...args) => marks.push(args[2]) } };
  await countAnswer(answered);
  assert.deepEqual(kept, { hazardCounts: { all: { have: 3 } } });
  assert.deepEqual(marks, [{ counted: true }]);
  await countAnswer({ ...answered, counted: true });
  assert.equal(marks.length, 1);
});

test("the dock takes a selected hazard, for the GM only, and after any creature", () => {
  const trap = { actor: { type: "hazard", isOwner: true } };
  const orc = { actor: { type: "npc", isOwner: true } };
  globalThis.canvas = { tokens: { controlled: [trap] } };
  assert.equal(dockActor(), trap.actor);
  canvas.tokens.controlled = [trap, orc];
  assert.equal(dockActor(), orc.actor);
  assert.equal(showsHazard(trap.actor, { isGM: false }), false);
  delete globalThis.canvas;
  assert.equal(isTracking(trap.actor), false, "its actions aren't three");
});

test("who can be asked: able first, then the best modifier", () => {
  const hero = (name, rank, mod) => ({ name, getStatistic: () => ({ rank, mod }) });
  const list = candidates([hero("Low", 1, 20), hero("Able", 2, 9), { name: "Cat", getStatistic: () => null }, hero("Best", 3, 15)], check());
  assert.deepEqual(list.map(({ actor }) => actor.name), ["Best", "Able", "Low"]);
  assert.equal(list[2].able, false);
});

test("the Ask menu: who qualifies first, the others once under what they lack", () => {
  const hero = (name, rank, able, extra) => ({ actor: { name, uuid: name, img: "a.webp" }, mod: 9, rank, able, blocked: false, ...extra });
  const html = askRows([hero("Able", 3, true), hero("Low", 1, false), hero("Off", 0, false, { blocked: true })], 3);
  assert.equal(html.match(/Needs master/g).length, 1);
  assert.ok(html.indexOf("Able") < html.indexOf("Needs master") && html.indexOf("Needs master") < html.indexOf("Low"));
  assert.match(html, /data-value="Off" disabled/);
  assert.match(html, /docker-prof-M">Master/);
  assert.doesNotMatch(askRows([hero("Able", 3, true)], 0), /Needs/);
});

test("Hazarder: absent, an older version, and one that throws", async () => {
  const token = { actor: {} };
  const install = (api) => { game.modules = new Map(api ? [["pf2e-hazarder", { active: true, api }]] : []); };
  install(null);
  assert.equal(hazarderState(token), null);
  assert.equal(mayRun(), false);
  install({ runner: { isWriter: () => true }, hazard: () => ({ status: "active", options: [] }) });
  assert.equal(hazarderState(token).started, true);
  assert.equal(hazarderPool(token), null, "no count in that version");
  assert.equal(mayAttempt({}, {}), true);
  const spent = [];
  install({ runner: {}, hazard: () => null, peek: () => { throw new Error("no"); }, pool: () => ({ total: 3, spent: 2, left: 1, canSpend: true }), spend: (_token, n) => spent.push(n) });
  const { warn } = console;
  console.warn = () => {};
  assert.equal(hazarderState(token), null);
  assert.equal(mayRun(), false);
  console.warn = warn;
  await spendTo(token, 2);
  await spendTo(token, 0);
  assert.deepEqual(spent, [1, -2], "the third is spent; from the first on, given back");
  delete game.modules;
});
