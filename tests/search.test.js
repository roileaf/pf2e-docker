// Find (Ctrl+K): a strike is one line, and what to do with it is picked next.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { buildCommands, conditionCommands, firstChoice, searchCommands } = await import("../scripts/ui/search.js");

const tr = (key) => key;
const maps = [{ index: 0, label: "+14" }, { index: 1, label: "+10" }, { index: 2, label: "+6" }];
const kris = { index: 4, label: "+1 Striking Kris", img: "k.webp", variants: maps, hasDamage: true, auxiliary: [{ index: 0, label: "Drop", glyph: "F" }, { index: 1, label: "Sheathe", glyph: "1" }] };
const commands = (extra = {}, strike = {}) => buildCommands({ strikes: [{ ...kris, ...strike }], ...extra }, tr);
const found = (query, ...args) => searchCommands(commands(...args), query);

test("a strike is one result; its attacks, damage and handling come after picking it", () => {
  const [command, ...others] = found("kris");
  assert.equal(others.length, 0);
  assert.equal(command.label, "+1 Striking Kris");
  assert.deepEqual(command.choices.map((c) => c.label), ["MapNone: +14", "Map −4: +10", "Map −8: +6", "Damage", "Critical", "Drop", "Sheathe"]);
  assert.deepEqual(command.choices.map((c) => c.action), ["strike", "strike", "strike", "damage", "damage", "auxiliary", "auxiliary"]);
  assert.deepEqual(command.choices[1].dataset, { index: 4, variant: 1, alt: "" });
  assert.equal(command.choices[4].dataset.critical, "1");
});

test("the turn's next attack leads, with the roll that hits the target", () => {
  const extra = { economy: { attacks: 1 }, target: { ac: 24 } };
  const [command] = found("kris", extra);
  assert.equal(firstChoice(command, "kris"), 1);
  assert.equal(command.choices[1].label, "Map −4: +10 · 14+");
  assert.equal(firstChoice(found("kris")[0], "kris"), 0);
});

test("words for the choice still find the strike and lead to that choice", () => {
  const [command] = found("kris dam");
  assert.equal(command.label, "+1 Striking Kris");
  assert.equal(command.choices[firstChoice(command, "kris dam")].action, "damage");
  assert.equal(found("sheathe").length, 1);
  assert.equal(command.choices[firstChoice(command, "sheathe")].label, "Sheathe");
  assert.deepEqual(found("kris zzz"), []);
});

test("a weapon that isn't in hand offers getting it there, not attacks", () => {
  const [command] = found("kris", {}, { ready: false, auxiliary: [{ index: 0, label: "Draw", glyph: "1" }] });
  assert.deepEqual(command.choices.map((c) => c.label), ["Draw"]);
});

test("a blast is one result too, with its ways", () => {
  const blasts = [{ ready: true, element: "fire", label: "Fire Blast", img: "f.webp", glyph: "1", ways: [{ ranged: true, label: "60 ft", variants: maps }, { ranged: false, label: "Melee", variants: maps }] }];
  const list = searchCommands(buildCommands({ blasts }, tr), "fire");
  assert.equal(list.length, 1);
  assert.equal(list[0].choices.length, 10);
  assert.equal(list[0].choices[0].label, "60 ft · MapNone: +14");
  assert.deepEqual(list[0].choices[5].dataset, { element: "fire", melee: "1", variant: 0 });
});

test("exploration activities can't be found in a fight", () => {
  const exploration = [{ id: "e", name: "Scout", img: "s.webp" }];
  assert.equal(found("scout", { exploration, moment: "explore" }).length, 1);
  assert.equal(found("scout", { exploration, moment: "wait" }).length, 0);
});

test("conditions are found too: add, raise, lower or remove, or add one for a set time", () => {
  const rows = [
    { slug: "frightened", label: "Frightened", on: true, value: 2, valued: true },
    { slug: "prone", label: "Prone", on: false, value: null, valued: false },
    { slug: "dead", label: "Dead", img: "skull.svg", on: false, value: null, valued: false },
  ];
  const conditions = conditionCommands(rows, tr);
  const [prone] = searchCommands(conditions, "prone");
  assert.equal(prone.label, "Prone");
  assert.equal(prone.img, "systems/pf2e/icons/conditions/prone.webp");
  assert.deepEqual(prone.choices[0], { label: "SearchConditionAdd", action: "conditionSet", dataset: { slug: "prone", raise: "1" }, next: true });
  assert.deepEqual(prone.choices[1].dataset, { slug: "prone", raise: "1", duration: "1:rounds", durationLabel: "Duration.Round1" });
  const words = { SearchConditionFor: "Add for {time}", "Duration.Minute1": "1 minute", "Duration.Minute10": "10 minutes" };
  const [named] = searchCommands(conditionCommands(rows, (key) => words[key] ?? key), "prone");
  assert.equal(named.choices[firstChoice(named, "prone 1 minute")].dataset.duration, "1:minutes", "the time can be typed");
  const [scared] = searchCommands(conditions, "fright");
  assert.deepEqual(scared.choices.slice(0, 2).map((c) => [c.label, c.dataset.raise]), [["SearchConditionRaise", "1"], ["SearchConditionLower", ""]]);
  assert.match(scared.sub, /SearchConditionOn 2/);
  const [dead] = searchCommands(conditions, "dead");
  assert.deepEqual(dead.choices.map((c) => c.dataset), [{ slug: "dead", raise: "1" }], "Dead isn't timed");
  assert.equal(dead.img, "skull.svg");
});
