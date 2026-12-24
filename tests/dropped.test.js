// A character knocked out moves to directly before the creature whose turn it is.
import test from "node:test";
import assert from "node:assert/strict";
const get = (object, path) => path.split(".").reduce((at, key) => at?.[key], object);
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
foundry.utils = { ...foundry.utils, getProperty: get };
globalThis.CONFIG ??= {};
const settings = { dropMoves: true };
let workbench = null;
const combats = { contents: [] };
const users = { activeGM: { isSelf: true } };
globalThis.ui = { notifications: { info: () => {} } };
globalThis.game = {
  ...globalThis.game, system: { id: "pf2e" }, combats, users,
  modules: { get: () => ({ active: workbench !== null }) },
  settings: { get: (scope, key) => (scope === "pf2e-docker" ? settings[key] : workbench) },
  i18n: { localize: (key) => key, format: (key) => key },
};
const { hpNews, noteHp, seeToOrder } = await import("../scripts/foundry/dropped.js");

/** An encounter that sorts as the system does; `acting`: whose turn it is. Every turn start is noted. */
function fight(entries, acting) {
  const combatants = entries.map(([id, initiative, tiebreak = 3]) => ({ id, name: id, initiative, flags: {}, actor: { uuid: id, type: "character", initiative: { tiebreakPriority: tiebreak }, system: { attributes: { hp: { value: 10 } } } } }));
  const by = (c) => c.flags.pf2e?.overridePriority?.[c.initiative] ?? c.actor.initiative.tiebreakPriority;
  const combat = { started: true, combatants: { get: (id) => combatants.find((c) => c.id === id), has: (id) => combatants.some((c) => c.id === id), find: (fn) => combatants.find(fn) } };
  const sort = () => { combat.turns = [...combatants].sort((a, b) => b.initiative - a.initiative || by(a) - by(b) || a.id.localeCompare(b.id)); };
  sort();
  combat.turn = combat.turns.findIndex((c) => c.id === acting);
  Object.defineProperty(combat, "combatant", { get: () => combat.turns[combat.turn] });
  combat.update = async ({ combatants: changes, turn }) => {
    for (const { _id, initiative, flags } of changes) {
      const c = combat.combatants.get(_id);
      c.initiative = initiative;
      c.flags = { pf2e: { overridePriority: { ...c.flags.pf2e?.overridePriority, ...flags.pf2e.overridePriority } }, "pf2e-docker": flags["pf2e-docker"] ?? c.flags["pf2e-docker"] };
    }
    sort();
    combat.turn = turn;
  };
  combats.contents = [combat];
  const hp = async (id, now, extra = {}) => {
    const { actor } = combat.combatants.get(id);
    const change = { system: { attributes: { hp: { value: now } } } };
    const options = { ...extra };
    noteHp(actor, change, options);
    actor.system.attributes.hp.value = now;
    await seeToOrder(actor, change, options);
  };
  return { combat, hp, order: () => combat.turns.map((c) => c.id).join(" "), acting: () => combat.combatant.id, value: (id) => combat.combatants.get(id).initiative };
}

test("what a change to the hit points means", () => {
  assert.equal(hpNews(5, 0, false), "drop");
  assert.equal(hpNews(0, 0, false), null, "hit while down");
  assert.equal(hpNews(0, 8, false), null, "healed: the new place stands");
  assert.equal(hpNews(0, 8, true), "undo");
  assert.equal(hpNews(5, 8, true), null);
  assert.equal(hpNews(undefined, 0, false), null);
});

test("from below, from above, and past the top, the acting creature keeps its turn", async () => {
  const below = fight([["ogre", 20], ["bard", 15], ["val", 10]], "bard");
  await below.hp("val", 0);
  assert.deepEqual([below.order(), below.acting()], ["ogre val bard", "bard"]);
  const above = fight([["val", 20], ["bard", 15], ["ogre", 10]], "ogre");
  await above.hp("val", 0);
  assert.deepEqual([above.order(), above.acting()], ["bard val ogre", "ogre"]);
  const top = fight([["ogre", 20], ["bard", 15], ["val", 10]], "ogre");
  await top.hp("val", 0);
  assert.deepEqual([top.order(), top.acting(), top.value("val")], ["val ogre bard", "ogre", 21]);
});

test("on their own turn, or already in place, nobody moves", async () => {
  const own = fight([["ogre", 20], ["val", 10]], "val");
  await own.hp("val", 0);
  assert.equal(own.order(), "ogre val");
  const there = fight([["val", 20], ["ogre", 10]], "ogre");
  await there.hp("val", 0);
  assert.equal(there.value("val"), 20);
});

test("two dropped by the same creature both go before it", async () => {
  const both = fight([["ogre", 20], ["bard", 15], ["val", 10], ["imp", 5]], "ogre");
  await Promise.all([both.hp("bard", 0), both.hp("val", 0)]);
  assert.deepEqual([both.order(), both.acting()], ["bard val ogre imp", "ogre"]);
});

test("undoing the damage puts them back, also between equals; healing doesn't", async () => {
  const one = fight([["ogre", 20], ["bard", 15], ["val", 10]], "ogre");
  await one.hp("val", 0);
  await one.hp("val", 9, { damageUndo: true });
  assert.deepEqual([one.order(), one.acting(), one.value("val")], ["ogre bard val", "ogre", 10]);
  const tied = fight([["bard", 15, 1], ["ogre", 15, 1], ["val", 15, 2], ["imp", 5]], "ogre");
  await tied.hp("val", 0);
  assert.equal(tied.order(), "bard val ogre imp");
  await tied.hp("val", 9, { damageUndo: true });
  assert.deepEqual([tied.order(), tied.acting()], ["bard ogre val imp", "ogre"]);
  const healed = fight([["ogre", 20], ["val", 10]], "ogre");
  await healed.hp("val", 0);
  await healed.hp("val", 9);
  assert.equal(healed.order(), "val ogre");
});

test("the setting, Workbench, another GM and an NPC each keep it out", async () => {
  const still = async (change, back) => {
    const f = fight([["ogre", 20], ["val", 10]], "ogre");
    change(f);
    await f.hp("val", 0);
    back?.();
    assert.equal(f.order(), "ogre val");
  };
  await still(() => { settings.dropMoves = false; }, () => { settings.dropMoves = true; });
  await still(() => { workbench = "reaching0HPCharactersOnly"; }, () => { workbench = null; });
  await still(() => { users.activeGM = { isSelf: false }; }, () => { users.activeGM = { isSelf: true }; });
  await still((f) => { f.combat.combatants.get("val").actor.type = "npc"; });
  workbench = "noAutomation";
  const f = fight([["ogre", 20], ["val", 10]], "ogre");
  await f.hp("val", 0);
  assert.equal(f.order(), "val ogre", "Workbench's setting off");
  workbench = null;
});
