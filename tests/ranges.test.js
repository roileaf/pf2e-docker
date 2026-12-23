// Ranges on the dock: from Range Finder when it is active, else the plain range and the system's distance.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { endRangePreview, previewRange, rangeCheck, rangeOf } = await import("../scripts/foundry/range-finder.js");
const { hoverPreview, rangeSource, rangeStatus } = await import("../scripts/ui/ranges.js");

const tr = (key) => ({ Out: "Out of range ({distance} {units} away)", Needs: "Only with {name}", ThrowOnly: "Throw only" })[key];
const fireball = { id: "fb", type: "spell", system: { range: { value: "500 feet" } } };
const touch = { id: "tc", type: "spell", system: { range: { value: "touch" } } };
const bow = { id: "bow", type: "weapon", range: { increment: 60, max: 360 } };
const sword = { id: "sw", type: "weapon", isMelee: true, range: null };
const scrollSpell = { id: "sc", type: "spell", system: { range: { value: "30 feet" } } };
const items = new Map([fireball, touch, bow, sword].map((i) => [i.id, i]));
const actor = {
  items,
  system: { actions: [{ slug: "sword", item: sword }, { slug: "bow", item: bow }], attributes: { reach: { base: 10 } } },
  spellcasting: { collections: new Map([["scroll", new Map([["sc", scrollSpell]])]]), get: () => null },
};
const token = { actor, distanceTo: (t) => t.feet };

function useGame({ api = null, off = [] } = {}) {
  globalThis.game = {
    modules: { get: () => (api ? { active: true, api } : undefined) },
    settings: { get: (_m, key) => !off.includes(key) },
  };
}

test("what a button or slot stands for", () => {
  assert.deepEqual(rangeSource(actor, "spell", { entry: "x", id: "fb" }), { key: "spell:x:fb", item: fireball });
  assert.equal(rangeSource(actor, "spell", { entry: "scroll", id: "sc" }).item, scrollSpell);
  assert.deepEqual(rangeSource(actor, "basicAction", { slug: "demoralize" }), { key: "action:demoralize", slug: "demoralize" });
  for (const action of ["strike", "strikeAny"]) assert.deepEqual(rangeSource(actor, action, { index: "1" }), { key: "strike:1", item: bow, actionIndex: 1 });
  assert.equal(rangeSource(actor, "strike", { index: "7" }), null);
  assert.equal(rangeSource(actor, "skill", { slug: "athletics" }), null);
  assert.equal(rangeSource(actor, "itemAction", { id: "gone" }), null);
});

test("a scroll reaches as far as its spell, unless nobody knows what it is", () => {
  const scroll = { id: "r", type: "consumable", embeddedSpell: scrollSpell };
  const holder = (extra) => ({ items: new Map([["r", { ...scroll, ...extra }]]) });
  assert.deepEqual(rangeSource(holder({}), "consumable", { id: "r" }), { key: "item:r", item: scrollSpell });
  assert.equal(rangeSource(holder({ isIdentified: false }), "consumable", { id: "r" }), null);
  assert.equal(rangeSource(holder({ embeddedSpell: null }), "consumable", { id: "r" }), null);
});

test("without Range Finder: plain spell ranges and range increments", () => {
  useGame();
  assert.deepEqual(rangeOf(actor, { item: fireball }), { label: "500 ft", max: 500 });
  assert.equal(rangeOf(actor, { item: touch }).max, 10);
  assert.equal(rangeOf(actor, { item: bow }).label, "60/360 ft");
  // A melee weapon may have a throw this can't see, so it claims nothing.
  assert.equal(rangeOf(actor, { item: sword }), null);
  assert.equal(rangeOf(actor, { slug: "demoralize" }), null);
  assert.equal(rangeCheck(token, { item: fireball }, { feet: 505 }).inRange, false);
  assert.equal(rangeCheck(token, { item: bow }, { feet: 60 }).penalty, 0);
  assert.equal(rangeCheck(token, { item: bow }, { feet: 125 }).penalty, -4);
  assert.equal(rangeCheck({ actor }, { item: bow }, { feet: 5 }), null);
});

test("with Range Finder: its numbers, its preview, and an older version is fine", () => {
  const calls = [];
  const api = {
    rangeFor: (q) => (calls.push(["rangeFor", q.slug]), { label: "60 ft", max: 60 }),
    check: () => ({ distance: 45, inRange: true }),
    preview: (q) => (calls.push(["preview", q.token === token]), true),
    endPreview: () => calls.push(["end"]),
  };
  useGame({ api });
  assert.equal(rangeOf(actor, { slug: "demoralize" }).label, "60 ft");
  assert.equal(rangeCheck(token, { item: fireball }, {}).distance, 45);
  assert.equal(previewRange(token, { item: fireball }), true);
  endRangePreview();
  assert.deepEqual(calls, [["rangeFor", "demoralize"], ["preview", true], ["end"]]);
  useGame({ api, off: ["rangePreviewShow"] });
  assert.equal(previewRange(token, { item: fireball }), false);
  useGame({ api: { registerAdapter() {} } });
  assert.equal(rangeOf(actor, { item: fireball }).label, "500 ft");
  assert.equal(previewRange(token, { item: fireball }), false);
});

test("the status picks the best target and explains the rest", () => {
  const range = { label: "30 ft" };
  const at = (distance, extra = {}) => ({ distance, inRange: distance <= 30, penalty: 0, needs: null, inReach: null, units: "ft", ...extra });
  assert.deepEqual(rangeStatus(range, [], tr), { label: "30 ft", out: false, penalty: "", note: "30 ft" });
  assert.equal(rangeStatus(range, [at(35)], tr).note, "30 ft · Out of range (35 ft away)");
  assert.equal(rangeStatus(range, [at(35)], tr).out, true);
  // One target in range is enough; with none, the nearest is named.
  assert.equal(rangeStatus(range, [at(35), at(20)], tr).out, false);
  assert.match(rangeStatus(range, [at(80), at(40)], tr).note, /40 ft away/);
  assert.equal(rangeStatus(range, [at(50, { needs: "Reach Spell" })], tr).note, "30 ft · Only with Reach Spell");
  assert.equal(rangeStatus(range, [at(50, { needs: "Reach Spell" })], tr).out, false);
  const thrown = rangeStatus(range, [at(15, { penalty: -2, inReach: false })], tr);
  assert.deepEqual([thrown.penalty, thrown.note], ["−2", "30 ft · −2 · Throw only"]);
  assert.equal(rangeStatus(null, [], tr), null);
});

test("a bare distance says it is a range; Range Finder's own words stay", () => {
  const words = (key) => ({ Range: "Range" })[key] ?? tr(key);
  assert.equal(rangeStatus({ label: "60/360 ft" }, [], words).note, "Range 60/360 ft");
  assert.equal(rangeStatus({ label: "Reach 5 ft" }, [], words).note, "Reach 5 ft");
  assert.equal(rangeStatus({ label: "60/360 ft" }, [], words).label, "60/360 ft", "the slot's own label stays short");
});

test("hover preview: waits, survives a redraw, ends on leaving", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = new EventTarget();
  const log = [];
  const sources = { a: { key: "a" }, a2: { key: "a" }, b: { key: "b" }, none: null };
  const stop = hoverPreview(root, (name) => sources[name], { show: (s) => log.push(`show ${s.key}`), end: () => log.push("end") });
  const over = (name) => {
    const event = new Event("pointerover");
    Object.defineProperty(event, "target", { value: name });
    root.dispatchEvent(event);
  };
  over("a");
  over("none");
  t.mock.timers.tick(1000);
  assert.deepEqual(log, [], "passing over shows nothing");
  over("a");
  t.mock.timers.tick(1000);
  // The dock redrew: a new button for the same thing is under the pointer.
  over("a2");
  t.mock.timers.tick(1000);
  assert.deepEqual(log, ["show a"]);
  over("b");
  t.mock.timers.tick(1000);
  root.dispatchEvent(new Event("pointerleave"));
  assert.deepEqual(log, ["show a", "end", "show b", "end"]);
  over("a");
  t.mock.timers.tick(1000);
  stop();
  assert.deepEqual(log.slice(4), ["show a", "end"]);
});

test("an aura stands around its user, so no target is too far for it", () => {
  const channel = { id: "ce", type: "action", system: { traits: { value: ["aura", "kineticist"] } } };
  const source = rangeSource({ items: new Map([["ce", channel]]) }, "itemAction", { id: "ce" });
  assert.equal(source.around, true);
  assert.equal(rangeSource(actor, "spell", { entry: "x", id: "fb" }).around, undefined);
});
