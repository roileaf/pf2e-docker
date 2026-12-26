import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { XP_PRESETS, levelUps, xpPreview, xpUpdates } from "../scripts/domain/xp.js";

test("the presets are PF2e's own: encounters trivial to extreme, and accomplishments", () => {
  assert.deepEqual(XP_PRESETS, [
    ["encounter", [["trivial", 40], ["low", 60], ["moderate", 80], ["severe", 120], ["extreme", 160]]],
    ["accomplishment", [["minor", 10], ["accModerate", 30], ["major", 80]]],
  ]);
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

test("the popup in the dock's style: a row of amounts, each member with portrait, amount and new total, then the award", async () => {
  const { xpAwardHtml } = await import("../scripts/ui/xp-award.js");
  const tr = (key) => key;
  const ring = { ratio: 1, tone: "good" };
  const html = xpAwardHtml({ mode: "xp", encounter: 80, members: [
    { id: "a", name: "Dae", img: "d.webp", ring, xp: 720, max: 1000, level: 3, add: 40 },
    { id: "b", name: "Vera", img: "v.webp", ring, xp: 990, max: 1000, level: 3, add: 40 },
    { id: "c", name: "Rat", img: "r.webp", ring, xp: 340, max: 1000, level: 3, add: 0 },
  ] }, tr);
  assert.match(html, /<header>XP\.Title<b>XP\.Encounter 80<\/b><\/header>/, "what the encounter was worth, when it opened after one");
  assert.match(html, /<div class="docker-xp-group"><span class="docker-xp-group-name">XP\.encounter<\/span><div class="docker-xp-presets">(<button type="button"[^>]*data-xp-preset="\d+"[^>]*>\d+<\/button>){5}<\/div><div class="docker-xp-scale">(<span>XP\.(trivial|low|moderate|severe|extreme)<\/span>){5}<\/div><\/div>/, "encounters, a word under each amount");
  assert.match(html, /<span class="docker-xp-group-name">XP\.accomplishment<\/span><div class="docker-xp-presets">(<button type="button"[^>]*data-xp-preset="\d+"[^>]*>\d+<\/button>){3}<\/div>/, "then accomplishments");
  assert.equal(html.match(/docker-on/g)?.length, undefined, "40 is no preset now: none lit");
  const eighty = xpAwardHtml({ mode: "xp", members: [{ id: "a", name: "Dae", img: "d.webp", ring, xp: 0, max: 1000, level: 1, add: 80 }] }, tr);
  assert.equal(eighty.match(/class="docker-on"/g).length, 1, "80 is in both rows: only the first is lit");
  assert.match(eighty, /class="docker-on" data-xp-preset="80" data-xp-key="moderate"/);
  assert.match(xpAwardHtml({ mode: "xp", chosen: "major", members: [{ id: "a", name: "Dae", img: "d.webp", ring, xp: 0, max: 1000, level: 1, add: 80 }] }, tr), /class="docker-on" data-xp-preset="80" data-xp-key="major"/, "the one picked stays lit");
  assert.match(html, /class="docker-xp-row" data-xp-row="a"><span class="docker-face">[\s\S]*?<\/span><span class="docker-xp-name">Dae<\/span><input type="number" step="1" data-xp-id="a" value="40" aria-label="XP\.Amount: Dae"><small data-xp-note="a">→ 760<\/small>/);
  assert.match(html, /<small data-xp-note="b"><em class="docker-xp-tag">XP\.Level 4<\/em><\/small>/, "a level coming is a tag");
  assert.match(html, /<small data-xp-note="c">340<\/small>/, "nothing given: what they have");
  assert.match(html, /<footer><span data-xp-sum>XP\.Sum<\/span><button type="button" class="docker-xp-go" data-xp-award>XP\.Award<\/button><\/footer>/);
  assert.doesNotMatch(xpAwardHtml({ mode: "xp", members: [] }, tr), /XP\.Encounter/);
});

test("the sum line: how many get XP, and how much in all", async () => {
  const { xpSum } = await import("../scripts/ui/xp-award.js");
  const tr = (key) => ({ "XP.Sum": "{n} members · {xp} XP" })[key] ?? key;
  assert.equal(xpSum([{ add: 40 }, { add: 40 }, { add: 0 }], tr), "2 members · 80 XP");
});

test("the popup for milestones: a box per member, the level each goes to, and the level-up button", async () => {
  const { xpAwardHtml } = await import("../scripts/ui/xp-award.js");
  const ring = { ratio: 1, tone: "good" };
  const html = xpAwardHtml({ mode: "milestone", members: [{ id: "a", name: "Dae", img: "d.webp", ring, level: 3, picked: true }, { id: "b", name: "Max", img: "m.webp", ring, level: 20, picked: false }] }, (key) => key);
  assert.doesNotMatch(html, /data-xp-preset/);
  assert.match(html, /<input type="checkbox" data-xp-pick="a" checked>/);
  assert.match(html, /<input type="checkbox" data-xp-pick="b" disabled>/, "no level past 20");
  assert.match(html, /<em class="docker-xp-tag">XP\.Level 3 → 4<\/em>/);
  assert.match(html, /data-xp-award>XP\.LevelUpAll</);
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
  assert.equal(awardOnCombatEnd({ ...base, encounterXp: null }), 80, "no rating: a moderate encounter");
  assert.equal(awardOnCombatEnd({ ...base, wanted: false }), null);
  assert.equal(awardOnCombatEnd({ ...base, gm: false }), null);
  assert.equal(awardOnCombatEnd({ ...base, started: false }), null, "a fight that never began earns nothing");
  assert.equal(awardOnCombatEnd({ ...base, mode: "milestone" }), null, "milestones level up when the GM says");
});

test("the GM's strip takes three rows, the checks, the saves, then the DC and XP, so it is no wider than the frames", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
  const { partyHtml } = await import("../scripts/ui/party.js");
  const ed = [{ id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: null }];
  assert.match(partyHtml(ed, (key) => key, { checks: true }), /data-check-menu[^>]*>[\s\S]*?<\/button>\s*<span class="docker-pc-row"><\/span>\s*<button type="button" class="docker-pc-save" data-check="fortitude"[^>]*Fortitude[^>]*>FortitudeShort<\/button><button type="button" class="docker-pc-save" data-check="reflex"[^>]*Reflex[^>]*>ReflexShort<\/button><button type="button" class="docker-pc-save" data-check="will"[^>]*>Will<\/button><button type="button" class="docker-pc-rest" data-party-break[^>]*><i class="fa-solid fa-campground"><\/i><\/button><button type="button" class="docker-pc-rest docker-pc-explore" data-party-explore[^>]*><i class="fa-solid fa-compass"><\/i><\/button>\s*<span class="docker-pc-row"><\/span>\s*<input type="number" class="docker-pc-dc"/);
});

test("a hero point to everyone, or one taken back: no one past their limit or below none", async () => {
  const { heroChanges } = await import("../scripts/domain/xp.js");
  const points = [{ id: "a", value: 1, max: 3 }, { id: "b", value: 3, max: 3 }, { id: "c", value: 0, max: 3 }];
  assert.deepEqual(heroChanges(points, 1), [{ id: "a", value: 2 }, { id: "c", value: 1 }]);
  assert.deepEqual(heroChanges(points, -1), [{ id: "a", value: 0 }, { id: "b", value: 2 }]);
});

test("the strip's bottom row: DC, its level, then hero points, rest and XP", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
  const { partyHtml } = await import("../scripts/ui/party.js");
  const ed = [{ id: "1", name: "Ed", img: "e.webp", onScene: true, active: false, conditions: [], health: null, stats: null }];
  const html = partyHtml(ed, (key) => key, { checks: true });
  assert.match(html, /data-dc-menu[\s\S]*?<button type="button" class="docker-pc-hero" data-party-hero data-tooltip="[^"]*HeroAll[^"]*"[^>]*><i class="fa-solid fa-hand-sparkles"><\/i><\/button>\s*<button type="button" class="docker-pc-rest" data-party-rest data-tooltip="[^"]*RestAll[^"]*"[^>]*><i class="fa-solid fa-bed"><\/i><\/button>\s*<button type="button" class="docker-pc-xp"/);
});

test("XP given is told in the chat, each member with what they got", async () => {
  const { xpChatHtml } = await import("../scripts/ui/xp-award.js");
  const html = xpChatHtml("XP awarded", [{ name: "Ed <b>", img: "ed.webp", text: "+80 XP" }]);
  assert.match(html, /<header><i class="fa-solid fa-star"><\/i> <b>XP awarded<\/b><\/header><ul class="docker-xp-list">/);
  assert.match(html, /<li><img src="ed\.webp" alt=""><span>Ed &lt;b&gt;<\/span><b>\+80 XP<\/b><\/li>/);
});

test("awarding posts the card to the chat instead of a note only the GM sees", () => {
  const src = readFileSync(new URL("../scripts/ui/xp-award.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /notifications/);
  assert.match(src, /ChatMessage\.create\(\{ content: xpChatHtml/);
});
