import assert from "node:assert/strict";
import test from "node:test";
import { answerTo, checksIn, disabling, dotTo, enough, followUp, noticeChecks, plainText, progressOf, reaches, withKept, worth } from "../scripts/domain/hazard.js";

test("a disable text's checks: skill, DC and the proficiency each asks for", () => {
  const html = "<p>@Check[thievery|dc:21|name:Disable Pillar|traits:action:disable-a-device] (trained) or @Check[religion|dc:19] (<strong>expert</strong>) to end it</p>";
  assert.deepEqual(checksIn(html), [
    { skill: "thievery", dc: 21, rank: 1, label: "Disable Pillar", traits: ["action:disable-a-device"] },
    { skill: "religion", dc: 19, rank: 2, label: "", traits: [] },
  ]);
});

test("the proficiency can be in the check's name, or not said", () => {
  assert.equal(checksIn("@Check[thievery|dc:37]{Thievery (master)}")[0].rank, 3);
  assert.equal(checksIn("@Check[thievery|dc:12] to remove the trapdoor (an expert's work)")[0].rank, 0);
});

test("older links, several skills, flat checks, doubles and a DC from a formula", () => {
  assert.deepEqual(checksIn("@Check[type:arcana|dc:20]").map((c) => [c.skill, c.dc]), [["arcana", 20]]);
  assert.deepEqual(checksIn("@Check[arcana,nature|dc:20]").map((c) => c.skill), ["arcana", "nature"]);
  assert.deepEqual(checksIn("@Check[flat|dc:11] @Check[arcana|dc:20] @Check[arcana|dc:20]").length, 1);
  assert.equal(checksIn("@Check[arcana|dc:resolve(@actor.level)]")[0].dc, null);
  assert.deepEqual(checksIn("<p>Survival DC 20 to rearrange the webbing.</p>"), []);
  assert.deepEqual(checksIn(null), []);
});

const needs = (html) => disabling(html).counts.map(({ key, need }) => [key, need]);

test("the successes it takes in all, however the text words it", () => {
  const with2 = (words) => `<p>@Check[nature|dc:15] (trained) or @Check[thievery|dc:18] to do it; ${words}</p>`;
  for (const [words, need] of [
    ["three successes are required to disable the trap", 3], ["four total successes are required", 4], ["two total success are required to disable the haunt", 2],
    ["Two successful checks are necessary to be safe.", 2], ["it requires three successful checks, in any combination", 3], ["2 successes required, or Dispel Magic", 2],
    ["(two successes from either skill disables the haunt)", 2], ["six successes (three successes per circle) are required", 6],
  ]) {
    assert.deepEqual(needs(with2(words)), [["all", need]], words);
    assert.deepEqual(disabling(with2(words)).checks.map(({ count }) => count), ["all", "all"]);
  }
});

test("numbers that aren't successes don't count", () => {
  for (const words of [
    "", "A single success disables the haunt.", "Each attempt requires two actions.", "The DC is increased by 4 on a success, or by 8 on a critical success.",
    "Every success disables one of the three nozzles.", "on a critical success, this stops it for 3 rounds", "on a critical success, the character can pinpoint two areas",
  ]) assert.deepEqual(needs(`@Check[thievery|dc:18] to do it. ${words}`), [["all", 1]], words);
  assert.deepEqual(needs("Survival DC 20."), [["all", 1]], "no check to roll, still something to count");
  assert.deepEqual(needs("<p></p>"), []);
});

test("a check with a number of its own has a count of its own", () => {
  assert.deepEqual(needs("@Check[performance|dc:30] (expert) to sing (requires four successes), @Check[thievery|dc:41] (requires 2 successes), or Dispel Magic (7th rank, counteract DC 31)"), [["performance-30", 4], ["thievery-41", 2]]);
  assert.deepEqual(needs("@Check[thievery|dc:21] (trained) twice on the pillar, or @Check[thievery|dc:19] (expert) once on the panel"), [["thievery-21", 2], ["thievery-19", 1]]);
  assert.deepEqual(needs("Two successful @Check[arcana|dc:21] or @Check[occultism|dc:21] checks, or @Check[thievery|dc:23] to remove it"), [["arcana-21", 2], ["thievery-23", 1]]);
  const { checks, counts } = disabling("@Check[arcana|dc:23] (trained) or @Check[nature|dc:23] (trained) to contest it (requires two successes)");
  assert.deepEqual(counts, [{ key: "arcana-23", need: 2 }]);
  assert.deepEqual(checks.map(({ count }) => count), ["arcana-23", "arcana-23"], "alternatives share it");
  assert.deepEqual(needs("@Check[arcana,nature|dc:15] three times"), [["arcana-15", 3]]);
});

test("the GM's own numbers win, and a count never leaves its dots", () => {
  const counts = [{ key: "all", need: 3 }];
  assert.deepEqual(withKept(counts, undefined), [{ key: "all", need: 3, have: 0 }]);
  assert.deepEqual(withKept(counts, { all: { have: 2 } }), [{ key: "all", need: 3, have: 2 }]);
  assert.deepEqual(withKept(counts, { all: { have: 9, need: 2 } }), [{ key: "all", need: 2, have: 2 }]);
  assert.deepEqual(withKept(counts, { all: { have: -1, need: 99 } }), [{ key: "all", need: 10, have: 0 }]);
  assert.equal(enough([{ have: 1, need: 2 }, { have: 1, need: 1 }]), true);
  assert.equal(enough([{ have: 1, need: 2 }]), false);
  assert.equal(enough([]), false);
});

test("a click fills up to the dot; on the last filled one it takes it back", () => {
  assert.equal(dotTo(0, 2), 3);
  assert.equal(dotTo(3, 2), 2);
  assert.equal(dotTo(3, 0), 1);
  assert.equal(dotTo(1, 0), 0);
});

test("noticing: the Stealth DC with its proficiency, then what the details add", () => {
  const found = noticeChecks({ dc: 26, details: "(expert) or @Check[perception|dc:31|traits:action:seek] (master) to notice the control panel" });
  assert.deepEqual(found.map((c) => [c.dc, c.rank]), [[26, 2], [31, 3]]);
  assert.deepEqual(noticeChecks({ dc: 23, details: "@Check[stealth|dc:23]" }).map((c) => c.skill), ["perception"], "its own Stealth isn't something to roll");
  assert.equal(noticeChecks({ dc: 18, details: "(or 0 if the trapdoor is disabled or broken)" })[0].rank, 0);
  assert.deepEqual(noticeChecks({ dc: null }), [], "not hidden");
});

test("a text as a plain line", () => {
  assert.equal(plainText("<p>It resets @Check[thievery|dc:5]{by hand}&nbsp;or @Check[arcana|dc:9].</p>"), "It resets by hand or arcana.");
});

test("an unknown proficiency is held against no one", () => {
  assert.equal(reaches(1, 2), false);
  assert.equal(reaches(2, 2), true);
  assert.equal(reaches(null, 4), true);
});

test("options that share a count show the same total; another part's don't count", () => {
  const options = [
    { instanceKey: "a:0", disableId: "x", have: 1, successesLeft: 2, pooledWith: ["y"] },
    { instanceKey: "a:0", disableId: "y", have: 0, successesLeft: 2, pooledWith: ["x"] },
    { instanceKey: "a:1", disableId: "y", have: 2, successesLeft: 1, pooledWith: ["x"] },
    { instanceKey: "b:0", disableId: "z", have: 1, successesLeft: 1 },
  ];
  assert.deepEqual(options.map((option) => progressOf(option, options)), [{ have: 1, need: 3 }, { have: 1, need: 3 }, { have: 2, need: 3 }, { have: 1, need: 2 }]);
});

const ask = { what: "disable", hero: "A", tag: "x", time: 10 };
const roll = (extra) => ({ time: 20, actor: "A", options: ["x"], total: 25, outcome: "success", ...extra });

test("an ask is answered by that character's roll with its tag, after it and before it was asked again", () => {
  assert.equal(answerTo(ask, [roll()]).total, 25);
  assert.equal(answerTo(ask, [roll({ time: 5 })]), null);
  assert.equal(answerTo(ask, [roll({ actor: "B" })]), null);
  assert.equal(answerTo(ask, [roll({ options: [] })]), null);
  assert.equal(answerTo(ask, [roll()], 15), null);
  assert.equal(answerTo(ask, [roll(), roll({ time: 21, total: 9 })]).total, 9, "a reroll replaces it");
});

test("what is left for the GM: reveal what was noticed, mark what was disabled, unless Hazarder counts it", () => {
  const good = roll();
  assert.equal(followUp({ what: "notice" }, good, { hidden: true }), "reveal");
  assert.equal(followUp({ what: "notice" }, good, { hidden: false }), null);
  assert.equal(followUp({ what: "disable" }, good), "disable");
  assert.equal(followUp({ what: "disable" }, good, { disabled: true }), null);
  assert.equal(followUp({ what: "disable" }, good, { counted: true }), null);
  assert.equal(followUp({ what: "notice" }, roll({ outcome: "failure" }), { hidden: true }), null);
  assert.equal(followUp({ what: "notice" }, null, { hidden: true }), null);
});

test("a success on a hazard that takes several is counted, once; the last one leaves Mark disabled", () => {
  const good = roll();
  const count = (have, need) => ({ count: { have, need } });
  assert.equal(followUp({ what: "disable" }, good, count(0, 3)), "count");
  assert.equal(followUp({ what: "disable", counted: true }, good, count(1, 3)), null);
  assert.equal(followUp({ what: "disable", counted: true }, good, count(3, 3)), "disable");
  assert.equal(followUp({ what: "disable" }, good, count(0, 1)), "disable");
  assert.equal(followUp({ what: "disable" }, good, { ...count(0, 3), disabled: true }), null);
  assert.equal(followUp({ what: "disable" }, roll({ outcome: "failure" }), count(0, 3)), null);
  assert.deepEqual(["criticalSuccess", "success", "failure"].map((outcome) => worth({ outcome })), [2, 1, 0]);
  assert.equal(worth(null), 0);
});
