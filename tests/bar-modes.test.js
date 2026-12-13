// Each mode has a bar of its own, five pages each: exploring, fighting and downtime. A change of mode brings up its bar.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: { ForcedDeletion: class {}, ForcedReplacement: { create: (x) => x } } } };
globalThis.game ??= { i18n: { localize: (key) => key } };
const { barMode, barPages, canUndoBar, followMode, intoFight, readSlots, showPage, viewMode, viewedMode, writeSlots } = await import("../scripts/ui/hotbar.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");

/** An actor that keeps its flags, as Foundry would. */
const actorWith = (flags = {}) => ({
  isOwner: true,
  getFlag: (_scope, key) => flags[key],
  update: async (change) => {
    for (const [key, slots] of Object.entries(change.flags["pf2e-docker"])) {
      flags[key] = { ...flags[key] };
      for (const [i, slot] of Object.entries(slots)) {
        if (slot?.constructor?.name === "ForcedDeletion") delete flags[key][i];
        else flags[key][i] = slot;
      }
    }
  },
});

test("how the bar's change is shown: another mode pops in, another page slides from its side", async () => {
  const { barTurn } = await import("../scripts/ui/hotbar.js");
  const at = (mode, page, count = 3) => ({ mode, page, count });
  assert.equal(barTurn(null, at("explore", 0)), null, "the first drawing isn't a change");
  assert.equal(barTurn(at("explore", 0), at("explore", 0)), null);
  assert.equal(barTurn(at("explore", 0), at("combat", 0)), "mode");
  assert.equal(barTurn(at("explore", 0), at("explore", 1)), "next");
  assert.equal(barTurn(at("explore", 2), at("explore", 0)), "next", "round from the last to the first");
  assert.equal(barTurn(at("explore", 1), at("explore", 0)), "back");
  assert.equal(barTurn(at("explore", 0), at("explore", 2)), "back", "round from the first to the last");
});

test("the mode the bar follows: fighting, or exploring, which is downtime while the GM says so", () => {
  assert.equal(barMode("explore", false), "explore");
  assert.equal(barMode("explore", true), "downtime");
  for (const moment of ["turn", "wait", "init", "dying"]) assert.equal(barMode(moment, true), "combat", moment);
});

test("a mode's bar starts as the exploring one and is its own from its first change", async () => {
  const actor = actorWith({ hotbar: { 0: { action: "seek" }, 10: { action: "search" } } });
  followMode(actor, "combat");
  assert.equal(viewedMode(actor), "combat");
  assert.equal(readSlots(actor)[0].action, "seek", "nothing arranged for fighting yet");
  await writeSlots(actor, { 0: { action: "strikeAny" } });
  assert.equal(readSlots(actor)[0].action, "strikeAny");
  assert.equal(readSlots(actor)[10].action, "search", "the rest was copied over");
  assert.ok(canUndoBar(actor));
  followMode(actor, "explore");
  assert.equal(readSlots(actor)[0].action, "seek", "the exploring bar is as it was");
  assert.equal(canUndoBar(actor), false, "undo belongs to the bar it changed");
});

test("a change to the exploring bar stays there: the modes nobody arranged keep what they showed", async () => {
  const flags = { hotbar: { 0: { action: "strikeAny" }, 1: { action: "seek" } } };
  const actor = actorWith(flags);
  followMode(actor, "explore");
  await writeSlots(actor, { 2: { action: "refocus" } });
  assert.equal(readSlots(actor)[2].action, "refocus");
  followMode(actor, "combat");
  assert.equal(readSlots(actor)[2], null, "fighting doesn't get the new slot");
  assert.equal(readSlots(actor)[0].action, "strikeAny", "and keeps what it showed before");
  viewMode(actor, "downtime");
  assert.equal(readSlots(actor)[2], null, "nor does downtime");
  // A mode already arranged is left alone.
  followMode(actor, "explore");
  flags.hotbarCombat = { 0: { action: "trip" } };
  await writeSlots(actor, { 3: { action: "hide" } });
  assert.deepEqual(flags.hotbarCombat, { 0: { action: "trip" } });
});

test("in a fight the other bars can still be looked at: no tab is locked", () => {
  const t = (key) => key;
  const base = { name: "A", hp: { value: 1, max: 1 }, strikes: [], actions: [], skills: [], spells: [], saves: [], conditions: [], hotbar: Array(10).fill(null), pages: { page: 0, count: 1, more: true, mode: "combat" } };
  for (const moment of ["turn", "wait", "init", "dying", "explore"]) {
    assert.doesNotMatch(dockHtml({ ...base, moment }, {}, t), /data-action="barMode"[^>]*disabled/, moment);
  }
});

test("a fight brings up the combat bar when it starts; another picked during it stays", () => {
  const actor = actorWith();
  viewMode(actor, "explore");
  intoFight(actor, false);
  assert.equal(viewedMode(actor), "explore");
  intoFight(actor, true);
  assert.equal(viewedMode(actor), "combat", "the fight starts on the combat bar");
  viewMode(actor, "explore");
  intoFight(actor, true);
  assert.equal(viewedMode(actor), "explore", "a redraw during the fight doesn't take it back");
  intoFight(actor, false);
  intoFight(actor, true);
  assert.equal(viewedMode(actor), "combat", "the next fight starts on it again");
});

test("each mode keeps its page; a bar picked by hand stays until the mode changes", () => {
  const actor = actorWith({ hotbar: { 0: { action: "a" }, 10: { action: "b" } } });
  followMode(actor, "explore");
  showPage(actor, 1);
  followMode(actor, "combat");
  assert.equal(barPages(actor).page, 0);
  assert.equal(barPages(actor).mode, "combat");
  viewMode(actor, "downtime");
  followMode(actor, "combat");
  assert.equal(viewedMode(actor), "downtime", "the same mode again doesn't take it back");
  followMode(actor, "explore");
  assert.deepEqual([viewedMode(actor), barPages(actor).page], ["explore", 1]);
});

test("on the top edge, a tab per mode: the one on show is lit, a click shows that mode's bar", () => {
  const t = (key) => key;
  const html = dockHtml({ name: "A", hp: { value: 1, max: 1 }, strikes: [], actions: [], skills: [], spells: [], saves: [], conditions: [], hotbar: Array(10).fill(null), pages: { page: 0, count: 1, more: true, mode: "combat" }, moment: "explore" }, {}, t);
  assert.equal(html.match(/data-action="barMode"/g).length, 3);
  assert.match(html, /class="docker-bar-mode docker-mode-explore" data-action="barMode" data-mode="explore" aria-pressed="false"[^>]*><i class="fa-solid fa-compass"><\/i>/);
  assert.match(html, /class="docker-bar-mode docker-mode-combat docker-on" data-action="barMode" data-mode="combat" aria-pressed="true"[^>]*><i class="fa-solid fa-swords"><\/i>/);
  assert.match(html, /data-mode="downtime" aria-pressed="false"[^>]*><i class="fa-solid fa-mug-hot"><\/i>/);
  assert.match(html, /<nav class="docker-tabs docker-mode-tabs">(<button[^>]*data-action="barMode"[\s\S]*?<\/button>){3}<\/nav><span class="docker-grip"/, "the modes are tabs on the top edge, by the grip");
  assert.doesNotMatch(html.match(/<div class="docker-slots[\s\S]*$/)[0], /barMode/, "none in the slot row");
  assert.doesNotMatch(html.match(/<div class="docker-pages">[\s\S]*?<\/div>/)[0], /barMode/, "the right column keeps only the pages");
});

