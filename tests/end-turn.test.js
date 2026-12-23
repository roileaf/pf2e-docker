// The end of a turn: persistent damage, its flat check and Frightened.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
CONFIG.PF2E = { ...CONFIG.PF2E, damageTypes: { fire: "Fire", bleed: "Bleed" } };
globalThis.game = { ...globalThis.game, i18n: { localize: (key) => key.split(".").slice(2).join(".") || key, format: (key, data) => `${key.split(".").slice(2).join(".")}(${Object.values(data).join("|")})` } };
const { calmed, endCards, leftToDo, lineStep } = await import("../scripts/domain/end-turn.js");
const { endCard } = await import("../scripts/ui/incoming.js");

const burn = (id, item = "fire", extra = {}) => ({ kind: "persistent", id, actor: "val", token: {}, item, type: item, time: 1000, total: 7, formula: "2d6", dc: 15, ...extra });
const taken = (item, damage = null, actor = "val") => ({ kind: "taken", actor, item, damage });
const flat = (item, outcome) => ({ kind: "flat", actor: "val", item, total: 9, outcome });
const steps = (card) => card.lines.map(lineStep);

test("one turn's damage is one card; the next turn's is another", () => {
  const cards = endCards([burn("a"), burn("b", "bleed"), burn("c", "fire", { time: 9000 }), burn("d", "bleed", { time: 9000 }), burn("e", "fire", { actor: "dog" })]);
  assert.deepEqual(cards.map((card) => [card.actor, card.lines.map((line) => line.id)]), [["val", ["a", "b"]], ["dog", ["e"]], ["val", ["c", "d"]]]);
});

test("a line is taken, then checked, however it was done", () => {
  const facts = [burn("a"), burn("b", "bleed")];
  const now = () => steps(endCards(facts)[0]);
  assert.deepEqual(now(), ["take", "take"]);
  facts.push(taken("fire", null, "dog"), taken("bleed", "b"));
  assert.deepEqual(now(), ["take", "check"]);
  facts.push(flat("fire", "success"), flat("bleed", "failure"));
  assert.deepEqual(now(), ["take", "done"]);
  facts.push(taken("fire"));
  assert.deepEqual(now(), ["done", "done"]);
  // Ended by hand: nothing to roll for.
  assert.equal(lineStep({ taken: true, check: null, gone: true }), "done");
});

test("last turn's roll doesn't settle this turn's damage", () => {
  const cards = endCards([burn("a"), taken("fire"), flat("fire", "failure"), burn("b", "fire", { time: 90000 })]);
  assert.deepEqual(cards.map((card) => steps(card)), [["done"], ["take"]]);
});

test("Frightened goes on the same turn's card, or on one of its own", () => {
  const turn = { id: "t", actor: "val", token: {}, at: 2000, from: 2, to: 1 };
  const [card, ...more] = endCards([burn("a")], [turn]);
  assert.deepEqual([card.fright, more.length, leftToDo(card)], [turn, 0, 2]);
  assert.equal(leftToDo(endCards([], [{ ...turn, now: 1 }])[0]), 0);
  assert.equal(endCards([burn("a")], [{ ...turn, at: 900000 }]).length, 2);
  assert.deepEqual([calmed(2), calmed(1), calmed(3, { step: 2 }), calmed(1, { step: 2 }), calmed(2, { min: 2 }), calmed(1, { min: 2 })], [1, 0, 1, 0, 2, 1]);
});

test("the card offers what is left, and stands back while another module does it", () => {
  const facts = [burn("a"), burn("b", "bleed", { dc: 10 })];
  const html = (view = {}, turns = []) => endCard(endCards(facts, turns)[0], { name: "<Val>", auto: {}, all: false, ...view });
  const start = html({}, [{ id: "t", actor: "val", token: {}, at: 1000, from: 2, to: 1 }]);
  assert.match(start, /TakeAndRoll\(7\).*data-in="helped".*data-in="calm".*LowerTo\(1\)/s);
  // Against DC 10 already: help changes nothing.
  assert.equal(start.split('data-in="helped"').length, 2);
  assert.doesNotMatch(start, /<Val>|data-in="all"/);
  assert.match(html({ all: true }), /data-in="all"/);
  assert.doesNotMatch(html({ auto: { damage: true, check: true } }), /data-in="(settle|helped)"/);
  facts.push(taken("fire"), taken("bleed"), flat("bleed", "success"));
  assert.match(html({ all: true, auto: { damage: true } }), /RollFlat.*Ends\(9\)/s);
  assert.doesNotMatch(html({ all: true }), /data-in="all"/);
});

test("turns in quick succession keep their own Frightened", () => {
  const turn = (id, at, from) => ({ id, actor: "val", token: {}, at, from, to: from - 1 });
  const rounds = [burn("a"), burn("b", "fire", { time: 21000 })];
  const cards = endCards(rounds, [turn("t1", 1500, 2), turn("t2", 21500, 1)]);
  assert.deepEqual(cards.map((card) => [card.id, card.fright.id]), [["a", "t1"], ["b", "t2"]]);
  // Nothing burned the turn before: its Frightened isn't this turn's.
  assert.deepEqual(endCards([rounds[1]], [turn("t1", 1500, 2)]).map((card) => [card.id, card.fright?.id]), [["t1", "t1"], ["b", undefined]]);
});
