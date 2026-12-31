// Several Strikes in one activity: what they are made with, their penalties, what they count as, and what is one lot of damage.
import test from "node:test";
import assert from "node:assert/strict";
import { PAIRS, asType, countsAsAttack, damageLots, dryAt, fillWays, lotOf, mapOf, optionsOf, sharedFlavor, sumOf, waysFor, withMore, withoutPrecision } from "../scripts/domain/paired.js";

const way = (id, data = {}) => ({ key: id, id, ranged: false, thrown: false, unarmed: false, fist: false, traits: [], group: "sword", base: id, hands: 1, reload: null, ...data });
const claw = way("claw", { unarmed: true, traits: ["agile", "unarmed"] });
const fist = way("fist", { unarmed: true, fist: true, traits: ["agile", "unarmed"] });
const long = way("longsword");
const short = way("shortsword", { traits: ["agile", "finesse"] });
const bow = way("bow", { ranged: true, group: "bow", reload: "0", hands: 2 });
const pistol = way("pistol", { ranged: true, group: "firearm", reload: "1" });
const pepperbox = way("pepperbox", { ranged: true, group: "firearm", reload: "1" });
const kama = way("kama", { traits: ["agile", "monk"] });
const names = (ways) => ways?.map(({ id }) => id) ?? null;
const fill = (slug, ways, picked = [], can = {}) => names(fillWays(PAIRS[slug], picked, () => ways, can));

test("Flurry of Blows is made with unarmed attacks, and with a monk's weapons where a feat says so", () => {
  const ways = [claw, fist, kama, long, bow];
  const pool = (can) => names(waysFor(PAIRS["flurry-of-blows"], 0, ways, { can }));
  assert.deepEqual(pool({}), ["claw", "fist"]);
  assert.deepEqual(pool({ monastic: true }), ["claw", "fist", "kama"]);
  assert.deepEqual(pool({ archer: true }), ["claw", "fist", "bow"]);
  assert.deepEqual(fill("flurry-of-blows", ways, ["fist", "claw"]), ["fist", "claw"]);
  assert.deepEqual(fill("flurry-of-blows", ways, ["fist"]), ["fist", "fist"], "the second starts as the first");
});

test("two weapons are two weapons, the agile one second", () => {
  assert.deepEqual(fill("double-slice", [short, long, fist]), ["longsword", "shortsword"]);
  assert.deepEqual(fill("double-slice", [short, long], ["shortsword"]), ["shortsword", "longsword"], "unless picked otherwise");
  assert.equal(fill("double-slice", [long, fist]), null, "one weapon isn't enough");
  assert.equal(fill("paired-shots", [pistol, long]), null);
  assert.deepEqual(fill("paired-shots", [pistol, pepperbox]), ["pistol", "pepperbox"]);
  assert.deepEqual(fill("overwhelming-combination", [fist, long]), ["fist", "longsword"]);
  assert.deepEqual(fill("overwhelming-combination", [fist, long], ["longsword"]), ["longsword", "fist"]);
  assert.equal(fill("two-weapon-fusillade", [long, short]), null, "one has to be a gun");
  assert.deepEqual(fill("two-weapon-fusillade", [long, short, pistol], ["longsword"]), ["longsword", "pistol"]);
  assert.deepEqual(fill("impossible-flurry", [long, short]), ["longsword", "shortsword", "longsword", "shortsword", "longsword", "shortsword"]);
  assert.deepEqual(fill("hunted-shot", [long, bow]), ["bow", "bow"]);
});

test("the penalty of each Strike", () => {
  const maps = (slug, before) => PAIRS[slug].strikes.map((_, n) => mapOf(PAIRS[slug], n, before));
  assert.deepEqual(maps("flurry-of-blows", 0), [0, 1]);
  assert.deepEqual(maps("flurry-of-blows", 1), [1, 2]);
  assert.deepEqual(maps("flurry-of-blows", 3), [2, 2]);
  assert.deepEqual(maps("double-slice", 0), [0, 0]);
  assert.deepEqual(maps("double-slice", 1), [1, 1]);
  assert.deepEqual(maps("triangle-shot", 0), [0, 0, 0]);
  assert.deepEqual(maps("impossible-flurry", 0), [1, 1, 2, 2, 2, 2]);
  assert.deepEqual(maps("haft-beatdown", 0), [0, 0, 2, 2]);
  assert.deepEqual(maps("time-dilation-cascade", 0), [0, 1, 2, 2, 2, 2]);
  assert.deepEqual(maps("duo-dragon-kick", 1), [1, 0], "the construct has a count of its own");
});

test("what they count as", () => {
  const made = (slug) => PAIRS[slug].strikes.filter((_, n) => countsAsAttack(PAIRS[slug], n)).length;
  assert.deepEqual(["flurry-of-blows", "double-slice", "triangle-shot", "bullet-split", "quick-reversal", "impossible-flurry"].map(made), [2, 2, 2, 1, 1, 6]);
});

test("the options and changes of a Strike", () => {
  const slice = PAIRS["double-slice"];
  assert.deepEqual(optionsOf(slice, 0, long), { options: [], change: 0 });
  assert.deepEqual(optionsOf(slice, 1, long), { options: ["double-slice-second"], change: -2 });
  assert.deepEqual(optionsOf(slice, 1, short), { options: ["double-slice-second"], change: 0 });
  assert.deepEqual(optionsOf(PAIRS["recharging-flurry"], 1, long, { map: 1, fresh: true }), { options: ["recharging-flurry-reduced-map"], change: 1 });
  assert.deepEqual(optionsOf(PAIRS["recharging-flurry"], 1, long, { map: 1 }), { options: [], change: 0 });
  const triple = withMore(PAIRS["double-shot"]);
  assert.equal(triple.strikes.length, 3);
  assert.deepEqual(optionsOf(triple, 2, bow), { options: ["double-shot", "triple-shot"], change: -4 });
});

test("only hits on one creature are rolled together, and only where the feat says so", () => {
  const hits = [{ n: 0, target: "a" }, { n: 1, target: "b" }, { n: 2, target: "a" }];
  assert.deepEqual(damageLots(PAIRS["time-dilation-cascade"], hits), [[0, 2], [1]]);
  assert.deepEqual(damageLots(PAIRS["twin-feint"], hits), [[0], [1], [2]]);
});

const TYPES = new Set(["slashing", "piercing", "fire", "bleed"]);
const die = (n, flavor) => ({ class: "Die", options: flavor ? { flavor } : {}, results: [{ result: n, active: true }] });

test("damage of a kind is one lot; persistent damage stays apart", () => {
  const lot = (flavor) => lotOf({ options: { flavor } }, TYPES);
  assert.deepEqual([lot("slashing"), lot("silver,slashing"), lot("persistent,bleed"), lot("")], ["slashing", "slashing", null, "untyped"]);
  assert.equal(sharedFlavor([{ options: { flavor: "slashing" } }, { options: { flavor: "slashing,silver" } }]), "slashing,silver");
});

test("precision damage can be left out, from a critical hit too", () => {
  const sum = sumOf([die(5), die(3, "precision")]);
  assert.deepEqual(withoutPrecision({ class: "Grouping", options: { flavor: "slashing" }, term: sum }).term, die(5));
  const crit = { class: "ArithmeticExpression", operator: "*", options: {}, operands: [{ class: "NumericTerm", options: {}, number: 2 }, { class: "Grouping", options: {}, term: sum }] };
  assert.deepEqual(withoutPrecision(crit).operands[1].term, die(5));
  assert.equal(withoutPrecision(die(3, "precision")), null);
  assert.deepEqual(withoutPrecision(die(4, "slashing")), die(4, "slashing"));
});

test("a shot off the thrown weapon is of its kind", () => {
  const shot = { class: "DamageInstance", options: { flavor: "piercing,silver" }, terms: [die(6, "piercing")] };
  const changed = asType(shot, "slashing", TYPES);
  assert.equal(changed.options.flavor, "slashing,silver");
  assert.equal(changed.terms[0].options.flavor, "slashing");
  const bleeds = { options: { flavor: "persistent,bleed" }, terms: [] };
  assert.equal(asType(bleeds, "slashing", TYPES), bleeds);
});

test("a Strike without ammunition is known before the actions are spent", () => {
  const shot = (n, stack, left, uses = 1) => ({ n, uses, stack, left });
  assert.equal(dryAt(PAIRS["hunted-shot"], [shot(0, "arrows", 2), shot(1, "arrows", 2)]), null);
  assert.equal(dryAt(PAIRS["hunted-shot"], [shot(0, "arrows", 1), shot(1, "arrows", 1)]), 1);
  assert.equal(dryAt(PAIRS["paired-shots"], [shot(0, "a", 1), shot(1, "b", 1)]), null, "each has its own");
  assert.equal(dryAt(PAIRS["bullet-split"], [shot(0, "bullet", 1), shot(1, "bullet", 1)]), null, "one bullet, split");
  assert.equal(dryAt(PAIRS["double-slice"], [shot(0, "x", 0, 0), shot(1, "y", 0, 0)]), null, "blades need none");
});
