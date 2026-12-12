import assert from "node:assert/strict";
import { test } from "node:test";
import { XP_PRESETS, levelUps, xpPreview, xpUpdates } from "../scripts/domain/xp.js";

test("the presets the GM can pick from, trivial to extreme", () => {
  assert.deepEqual(XP_PRESETS, [["trivial", 10], ["low", 20], ["moderate", 40], ["severe", 80], ["extreme", 120]]);
});

test("a member's XP after the award, and whether that is a level", () => {
  assert.deepEqual(xpPreview(720, 1000, 40), { value: 760, up: false });
  assert.deepEqual(xpPreview(970, 1000, 40), { value: 1010, up: true });
  assert.deepEqual(xpPreview(30, 1000, -80), { value: 0, up: false }, "never below none");
});

test("only the members who get something are written", () => {
  const rows = [{ id: "a", xp: 720, add: 40 }, { id: "b", xp: 690, add: 0 }, { id: "c", xp: 10, add: Number.NaN }];
  assert.deepEqual(xpUpdates(rows), [{ id: "a", value: 760 }]);
});

test("milestone: each ticked member goes up a level, none past 20", () => {
  const rows = [{ id: "a", level: 3, picked: true }, { id: "b", level: 3, picked: false }, { id: "c", level: 20, picked: true }];
  assert.deepEqual(levelUps(rows), [{ id: "a", level: 4 }]);
});

test("the popup: presets, an Everyone box, a row per member with what they will have, and the award button", async () => {
  const { xpAwardHtml } = await import("../scripts/ui/xp-award.js");
  const tr = (key) => key;
  const html = xpAwardHtml({ mode: "xp", members: [{ id: "a", name: "Dae", xp: 720, max: 1000, level: 3, add: 40 }, { id: "b", name: "Vera", xp: 990, max: 1000, level: 3, add: 40 }] }, tr);
  assert.equal(html.match(/data-xp-preset="/g).length, 5);
  assert.match(html, /data-xp-preset="40"[^>]*>XP\.moderate <b>40<\/b>/);
  assert.match(html, /class="docker-xp-all"[^>]*value="40"/);
  assert.match(html, /data-xp-id="a"[^>]*value="40"/);
  assert.match(html, /<small data-xp-note="b" class="docker-xp-up">1030 · XP\.LevelUp<\/small>/, "a level coming is flagged");
  assert.match(html, /data-xp-award[^>]*>XP\.Award 80</);
});

test("the popup for milestones: a box per member, and the level-up button", async () => {
  const { xpAwardHtml } = await import("../scripts/ui/xp-award.js");
  const html = xpAwardHtml({ mode: "milestone", members: [{ id: "a", name: "Dae", level: 3, picked: true }, { id: "b", name: "Max", level: 20, picked: false }] }, (key) => key);
  assert.doesNotMatch(html, /data-xp-preset/);
  assert.match(html, /<input type="checkbox" data-xp-pick="a" checked>/);
  assert.match(html, /<input type="checkbox" data-xp-pick="b" disabled>/, "no level past 20");
  assert.match(html, /3 → 4/);
  assert.match(html, /data-xp-award[^>]*>XP\.LevelUpAll</);
});

test("the GM's strip gets the XP button, or Level up with milestones", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
  const { partyHtml } = await import("../scripts/ui/party.js");
  const tr = (key) => key;
  const ed = [{ id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: null }];
  assert.match(partyHtml(ed, tr, { checks: true, xp: "xp" }), /<button type="button" class="docker-pc-xp" data-xp-award-open>[^<]*<i class="fa-solid fa-star"><\/i>XP\.Short<\/button>/);
  assert.match(partyHtml(ed, tr, { checks: true, xp: "milestone" }), /data-xp-award-open><i class="fa-solid fa-angles-up"><\/i>XP\.LevelUpShort</);
  assert.doesNotMatch(partyHtml(ed, tr, { checks: false, xp: "xp" }), /data-xp-award-open/, "players never see it");
});

test("when a fight ends, the award opens for the GM who asked for it, filled with the encounter's XP", async () => {
  const { awardOnCombatEnd } = await import("../scripts/domain/xp.js");
  const base = { wanted: true, gm: true, mode: "xp", started: true, encounterXp: 80 };
  assert.equal(awardOnCombatEnd(base), 80);
  assert.equal(awardOnCombatEnd({ ...base, encounterXp: null }), 40, "no rating: the moderate award");
  assert.equal(awardOnCombatEnd({ ...base, wanted: false }), null);
  assert.equal(awardOnCombatEnd({ ...base, gm: false }), null);
  assert.equal(awardOnCombatEnd({ ...base, started: false }), null, "a fight that never began earns nothing");
  assert.equal(awardOnCombatEnd({ ...base, mode: "milestone" }), null, "milestones level up when the GM says");
});
