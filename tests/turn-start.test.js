// Combater's "Auto-fill at turn start" works without its window, and the dock notices any of Combater's settings.
import test from "node:test";
import assert from "node:assert/strict";

const { registerTurnStartFill } = await import("../scripts/foundry/turn-start.js");
const { onCombaterChange } = await import("../scripts/foundry/combater.js");

const settle = async (context) => {
  context.mock.timers.tick(5000);
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** A fight on a goblin's turn, seen by its GM, with Combater's plan API. */
function table(context, { combater = {}, docker = {}, user = { isGM: true }, owners = [], allowed = true, shows = true, fill = null } = {}) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const old = { game: globalThis.game, Hooks: globalThis.Hooks };
  context.after(() => Object.assign(globalThis, old));
  const on = {};
  globalThis.Hooks = { on: (name, fn) => { (on[name] ??= []).push(fn); } };
  const call = (name, ...args) => { for (const fn of on[name] ?? []) fn(...args); };
  const combatant = (id) => ({ id, actor: { testUserPermission: (u) => u === globalThis.game.user ? user.isGM || owners.includes("me") : owners.includes(u.id) } });
  const world = { plan: [], filled: [], allowed, call };
  const api = {
    plan: () => world.plan,
    planTools: () => ({ autoFill: world.allowed }),
    autoFill: async (id) => {
      world.filled.push(id);
      if (fill) return fill(world);
      world.plan = [{ id: "step" }];
      call("pf2e-combater.turnStateChanged");
      return true;
    },
  };
  const values = { "pf2e-combater": { autoFillOnTurnStart: true, ...combater }, "pf2e-docker": { combaterEnabled: true, autoFillEnabled: true, autoFillShow: true, ...docker } };
  globalThis.game = {
    user,
    users: [{ id: "ezren", active: true, isGM: false }, { id: "away", active: false, isGM: false }],
    modules: new Map([["pf2e-combater", { active: true, api: { turn: api } }]]),
    settings: { get: (module, key) => { if (key in values[module]) return values[module][key]; throw new Error(key); } },
    combat: { id: "c", started: true, round: 1, turn: 0, combatant: combatant("goblin") },
  };
  world.next = (id) => {
    Object.assign(game.combat, { turn: game.combat.turn + 1, combatant: combatant(id) });
    world.plan = [];
    call("updateCombat", game.combat, { turn: game.combat.turn });
  };
  registerTurnStartFill({ dockShows: () => shows });
  return world;
}

test("a turn that starts is planned when Combater is set to, with its window closed", async (context) => {
  const world = table(context);
  await settle(context);
  assert.deepEqual(world.filled, ["goblin"], "also one already running when the game loads");
  world.next("ogre");
  await settle(context);
  assert.deepEqual(world.filled, ["goblin", "ogre"]);
});

test("only when Combater is set to, the dock offers Auto-fill and is on screen", async (context) => {
  for (const options of [{ combater: { autoFillOnTurnStart: false } }, { docker: { autoFillShow: false } }, { docker: { combaterEnabled: false } }, { shows: false }, { allowed: false }]) {
    await context.test(JSON.stringify(options), async (inner) => {
      const world = table(inner, options);
      await settle(inner);
      assert.deepEqual(world.filled, []);
    });
  }
});

test("the GM leaves a creature to the player at the table, and a player plans only their own", async (context) => {
  for (const [options, expected] of [
    [{ owners: ["ezren"] }, []],
    [{ owners: ["away"] }, ["goblin"]],
    [{ user: { isGM: false }, owners: [] }, []],
    [{ user: { isGM: false }, owners: ["me"] }, ["goblin"]],
  ]) {
    await context.test(JSON.stringify(options), async (inner) => {
      const world = table(inner, options);
      await settle(inner);
      assert.deepEqual(world.filled, expected);
    });
  }
});

test("once a turn: a plan that was there, or was cleared, is left alone", async (context) => {
  const world = table(context);
  world.plan = [{ id: "mine" }];
  await settle(context);
  world.plan = [];
  world.call("pf2e-combater.turnStateChanged");
  await settle(context);
  assert.deepEqual(world.filled, []);
  world.next("ogre");
  await settle(context);
  world.plan = [];
  world.call("pf2e-combater.turnStateChanged");
  await settle(context);
  assert.deepEqual(world.filled, ["ogre"]);
});

test("a player who may fill only the last actions gets them once they are down to those", async (context) => {
  const world = table(context, { user: { isGM: false }, owners: ["me"], allowed: false });
  await settle(context);
  assert.deepEqual(world.filled, []);
  world.allowed = true;
  world.call("pf2e-combater.turnStateChanged");
  await settle(context);
  assert.deepEqual(world.filled, ["goblin"]);
});

test("switched on during a turn, it plans that turn", async (context) => {
  const combater = { autoFillOnTurnStart: false };
  const world = table(context, { combater });
  await settle(context);
  game.settings.get = () => true;
  world.call("clientSettingChanged", "pf2e-combater.autoFillOnTurnStart", true);
  await settle(context);
  assert.deepEqual(world.filled, ["goblin"]);
});

test("a fill that fails is not tried over and over", async (context) => {
  context.mock.method(console, "warn", () => {});
  const world = table(context, { fill: async () => { throw new Error("no"); } });
  await settle(context);
  world.call("pf2e-combater.turnStateChanged");
  await settle(context);
  assert.deepEqual(world.filled, ["goblin"]);
});

test("the dock redraws when any of Combater's settings changes, and not for other modules'", (context) => {
  const old = globalThis.Hooks;
  context.after(() => { globalThis.Hooks = old; });
  const on = {};
  globalThis.Hooks = { on: (name, fn) => { on[name] = fn; } };
  let redrawn = 0;
  onCombaterChange(() => { redrawn += 1; });
  on.clientSettingChanged("pf2e-combater.panelMode");
  on.updateSetting({ key: "pf2e-combater.hideAutoFillFromPlayers" });
  on.createSetting({ key: "pf2e-combater.hideAutoFillFromPlayers" });
  assert.equal(redrawn, 3);
  on.clientSettingChanged("pf2e-visioner.x");
  on.updateSetting({ key: "core.time" });
  assert.equal(redrawn, 3);
});
