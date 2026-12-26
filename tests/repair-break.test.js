// Repair, Refocus and the 10-minute break: the rules behind them and what the cards and buttons say.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
const settings = { incomingEnabled: true, incomingShow: true, break: {} };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
globalThis.game = { ...globalThis.game, system: { id: "pf2e" }, combat: null, user: { id: "me", isGM: false }, settings: { get: (_id, key) => settings[key] }, i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) } };
const { isRepairable, repairAmount, repairOdds, repairedTo } = await import("../scripts/domain/repair.js");
const { breakNow, choiceOf, noteChoice } = await import("../scripts/foundry/break.js");
const { mysteriesOf, openIdentify } = await import("../scripts/foundry/identify.js");
const { damagedItems, itemHp } = await import("../scripts/foundry/repair.js");
const { shieldPanel } = await import("../scripts/ui/dock-view.js");
const { repairCard, refocusCard } = await import("../scripts/ui/repair.js");
const { breakCard, breakGmCard, breakOverCard, identifyCard } = await import("../scripts/ui/break.js");
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const card = { id: "c1", actor: "Actor.a" };

test("Repair restores what PF2e's own does, by rank", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((rank) => repairAmount("success", rank)), [5, 10, 15, 20, 25]);
  assert.deepEqual([0, 1, 2, 3, 4].map((rank) => repairAmount("criticalSuccess", rank)), [10, 20, 30, 40, 50]);
  assert.equal(repairAmount("failure", 4), 0);
  assert.deepEqual(repairOdds({ mod: 7, dc: 14, rank: 1 }).map(({ low, high, harm, heal }) => [low, high, harm, heal]), [[1, 1, true, 0], [2, 6, false, 0], [7, 16, false, 10], [17, 20, false, 20]]);
});

test("an item's Hit Points stay within bounds, and Hardness takes its share of the damage", () => {
  assert.equal(repairedTo({ from: 6, max: 20, heal: 20 }), 20);
  assert.equal(repairedTo({ from: 6, max: 20, harm: 8, hardness: 5 }), 3);
  assert.equal(repairedTo({ from: 6, max: 20, harm: 4, hardness: 5 }), 6);
  assert.equal(repairedTo({ from: 2, max: 20, harm: 12, hardness: 5 }), 0);
  assert.deepEqual([{ value: 0, max: 20 }, { value: 20, max: 20 }, { value: 0, max: 0 }, null, { value: 6, max: 20 }].map(isRepairable), [false, false, false, false, true]);
});

test("damaged items: the broken first, not the destroyed or the whole", () => {
  const item = (name, value, isBroken = false) => ({ name, isBroken, isDestroyed: value === 0, system: { hp: { value, max: 20, brokenThreshold: 10 } } });
  const list = [item("Armor", 15), item("Shield", 6, true), item("Sword", 20), item("Bow", 0), { name: "Rope", system: {} }];
  assert.deepEqual(damagedItems({ inventory: { contents: list } }).map(({ name }) => name), ["Shield", "Armor"]);
  assert.equal(itemHp(list[4]), null);
});

test("the dock: Repair in place of Raise on a broken shield, a hammer beside it on a damaged one, only with the time", () => {
  const t = (key) => localize(`PF2E_DOCKER.Dock.${key}`);
  const sh = { id: "s", name: "Shield", hardness: 5, hp: 6, max: 20, bt: 10, broken: true };
  assert.match(shieldPanel(sh, t, true), /data-action="repair"/);
  assert.doesNotMatch(shieldPanel(sh, t, true), /data-action="shieldRaise"/);
  const damaged = shieldPanel({ ...sh, hp: 15, broken: false }, t, true);
  assert.match(damaged, /data-action="repair"[\s\S]*data-action="shieldRaise"/);
  for (const html of [shieldPanel(sh, t), shieldPanel({ ...sh, hp: 20, broken: false }, t, true), shieldPanel({ ...sh, hp: 0, destroyed: true }, t, true)]) assert.doesNotMatch(html, /data-action="repair"/);
});

test("the Repair card, before and after the roll", () => {
  const view = { name: "Steel Shield", img: "", hp: { value: 6, max: 20, bt: 10, broken: true }, check: { mod: 7, rank: 1, dc: 14, kit: true }, reroll: true, again: true };
  assert.match(words(repairCard(card, { step: "roll" }, view)), /Repair Steel Shield 10 minutes · DC 14 Broken 6\/20 HP Broken at 10 or less 1 2d6 damage 2–6 Nothing 7–16 \+10 HP 17–20 \+20 HP Crafting \+7$/);
  assert.match(words(repairCard(card, { step: "roll" }, { ...view, check: { ...view.check, kit: false, quick: true } })), /1 minute.*No repair toolkit carried/);
  const done = (record) => words(repairCard(card, { step: "done", from: 6, harm: 0, hardness: 5, ...record }, view));
  assert.match(done({ outcome: "success", total: 19, to: 16 }), /Steel Shield repaired .* Fixed 19 success 16\/20 HP \+10 Undo/);
  assert.match(done({ outcome: "success", total: 19, from: 1, to: 6 }), /Broken 19 success/);
  assert.match(done({ outcome: "failure", total: 12, to: 6 }), /still broken .* 12 failure Nothing happens\. Try again: 10 minutes Reroll/);
  assert.match(done({ outcome: "criticalFailure", total: 8, harm: 8, to: 3 }), /is damaged .* 8 critical failure 3\/20 HP 8 − 5 = 3 Reroll Undo/);
  assert.match(done({ outcome: "criticalFailure", total: 8, harm: 4, to: 6 }), /withstood it .* 4 − 5 = 0 Reroll$/);
  assert.match(done({ outcome: "criticalFailure", total: 8, harm: 12, from: 2, to: 0 }), /is destroyed .* Destroyed/);
});

test("the Refocus card offers another only while points are missing", () => {
  const view = { name: "Seoni", img: "", focus: { value: 2, max: 3 }, again: true };
  assert.match(words(refocusCard(card, view)), /Seoni refocused .* 2\/3 Focus Points Again Undo/);
  assert.doesNotMatch(words(refocusCard(card, { ...view, focus: { value: 3, max: 3 } })), /Again/);
  assert.doesNotMatch(words(refocusCard(card, { ...view, again: false })), /Again/);
});

test("a break's cards: the player's picks, the GM's rows, and what is missing after", () => {
  const mine = breakCard(card, { name: "Valeros", img: "", options: [{ what: "repair", detail: "Steel Shield 6/20" }] });
  assert.match(words(mine), /What does Valeros do\? Break Repair Steel Shield 6\/20 Nothing listed here/);
  assert.match(words(breakCard(card, { name: "V", img: "", options: [] })), /Nothing needs.* OK/);
  const gm = breakGmCard(card, { time: "14:20", rows: [
    { actor: "a", name: "Kyra", img: "", choice: { what: "treat", detail: "Merisiel", total: 23, outcome: "success", gain: "+11 HP" } },
    { actor: "b", name: "Seoni", img: "", choice: null, options: null },
    { actor: "c", name: "Fumbus", img: "", choice: null, options: [{ what: "refocus", detail: "1 of 3" }] },
  ] });
  assert.match(words(gm), /1 of 2 have chosen 14:20 Kyra Treat Wounds · Merisiel 23 success \+11 HP Seoni Choosing… Remind Fumbus Yours to choose/);
  assert.match(gm, /data-what="refocus" data-for="c"/);
  assert.doesNotMatch(gm, /data-what="else"/, "a character the GM picks for is left alone instead");
  const alone = breakGmCard(card, { time: "14:20", rows: [{ actor: "c", name: "Fumbus", img: "", choice: null, options: [] }] });
  assert.match(words(alone), /Pick what anyone does, then pass the time 14:20 Fumbus Nothing needed Pass/);
  assert.match(words(breakOverCard(card, { time: "", img: "", rows: [{ name: "Valeros", img: "", missing: "Shield 16/20" }, { name: "Seoni", img: "", missing: "" }] })), /passed Valeros Shield 16\/20 Another 10 minutes Done/);
  assert.match(words(breakOverCard(card, { time: "", img: "", rows: [{ name: "Seoni", img: "", missing: "" }] })), /Everyone is ready/);
});

test("the GM's strip has the break beside the saves, so the bottom row keeps its room", async () => {
  const { checksHtml } = await import("../scripts/ui/party.js");
  assert.match(checksHtml((key) => key, {}), /data-check="will"[^]*data-party-break[^]*docker-pc-row[^]*docker-pc-dc/);
});

test("a break stands only outside encounters, and notes only its own members' choices", async () => {
  settings.break = { id: "b1", step: "open", members: ["Actor.a"] };
  const flags = [];
  const actor = { uuid: "Actor.a", isOwner: true, setFlag: (...args) => flags.push(args) };
  await noteChoice(actor, "refocus", { gain: "+1 Focus" });
  await noteChoice({ ...actor, uuid: "Actor.b" }, "refocus");
  assert.deepEqual(flags.map(([, key, value]) => [key, value.id, value.what, value.gain]), [["break", "b1", "refocus", "+1 Focus"]]);
  assert.equal(choiceOf({ flags: { "pf2e-docker": { break: { id: "old", what: "else" } } } }, breakNow()), null);
  game.combat = { started: true };
  assert.equal(breakNow(), null);
  game.combat = null;
  settings.break = { ...settings.break, step: "over" };
  await noteChoice(actor, "refocus");
  assert.equal(flags.length, 1);
  settings.break = {};
});

test("what nobody identified yet, without a guess for things that have no such state", () => {
  const list = [{ name: "Unusual Wand", isIdentified: false }, { name: "Rope", isIdentified: true }, { name: "Unusual Potion", isIdentified: false }, { name: "Coins" }];
  assert.deepEqual(mysteriesOf({ inventory: { contents: list } }).map(({ name }) => name), ["Unusual Potion", "Unusual Wand"]);
  assert.deepEqual(mysteriesOf(null), []);
});

test("the player's Identify card says nothing of the check, then what it was", () => {
  const item = { name: "Unusual Potion", img: "", isIdentified: false };
  assert.match(words(identifyCard(card, { item, was: item.name, open: true })), /Identify Unusual Potion 10 minutes · The GM handles the check Unidentified Do something else$/);
  assert.doesNotMatch(identifyCard(card, { item, was: item.name, open: false }), /breakForget/);
  assert.match(words(identifyCard(card, { item: { name: "Invisibility Potion", img: "", isIdentified: true }, was: item.name, open: true })), /^Invisibility Potion It was the Unusual Potion Identified$/);
});

test("the GM's row opens the window until the item is identified, after the break too", () => {
  const html = (mystery) => breakGmCard(card, { time: "", rows: [{ actor: "a", name: "Seoni", img: "", choice: { what: "identify", detail: "Unusual Potion", total: null, outcome: null, gain: "", mystery }, options: null }] });
  assert.match(html({ item: {}, name: "Unusual Potion", known: false }), /data-in="identify"[^>]*data-for="a"/);
  assert.match(words(html({ item: {}, name: "Invisibility Potion", known: true })), /Identify · Invisibility Potion Identified/);
  assert.doesNotMatch(html({ item: null, name: "Unusual Potion", known: false }), /data-in="identify"/);
  const over = (identify) => breakOverCard(card, { time: "", img: "", rows: [{ actor: "a", name: "Seoni", img: "", missing: "1 unidentified item", identify }] });
  assert.match(over(true), /data-in="identify"/);
  assert.doesNotMatch(over(false), /data-in="identify"/);
});

test("the window is Toolbelt's when its Identify is on, else the system's, and only the GM opens it", async () => {
  const opened = [];
  const before = { user: game.user, modules: game.modules, document: globalThis.document };
  let on = true;
  globalThis.document = { createElement: () => ({ dataset: {} }) };
  Object.assign(game, { user: { isGM: true }, modules: { get: () => ({ active: true }) }, toolbelt: { getToolSetting: () => on, api: { identify: { openTracker: (item) => opened.push(["toolbelt", item.id]) } } } });
  const item = { id: "i", isIdentified: false, actor: { sheet: { activateClickListener: () => ({ "toggle-identified": async ({ target }) => opened.push(["system", target.dataset.itemId]) }) } } };
  await openIdentify(item);
  on = false;
  await openIdentify(item);
  await openIdentify({ ...item, isIdentified: true });
  game.user = { isGM: false };
  await openIdentify(item);
  assert.deepEqual(opened, [["toolbelt", "i"], ["system", "i"]]);
  delete game.toolbelt;
  Object.assign(game, { user: before.user, modules: before.modules });
  globalThis.document = before.document;
});
