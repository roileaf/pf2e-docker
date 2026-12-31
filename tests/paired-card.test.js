// The card of an activity of several Strikes: what each state of it offers.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
CONFIG.PF2E = { ...CONFIG.PF2E, saves: { fortitude: "Fortitude", reflex: "Reflex", will: "Will" } };
globalThis.game = { ...globalThis.game, system: { id: "pf2e" }, pf2e: { settings: { iwr: true } }, i18n: { localize: (key) => key.split(".").slice(2).join(".") || key, format: (key, data) => `${key.split(".").slice(2).join(".")}(${Object.values(data).join("|")})` } };
const { pairCard } = await import("../scripts/ui/paired.js");
const { partsLine } = await import("../scripts/ui/dealt.js");

const card = { id: "pair-1", actor: "a", time: 0, name: "Flurry of Blows" };
const strike = (n, data = {}) => ({ n, name: "Tiger Claw", img: null, choices: 1, target: "Ogre", targetImg: null, sameTarget: false, bonus: 10 - 4 * n, next: n === 0, result: null, rerolls: [], lot: null, ...data });
const made = (n, outcome, data = {}) => strike(n, { sameTarget: true, outcome, asks: false, by: null, result: { total: 20 + n, outcome, flat: null }, ...data });
const html = (strikes, view = {}) => pairCard(card, { name: "Flurry of Blows", img: null, from: "Sajan", to: "Ogre", chip: "", tone: "", strikes, before: 0, more: null, lot: null, note: "", mine: true, started: false, done: false, ...view });
const buttons = (text) => [...text.matchAll(/data-in="(\w+)"/g)].map(([, action]) => action);

test("before the first roll: every choice, only the next Strike to roll, and all at once", () => {
  const open = buttons(html([strike(0, { choices: 2 }), strike(1, { choices: 2 })]));
  assert.equal(open.filter((action) => action === "strike").length, 1);
  assert.equal(open.filter((action) => action === "weapon").length, 2);
  assert.equal(open.filter((action) => action === "before").length, 3);
  assert.ok(open.includes("strikes") && open.includes("onlySpend"));
});

test("once it is paid for, the attacks before it are settled, and the last Strike needs no row of its own", () => {
  const going = html([made(0, "failure", { by: 2, rerolls: [{ resource: "hero-points", left: 1 }] }), strike(1, { next: true })], { started: true });
  assert.deepEqual(buttons(going).filter((action) => !["dismiss"].includes(action)), ["reroll", "target", "strike"]);
  assert.match(going, /MissedBy\(2\)/);
});

test("hits on one creature have one button, others one each", () => {
  const together = html([made(0, "success"), made(1, "criticalSuccess")], { started: true, done: true, lot: [0, 1] });
  assert.match(together, /data-lot="0,1"/);
  assert.match(together, /Together/);
  const apart = html([made(0, "success", { lot: [0] }), made(1, "success", { lot: [1] })], { started: true, done: true });
  assert.deepEqual([...apart.matchAll(/data-lot="([\d,]+)"/g)].map(([, lot]) => lot), ["0", "1"]);
});

test("a player who can't see results says how each Strike went, and isn't told", () => {
  const asks = html([made(0, null, { asks: true })], { started: true, done: true });
  assert.equal(buttons(asks).filter((action) => action === "say").length, 3);
  assert.doesNotMatch(asks, /docker-in-(good|bad)"/);
});

test("a failed flat check misses, and only the GM can count it anyway", () => {
  const missed = (gm) => buttons(html([made(0, "failure", { gm, result: { total: 25, flat: { state: "failed", total: 3 } } })], { started: true, done: true }));
  assert.ok(missed(true).includes("countAnyway"));
  assert.ok(!missed(false).includes("countAnyway"));
});

test("the damage card tells each hit's share", () => {
  assert.equal(partsLine(null), "");
  assert.match(partsLine({ parts: [{ name: "Tiger Claw", total: 9, critical: false }, { name: "Kama", total: 14, critical: true }] }), /Tiger Claw <b>9<\/b> \+ Kama <b>14<\/b> \S*PartCritical/);
});
