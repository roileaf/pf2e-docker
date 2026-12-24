// Escape, Aid, Ready, where to flank from and the inventory filter: the rules behind them and what the cards say.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key.replace("PF2E.ConditionType", ""); };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
globalThis.game = { ...globalThis.game, system: { id: "pf2e" }, user: { id: "me", isGM: false }, i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) } };
const { aidBonus, aidOdds, degreeOf, stands } = await import("../scripts/domain/aid.js");
const { holdOf, waysOut } = await import("../scripts/domain/escape.js");
const { flankSpots, inReach, nearestSpot, opposite } = await import("../scripts/domain/flank.js");
const { gearKind, gearKinds, matchesGear } = await import("../scripts/domain/gear-filter.js");
const { escapeCard } = await import("../scripts/ui/escape.js");
const { aidCard, readyCard } = await import("../scripts/ui/held-actions.js");
const { gearFilterHtml } = await import("../scripts/ui/gear-filter.js");
const at = (x, y, w = 1, h = w) => ({ x, y, w, h });

test("Aid: a 1 and a 20 move the degree, and a critical success is worth more to a master", () => {
  assert.equal(degreeOf(1, 14, 15), "failure");
  assert.equal(degreeOf(20, -5, 15), "criticalSuccess");
  assert.deepEqual([0, 1, 2, 3, 4].map((rank) => aidBonus("criticalSuccess", rank)), [2, 2, 2, 3, 4]);
  assert.deepEqual(["success", "failure", "criticalFailure"].map((outcome) => aidBonus(outcome, 4)), [1, 0, -1]);
  assert.deepEqual(aidOdds({ mod: 4, dc: 15 }).map(({ low, high, bonus }) => [low, high, bonus]), [[1, 1, -1], [2, 10, 0], [11, 19, 1], [20, 20, 2]]);
});

test("something readied stands until the creature's next turn starts", () => {
  assert.equal(stands({ round: 2 }, 2), true);
  assert.equal(stands({ round: 2 }, 3), false);
  assert.equal(stands(null, 1), false);
});

test("what holds a creature is the worst condition of its own", () => {
  assert.equal(holdOf([{ slug: "immobilized", by: "grabbed" }, { slug: "grabbed", by: null }]).slug, "grabbed");
  assert.equal(holdOf([{ slug: "grabbed", by: null }, { slug: "restrained", by: null }]).slug, "restrained");
  assert.equal(holdOf([{ slug: "immobilized", by: "paralyzed" }]), null);
});

test("ways out: best first, with the attack penalty and the roll they need", () => {
  const ways = waysOut([{ slug: "unarmed", label: "Unarmed", modifier: 7 }, { slug: "acrobatics", label: "Acrobatics", modifier: 9 }], { map: 1, dc: 19 });
  assert.deepEqual(ways.map(({ slug, mod, need }) => [slug, mod, need]), [["acrobatics", 4, 15], ["unarmed", 2, 17]]);
  assert.equal(waysOut([{ slug: "unarmed", label: "", modifier: 40 }], { dc: 19 })[0].need, 2);
  assert.equal(waysOut([{ slug: "unarmed", label: "", modifier: 4 }])[0].need, null);
});

test("flanking: opposite sides or corners, within reach", () => {
  const target = at(5, 5);
  assert.equal(opposite(at(4, 5), at(6, 5), target), true);
  assert.equal(opposite(at(4, 4), at(6, 6), target), true, "corners");
  assert.equal(opposite(at(4, 5), at(5, 6), target), false);
  assert.equal(opposite(at(4, 4), at(6, 5), target), false);
  assert.deepEqual([[7, 7, 1], [7, 7, 2], [8, 8, 3], [8, 5, 2]].map(([x, y, reach]) => inReach(at(x, y), target, reach)), [false, true, false, false]);
  assert.deepEqual(flankSpots({ me: at(0, 0), target, ally: at(4, 5), reach: 1 }), [{ x: 6, y: 5 }]);
  assert.deepEqual(flankSpots({ me: at(0, 0), target, ally: at(4, 5), reach: 1, taken: [at(6, 5)] }), []);
  assert.ok(flankSpots({ me: at(0, 0), target: at(5, 5, 2), ally: at(4, 5), reach: 1 }).every((spot) => spot.x === 7), "a large target");
});

test("the way to the nearest place: around creatures and walls, every second diagonal twice", () => {
  const spots = [{ x: 3, y: 3 }];
  assert.equal(nearestSpot({ me: at(0, 0), spots }).cost, 4);
  assert.equal(nearestSpot({ me: at(0, 0), spots: [{ x: 2, y: 0 }], blocked: [at(1, 0)] }).cost, 3);
  assert.equal(nearestSpot({ me: at(0, 0), spots, most: 3 }), null);
  assert.equal(nearestSpot({ me: at(0, 0), spots: [{ x: 1, y: 0 }], wall: () => true }), null);
  assert.equal(nearestSpot({ me: at(0, 0), spots: [] }), null);
});

test("the inventory filter: words in the name in any order, and a kind", () => {
  assert.deepEqual([["weapon"], ["shield"], ["consumable", "scroll"], ["consumable", "potion"], ["equipment"]].map((args) => gearKind(...args)), ["weapons", "armor", "magic", "consumables", "other"]);
  const potion = { name: "Healing Potion (Minor)", kind: "consumables" };
  assert.equal(matchesGear(potion, { find: "minor heal" }), true);
  assert.equal(matchesGear(potion, { find: "major" }), false);
  assert.equal(matchesGear({ name: "Épée", kind: "weapons" }, { find: "epee", pick: "weapons" }), true);
  assert.equal(matchesGear({ ...potion, unknown: true }, { pick: "unknown" }), true);
  assert.deepEqual(gearKinds([potion, { name: "Rope", kind: "other" }]), ["consumables"]);
  assert.equal(gearFilterHtml([{ items: [potion] }], (key) => key), "", "a few things need no filter");
  assert.match(gearFilterHtml([{ items: Array(8).fill(potion) }], (key) => key), /data-kind="consumables"/);
});

const card = { id: "c", actor: "Actor.a" };
const ways = [{ slug: "acrobatics", label: "Acrobatics", mod: 9, need: 10 }, { slug: "unarmed", label: "Unarmed", mod: 7, need: 12 }];
const held = (extra = {}) => ({ hold: { slug: "grabbed" }, holder: { name: "Ogre", dc: 19, hidden: false }, record: null, free: false, left: true, map: 0, ways, ...extra });
const mine = { own: true, gm: false, name: "Fumbus", img: "f.webp", need: true, reroll: false, ask: null };

test("the Escape card", () => {
  const first = escapeCard(card, held(), mine);
  assert.match(first, /You're grabbed|You&#39;re grabbed/);
  assert.match(first, /By Ogre · Escape, 1 action/);
  assert.match(first, /Acrobatics \+9 · 10\+/);
  assert.doesNotMatch(escapeCard(card, held(), { ...mine, need: false }), /10\+/);
  assert.doesNotMatch(escapeCard(card, held({ holder: { name: "Ogre", dc: 19, hidden: true } }), mine), /Ogre/, "a name the players don't know");
  const failed = { total: 13, outcome: "failure", blocked: false };
  const again = escapeCard(card, held({ record: failed, map: 1 }), { ...mine, reroll: true });
  assert.match(again, /13 failure/);
  assert.match(again, /Try again -5 · 10\+/);
  assert.match(again, /data-in="rerollEscape"/);
  const blocked = escapeCard(card, held({ record: { total: 8, outcome: "criticalFailure", blocked: true } }), mine);
  assert.doesNotMatch(blocked, /data-in="escape"/);
  assert.match(blocked, /until your next turn/);
  const free = escapeCard(card, held({ hold: null, holder: null, free: true, ways: [], record: { total: 22, outcome: "success", slug: "grabbed", from: "Ogre" } }), mine);
  assert.match(free, /From Ogre/);
  assert.match(free, /data-in="undoEscape"/);
});

test("the GM is asked who holds a creature; its player waits meanwhile", () => {
  const ask = escapeCard(card, held({ holder: null }), { ...mine, own: false, gm: true, ask: [{ name: "Ogre Boss", dc: 25 }] });
  assert.match(ask, /Who is holding Fumbus\?/);
  assert.match(ask, /Ogre Boss · DC 25/);
  assert.match(ask, /data-in="setDc"/);
  assert.doesNotMatch(escapeCard(card, held({ holder: null }), mine), /data-in="escape"/);
});

test("the Aid cards of the helper, the ally and the GM", () => {
  const view = { role: "helper", name: "Seoni", img: "s", ally: { name: "Valeros", img: "v" }, checks: { skills: [{ value: "arcana", label: "Arcana", mod: 12, rank: 1 }], strikes: [{ value: "strike:0", label: "Staff", mod: 8, strike: true }] }, spent: false };
  const ready = { step: "ready", dc: 15, bonus: 0 };
  const helper = aidCard(card, ready, view);
  assert.match(helper, /Arcana \+12/);
  assert.match(helper, /<small>13–20<\/small> \+2/);
  assert.match(aidCard(card, ready, { ...view, role: "gm" }), /Seoni is ready to Aid Valeros/);
  const done = { step: "done", dc: 15, bonus: -1, total: 4, outcome: "criticalFailure", how: "Arcana" };
  assert.match(aidCard(card, done, view), /Arcana · DC 15/);
  assert.match(aidCard(card, done, { ...view, role: "ally" }), /−1 circumstance/);
});

test("the Ready cards", () => {
  const ready = { label: "Longbow", strike: true, lost: 5, img: "" };
  const own = readyCard(card, ready, { own: true, gm: false, name: "Harsk", img: "h", spent: false });
  assert.match(own, /Longbow Strike/);
  assert.match(own, /−5 from your turn/);
  assert.match(own, /Strike now: reaction/);
  const gm = readyCard(card, ready, { own: false, gm: true, name: "Harsk", img: "h", spent: false });
  assert.match(gm, /Harsk has readied an action/);
  assert.doesNotMatch(gm, /useReadied/);
});
