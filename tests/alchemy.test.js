// Quick Alchemy: what can be made, how long it stays potent, and its view in the Inventory tab.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { isExpired, potency } = await import("../scripts/domain/potency.js");
const { alchemyData, brewActions, brewFormula, brewKind, brewVial, clearExpired, formulaItem } = await import("../scripts/foundry/alchemy.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");
const { resolveDetail } = await import("../scripts/ui/details.js");
const { slotFace } = await import("../scripts/domain/bar.js");
const { strikeList } = await import("../scripts/foundry/actor-data.js");
const { opensSheet } = await import("../scripts/ui/untracked-hint.js");
const { wayTo } = await import("../scripts/ui/show-players.js");

const fight = (round, turn, order = ["ogre", "me", "rat"]) => ({ id: "c", round, turn, order });

test("potent until the start of your next turn, the end of it, or the end of this one", () => {
  const at = { combat: fight(2, 1), own: "me", time: 100 };
  const over = (kept, combat) => isExpired(kept, { combat, time: 100 });
  const start = potency("start", at);
  assert.deepEqual([fight(2, 1), fight(2, 2), fight(3, 0), fight(3, 1)].map((c) => over(start, c)), [false, false, false, true]);
  const nextEnd = potency("nextEnd", at);
  assert.deepEqual([fight(3, 1), fight(3, 2)].map((c) => over(nextEnd, c)), [false, true]);
  const end = potency("end", at);
  assert.deepEqual([fight(2, 1), fight(2, 2), fight(3, 0)].map((c) => over(end, c)), [false, true, true]);
  assert.equal(over(potency("start", { ...at, combat: fight(2, 0) }), fight(2, 1)), true, "made on someone else's turn: your turn is still to come");
  assert.equal(over(null, fight(9, 0)), false);
});

test("outside a fight, or once it is gone, the clock says", () => {
  const kept = potency("start", { time: 100 });
  assert.equal(isExpired(kept, { time: 105 }), false);
  assert.equal(isExpired(kept, { time: 106 }), true);
  assert.equal(isExpired(potency("nextEnd", { time: 100 }), { time: 106 }), false);
  assert.equal(isExpired(potency("start", { combat: fight(1, 1), own: "me", time: 100 }), { combat: null, time: 160 }), true);
});

const formula = (id, type, traits, level) => ({ uuid: `Compendium.${id}`, name: id, img: `${id}.webp`, type, level, system: { traits: { value: ["alchemical", ...traits] } }, toObject() { return { _id: id, name: id, type, system: { traits: { value: ["alchemical", ...traits] } } }; } });
const fire = formula("fire", "weapon", ["bomb"], 3);
const life = formula("life", "consumable", ["elixir", "healing"], 1);
const vial = formula("vial", "weapon", ["bomb", "infused"], 1);

function alchemist({ vials = 2, slug = "quick-alchemy", formulas = [life, fire], made = [] } = {}) {
  const action = { id: "qa", slug, name: "Quick Alchemy", type: "action", actionCost: { type: "action", value: 1 }, system: { traits: { value: [] } } };
  action.crafting = { resource: "versatile-vials", maxItemLevel: 5, getValidFormulas: async () => formulas.map((item) => ({ item, batchSize: 1 })) };
  const actor = { uuid: "Actor.a", type: "character", itemTypes: { action: [action], feat: [] }, items: new Map([["qa", action]]), inventory: { contents: made }, synthetics: { resources: { versatileVials: { itemUUID: vial.uuid, level: 4, resolveValue: (v) => v } } }, created: [], left: vials, deleted: [] };
  actor.getResource = () => ({ label: "Versatile Vials", value: actor.left, max: 4 });
  actor.updateResource = async (_slug, value) => { actor.left = value; };
  actor.createEmbeddedDocuments = async (_type, [source]) => { actor.created.push(source); return [{ ...source, toAnchor: () => ({ outerHTML: "" }) }]; };
  actor.deleteEmbeddedDocuments = async (_type, ids) => { actor.deleted.push(...ids); };
  return actor;
}
const warned = [];
globalThis.ui = { notifications: { warn: (text) => warned.push(text) } };
globalThis.game = { time: { worldTime: 100 }, combats: new Map(), settings: { get: () => true }, i18n: { format: (key) => key, localize: (key) => key } };
globalThis.fromUuid = async (uuid) => (uuid === vial.uuid ? vial : null);
console.warn = () => {}; // the chat card needs Foundry

test("one vial makes one item, infused and in hand; none left makes nothing", async () => {
  const actor = alchemist({ vials: 1 });
  await brewFormula(actor, "qa", life.uuid);
  assert.equal(actor.left, 0);
  const [made] = actor.created;
  assert.deepEqual(made.system.equipped, { carryType: "held", handsHeld: 1 });
  assert.equal(made.system.temporary, true);
  assert.ok(made.system.traits.value.includes("infused"));
  assert.equal(made.flags["pf2e-docker"].potent.until, "start");
  assert.equal(await brewFormula(actor, "qa", life.uuid), null);
  assert.equal(actor.created.length, 1);
  assert.equal(warned.length, 1);
});

test("two clicks at once don't make two from one vial", async () => {
  const actor = alchemist({ vials: 1 });
  await Promise.all([brewFormula(actor, "qa", life.uuid), brewFormula(actor, "qa", fire.uuid)]);
  assert.deepEqual([actor.created.length, actor.left], [1, 0]);
});

test("a Quick Vial costs none and isn't counted among the vials; a tincture lasts this turn", async () => {
  const actor = alchemist({ vials: 0 });
  await brewVial(actor, "qa");
  assert.equal(actor.left, 0);
  assert.equal(actor.created[0]._stats.compendiumSource, null);
  assert.equal(actor.created[0].system.level.value, 4);
  assert.equal(actor.created[0].flags["pf2e-docker"].potent.until, "end");
  const investigator = alchemist({ slug: "quick-tincture" });
  assert.equal(await brewVial(investigator, "qa"), null);
  await brewFormula(investigator, "qa", life.uuid);
  assert.equal(investigator.created[0].flags["pf2e-docker"].potent.until, "end");
});

test("only what was made here and has expired is removed", async () => {
  const flags = (time) => ({ "pf2e-docker": { potent: { until: "start", time } } });
  const actor = alchemist({ made: [{ id: "old", quantity: 1, flags: flags(10) }, { id: "new", quantity: 1, flags: flags(99) }, { id: "sword", quantity: 1, flags: {} }] });
  await clearExpired(actor);
  assert.deepEqual(actor.deleted, ["old"]);
});

test("the view: vials left, the free vial, formulas by kind; greyed with no vials", async () => {
  assert.equal(await alchemyData({ itemTypes: { action: [], feat: [] } }), null);
  assert.equal(brewActions(alchemist()).length, 1);
  assert.equal(brewKind(formula("m", "consumable", ["elixir", "mutagen"], 1)), "mutagen");
  assert.equal(brewKind(formula("s", "consumable", [], 1)), "other");
  assert.deepEqual(await alchemyData(alchemist()), { groups: null }, "formulas are only fetched for the open view");
  const dock = (alchemy, gearView) => dockHtml({ name: "Fumbus", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [], groups: [] }, alchemy }, { tab: "inventory", gearView });
  const data = await alchemyData(alchemist(), { open: true });
  assert.deepEqual(data.groups.map(({ kind }) => kind), ["bomb", "elixir"]);
  assert.equal(formulaItem(life.uuid), life);
  assert.equal(resolveDetail({}, `formula:${life.uuid}`).item, life);
  const html = dock(data, "alchemy");
  assert.match(html, /Versatile Vials <b>2<\/b> \/ 4/);
  assert.match(html, /data-action="brewVial"[^>]*data-by="qa"/);
  assert.match(html, /data-action="brew"[^>]*data-uuid="Compendium\.fire"/);
  assert.doesNotMatch(html, /docker-expended|brewSecond|brewClear/);
  assert.match(html, /data-action="gearView" data-group="alchemy" aria-pressed="true"/);
  assert.match(dock(await alchemyData(alchemist({ vials: 0 }), { open: true }), "alchemy"), /docker-expended/);
  assert.match(dock({ groups: null }, undefined), /data-group="items" aria-pressed="true"/);
  assert.doesNotMatch(dock(null, "alchemy"), /gearView/);
});

test("showing players something carried leads back from Quick Alchemy to the items", () => {
  const find = { one: (selector) => (/docker-folded/.test(selector) ? null : selector), named: () => null };
  const at = wayTo({ tab: "inventory", action: "consumable", named: true, name: "Antidote" }, find, { alchemy: {} }, { gearView: "alchemy" });
  assert.match(at.at, /gearView.*items/);
  assert.equal(wayTo({ tab: "inventory", action: "consumable", named: true, name: "Antidote" }, find, { alchemy: {} }, {}), null);
});

test("Shift-click opens the sheet; with Ctrl too it is an uncounted use", () => {
  assert.equal(opensSheet({ shiftKey: true }, "brew"), true);
  for (const action of ["brew", "spell", "itemAction", "consumable"]) assert.equal(opensSheet({ shiftKey: true, ctrlKey: true }, action), false);
  assert.equal(opensSheet({ shiftKey: true, ctrlKey: true }, "exploration"), true, "nothing to count there");
});

test("an expired bomb or elixir says so in Strikes and on the bar", () => {
  const flags = { "pf2e-docker": { potent: { until: "start", time: 10 } } };
  const bomb = (extra) => ({ type: "strike", slug: "fire", label: "Fire", totalModifier: 9, variants: [{ label: "+9" }], traits: [], item: { system: {}, ...extra } });
  const [old, fresh] = strikeList({ system: { actions: [bomb({ flags }), bomb({})] } });
  assert.deepEqual([old.expired, fresh.expired], [true, false]);
  const face = (strike) => slotFace({ action: "strikeAny", label: "Fire", dataset: { index: strike.index }, now: { index: strike.index } }, { strikes: [old, fresh] });
  assert.deepEqual([face(old).dim, face(old).text], [true, "Alchemy.Expired"]);
  assert.notEqual(face(fresh).text, "Alchemy.Expired");
  const elixir = slotFace({ action: "consumable", label: "Life", dataset: { id: "e" }, now: { id: "e" } }, { inventory: [{ id: "e", name: "Life", quantity: 1, expired: true }] });
  assert.equal(elixir.text, "Alchemy.Expired");
  const html = dockHtml({ name: "Fumbus", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [old, fresh], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [], groups: [] } }, { tab: "strikes" });
  assert.equal(html.split("docker-expired").length, 2);
});
