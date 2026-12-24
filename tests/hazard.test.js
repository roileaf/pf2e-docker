import assert from "node:assert/strict";
import test from "node:test";
import { answerTo, checksIn, followUp, noticeChecks, plainText, progressOf, reaches } from "../scripts/domain/hazard.js";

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
