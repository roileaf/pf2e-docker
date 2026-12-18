import { test } from "node:test";
import assert from "node:assert/strict";
import { battleStatus, conditionShift, featsAtWork, levelDc, shortLeft, treatableConditions, assuranceTotal, dcTiers, degreeOf, healerSkills, immunityName, maxTargets, odds, treatment } from "../scripts/domain/medicine.js";

const set = (...slugs) => new Set(slugs);
const tier = (rank) => dcTiers()[rank - 1];

test("the DCs, and lower ones without level", () => {
  assert.deepEqual(dcTiers().map((t) => [t.dc, t.bonus]), [[15, 0], [20, 10], [30, 30], [40, 50]]);
  assert.deepEqual(dcTiers(true).map((t) => t.dc), [15, 20, 25, 30]);
});

test("the skills a healer can treat with", () => {
  assert.deepEqual(healerSkills({ medicine: 2 }, set("assurance:medicine")), [{ slug: "medicine", rank: 2, assurance: true }]);
  assert.deepEqual(healerSkills({ medicine: 0 }), [], "untrained can't");
  assert.deepEqual(healerSkills({ medicine: 0 }, set("clever-improviser")).map((s) => [s.slug, s.rank]), [["medicine", 1]]);
  assert.deepEqual(healerSkills({ medicine: 1, crafting: 3, nature: 0 }, set("chirurgeon", "natural-medicine")).map((s) => [s.slug, s.rank]), [["medicine", 1], ["crafting", 3], ["nature", 1]]);
});

test("a plain Treat Wounds, and each tier's healing", () => {
  const t = treatment({ tier: tier(1) });
  assert.deepEqual([t.dc, t.heal.success, t.heal.crit, t.critFail, t.risky, t.immunity, t.oneBetter], [15, "2d8", "4d8", "1d8", null, null, false]);
  assert.equal(treatment({ tier: tier(3), dcMod: 2 }).dc, 32);
  assert.equal(treatment({ tier: tier(4) }).heal.success, "2d8 + 50");
});

test("Medic Dedication and Robust Health don't stack; Godless Healing does", () => {
  const medic = { tier: tier(3), feats: set("medic-dedication") };
  assert.equal(treatment(medic).bonus, 40);
  assert.equal(treatment({ ...medic, target: { level: 12, feats: set("robust-health") } }).bonus, 42);
  assert.equal(treatment({ ...medic, target: { level: 3, feats: set("robust-health", "godless-healing") } }).bonus, 45);
});

test("Risky Surgery and Mortal Healing: 4d8 on a success, one step better; not for Battle Medicine", () => {
  const risky = treatment({ tier: tier(1), feats: set("risky-surgery"), risky: true });
  assert.deepEqual([risky.heal.success, risky.risky, risky.oneBetter], ["4d8", "1d8", true]);
  const mortal = treatment({ tier: tier(1), feats: set("mortal-healing"), mortal: true });
  assert.deepEqual([mortal.heal.success, mortal.risky, mortal.oneBetter], ["4d8", null, true]);
  const battle = treatment({ battle: true, tier: tier(1), feats: set("risky-surgery", "mortal-healing"), risky: true, mortal: true });
  assert.deepEqual([battle.heal.success, battle.risky, battle.oneBetter], ["2d8", null, false]);
  assert.equal(treatment({ tier: tier(1), risky: true }).risky, null, "only with the feat");
});

test("Magic Hands: d10s and the level, for Treat Wounds; Forensic Medicine adds the level to Battle Medicine", () => {
  const hands = treatment({ tier: tier(2), feats: set("magic-hands"), level: 7 });
  assert.deepEqual([hands.heal.success, hands.heal.crit], ["2d10 + 17", "4d10 + 17"]);
  assert.equal(treatment({ battle: true, tier: tier(2), feats: set("magic-hands"), level: 7 }).heal.success, "2d8 + 10");
  assert.equal(treatment({ battle: true, tier: tier(1), feats: set("forensic-medicine-methodology"), level: 5 }).bonus, 5);
});

test("how long the target is immune", () => {
  assert.equal(treatment({ tier: tier(1) }).immunity, null, "the effect's own");
  assert.deepEqual(treatment({ battle: true, tier: tier(1), target: { feats: set("godless-healing") } }).immunity, { value: 1, unit: "hours" });
  assert.deepEqual(treatment({ tier: tier(1), feats: set("continual-recovery") }).immunity, { value: 10, unit: "minutes" });
  assert.deepEqual(treatment({ battle: true, tier: tier(1), baton: true }).immunity, { value: 60, unit: "minutes" });
  assert.equal(immunityName(true, "Kyra"), "Battle Medicine by Kyra");
  assert.equal(immunityName(false, "Kyra"), "Treat Wounds");
});

test("Ward Medic treats more at once, never with Battle Medicine", () => {
  assert.deepEqual([1, 2, 3, 4].map((r) => maxTargets(false, set("ward-medic"), r)), [1, 2, 4, 8]);
  assert.equal(maxTargets(true, set("ward-medic"), 4), 1);
  assert.equal(maxTargets(false, set(), 4), 1);
});

test("degrees of success and the odds of each", () => {
  assert.equal(degreeOf(25, 15), 3);
  assert.equal(degreeOf(15, 15), 2);
  assert.equal(degreeOf(14, 15, 20), 2, "a natural 20 is one better");
  assert.equal(degreeOf(16, 15, 1), 1, "a natural 1 is one worse");
  assert.equal(degreeOf(15, 15, null, true), 3, "one degree better");
  const chances = odds(10, 20);
  assert.equal(chances.reduce((a, b) => a + b), 100);
  assert.deepEqual(chances, [5, 40, 50, 5]);
  assert.equal(assuranceTotal(6), 16);
});

test("Battle Medicine card: the target, and who is immune", () => {
  const p = (name, immune = null, targeted = false) => ({ name, immune, targeted });
  const none = battleStatus([p("A"), p("B")]);
  assert.deepEqual(none, { target: null, immune: [], medic: false });
  const s = battleStatus([p("A", { left: 7200 }, true), p("B", { left: 600 }), p("C")]);
  assert.deepEqual(s.target, { name: "A", immune: true, left: 7200, can: false });
  assert.deepEqual(s.immune.map((x) => x.name), ["B", "A"]);
  assert.equal(battleStatus([p("A", { left: 60 }, true)], true).target.can, true);
  assert.equal(battleStatus([p("A", null, true), p("B", null, true)]).target, null);
  assert.deepEqual(shortLeft(3000), { unit: "min", n: 50 });
  assert.deepEqual(shortLeft(5000), { unit: "h", n: 2 });
});

test("the medicine window names the feats at work", () => {
  const keys = (o) => featsAtWork(o).map((f) => f.key);
  const feats = new Set(["medic-dedication", "ward-medic", "continual-recovery", "risky-surgery"]);
  const expert = { rank: 2 };
  assert.deepEqual(keys({ feats, rank: 3, tier: expert }), ["FeatMedicHp", "FeatWard", "FeatContinual"]);
  assert.deepEqual(featsAtWork({ feats, rank: 3, tier: expert })[1].data, { n: 4 });
  assert.deepEqual(keys({ battle: true, feats, tier: { rank: 1 }, medicFree: true }), ["FeatMedicNone", "FeatMedicAgain"]);
  const patient = { name: "Valeros", level: 7, feats: new Set(["robust-health"]) };
  assert.deepEqual(featsAtWork({ patient }), [{ slug: "robust-health", key: "FeatRobust", data: { name: "Valeros", n: 7 } }]);
});

test("Treat Condition: what it reduces, the DC of a source, and what each degree does", () => {
  assert.deepEqual(treatableConditions(), ["clumsy", "enfeebled", "sickened"]);
  assert.deepEqual(treatableConditions(new Set(["holistic-care"])).slice(3), ["frightened", "stupefied", "stunned"]);
  assert.equal(levelDc(0), 14);
  assert.equal(levelDc(5), 20);
  assert.equal(levelDc(-1), 13);
  assert.deepEqual([0, 1, 2, 3].map(conditionShift), [1, 0, -1, -2]);
});
