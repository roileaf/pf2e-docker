// Control groups: tokens saved under a number per scene, shown as chips above the dock.
import test from "node:test";
import assert from "node:assert/strict";
import { groupChips, groupName, groupsOn, nextInGroup, saveGroup } from "../scripts/domain/groups.js";

const tr = (key, data) => `${key}${data ? ` ${JSON.stringify(data)}` : ""}`;

test("groups are kept per scene; saving none takes the group away, a rename keeps its tokens", () => {
  let flag = saveGroup(undefined, "s1", "1", ["a", "b", "a"]);
  flag = saveGroup(flag, "s2", "1", ["x"]);
  assert.deepEqual(groupsOn(flag, "s1"), { 1: { ids: ["a", "b"], name: "" } });
  assert.deepEqual(groupsOn(flag, "s2"), { 1: { ids: ["x"], name: "" } });
  flag = saveGroup(flag, "s1", "1", ["a", "b"], "Vanguard");
  flag = saveGroup(flag, "s1", "1", ["c"]);
  assert.deepEqual(groupsOn(flag, "s1")["1"], { ids: ["c"], name: "Vanguard" }, "new tokens keep the name");
  flag = saveGroup(flag, "s1", "1", []);
  assert.deepEqual(groupsOn(flag, "s1"), {});
  assert.deepEqual(groupsOn(flag, "s2"), { 1: { ids: ["x"], name: "" } }, "other scenes untouched");
});

test("a group is called by its own name, the name its creatures share, the one creature's, or its number", () => {
  assert.equal(groupName({ name: "Pets" }, ["Choco", "Ember"], "4", tr), "Pets");
  assert.equal(groupName({}, ["Wolf 1", "Wolf 2", "Wolf"], "2", tr), "Wolf ×3");
  assert.equal(groupName({}, ["Choco Mouse"], "4", tr), "Choco Mouse");
  assert.equal(groupName({}, ["Goblin Boss", "Goblin Archer"], "3", tr), 'Group {"n":"3"}');
});

test("tapping a group again walks through its creatures", () => {
  assert.equal(nextInGroup(["a", "b", "c"], "a"), "b");
  assert.equal(nextInGroup(["a", "b", "c"], "c"), "a");
  assert.equal(nextInGroup(["a", "b"], "zzz"), "a", "from outside the group: the first");
  assert.equal(nextInGroup([], "a"), null);
});

test("chips: only groups with tokens here, in key order, with their health, whether selected, and which one the dock shows", () => {
  const groups = { 0: { ids: ["p"] }, 2: { ids: ["w1", "w2", "gone"] }, 1: { ids: ["a", "b"] }, 5: { ids: ["gone"] } };
  const tokens = new Map([
    ["a", { name: "Ezren", ring: { ratio: 1, tone: "good" }, controlled: false }],
    ["b", { name: "Kyra", ring: { ratio: 0.5, tone: "hurt" }, controlled: false }],
    ["w1", { name: "Wolf 1", ring: { ratio: 0.2, tone: "bad" }, controlled: true }],
    ["w2", { name: "Wolf 2", ring: { ratio: 0.6, tone: "hurt" }, controlled: true }],
    ["p", { name: "Choco", ring: null, controlled: false }],
  ]);
  const chips = groupChips(groups, tokens, { shown: "w2", tr });
  assert.deepEqual(chips.map((c) => c.n), ["1", "2", "0"], "1 to 9 then 0; empty groups left out");
  assert.deepEqual(chips[1], { n: "2", name: "Wolf ×2", count: 2, ratio: 0.4, tone: "bad", on: true, place: 2 });
  assert.equal(chips[0].on, false);
  assert.equal(chips[0].place, null);
  assert.equal(chips[2].ratio, null, "no health to show");
});

test("the chips: key, name, which one the dock shows or how many, and a health line", async () => {
  const { groupsRow } = await import("../scripts/ui/dock-view.js");
  assert.equal(groupsRow([]), "");
  const html = groupsRow([
    { n: "2", name: "Wolf ×3", count: 3, ratio: 0.4, tone: "bad", on: true, place: 2, hint: "Alt + Shift + 2" },
    { n: "3", name: "Group 3", count: 4, ratio: null, tone: "good", on: false, place: null, hint: "" },
    { n: "4", name: "<Pets>", count: 3, ratio: 1, tone: "good", on: false, place: null, hint: "" },
  ]);
  assert.match(html, /^<div class="docker-cgroups">/);
  assert.match(html, /class="docker-cgroup docker-on" data-action="pickGroup" data-group="2" aria-pressed="true"[^>]*><b>2<\/b><span>Wolf ×3<\/span><small>2\/3<\/small><i class="docker-cgroup-hp docker-tone-text-bad" style="--hp:40%"><\/i>/);
  assert.match(html, /<span>Group 3<\/span><small>×4<\/small><\/button>/, "a count where the name doesn't give one; no line without health");
  assert.match(html, /<span>&lt;Pets&gt;<\/span>/);
});
