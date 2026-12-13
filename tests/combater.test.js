// The dock on PF2e Combater's count: one number, and only what Combater missed is reported to it.
import test from "node:test";
import assert from "node:assert/strict";
import { combaterVerdicts, hasTurnMenu, unreported, withCombater } from "../scripts/foundry/combater.js";
import { budgetFor, readRecord } from "../scripts/foundry/economy-store.js";
import { rollStrike } from "../scripts/foundry/use.js";

const live = (over = {}) => ({ ownTurn: true, turnKey: "t1", total: 3, spent: 0, attacks: 0, canAdjust: false, reaction: { used: false, blocked: false, guardian: false }, ...over });

function setup({ seesChat = true } = {}) {
  const state = live();
  const spends = [];
  const flags = { turn: { round: 1, spent: 2, attacks: 0, reactionUsed: false } };
  const roll = async () => { if (seesChat) { state.spent += 1; state.attacks += 1; } return {}; };
  const actor = { id: "hero", uuid: "Actor.hero", isOwner: true, conditions: { active: [] }, items: new Map(), system: { actions: [{ label: "Sword", variants: [{ roll }] }] } };
  const combatant = { id: "c1", actorId: "hero", actor, isOwner: true, getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
  const module = { active: true, api: { turn: { state: () => ({ ...state }), spend: async (_id, n) => { spends.push(n); state.spent += n; }, setReaction: async () => true, shown: () => ({}) } } };
  const warnings = [];
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m) } };
  globalThis.game = { modules: { get: (id) => (id === "pf2e-combater" ? module : null) }, i18n: { format: (k) => k, localize: (k) => k }, combat: { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant } };
  return { actor, state, spends, module, warnings };
}

test("Combater's count replaces the dock's own, stale or not", () => {
  const { actor, module } = setup();
  assert.equal(readRecord(actor).spent, 0);
  assert.equal(budgetFor(actor), 3);
  module.active = false;
  assert.equal(readRecord(actor).spent, 2, "without Combater the dock counts by itself");
});

test("the End turn menu has Delay and Ready only with a Combater that offers them to this user", () => {
  const { module } = setup();
  assert.equal(hasTurnMenu("turn", null), false, "an older Combater has no such call");
  module.api.turn.controls = () => null;
  assert.equal(hasTurnMenu("turn", { delay: {} }), true);
  assert.equal(hasTurnMenu("wait", null), true, "it opens on the creature's own turn; until then neither is of use");
  assert.equal(hasTurnMenu("turn", null), false, "their own turn without the menu: the GM keeps it from players");
  module.active = false;
  assert.equal(hasTurnMenu("wait", null), false);
});

test("when Combater keeps Auto-fill from players, the dock doesn't suggest what to do either", () => {
  const { module } = setup();
  const combatant = game.combat.combatant;
  module.api.turn.verdicts = () => [{ id: "strike", ok: true }];
  const combaterSettings = { hideAutoFillFromPlayers: true, playerAutoFillWhen: "always" };
  game.settings = { get: (scope, key) => (scope === "pf2e-combater" ? combaterSettings[key] : (() => { throw new Error("unset"); })()) };
  game.user = { isGM: false };
  assert.equal(combaterVerdicts(combatant), null, "no marks on the actions that work from here");
  combaterSettings.playerAutoFillWhen = "last";
  assert.ok(combaterVerdicts(combatant), "with Auto-fill on the last action, Combater still helps them");
  combaterSettings.playerAutoFillWhen = "always";
  game.user = { isGM: true };
  assert.ok(combaterVerdicts(combatant), "the GM keeps them");
  delete game.settings;
});

test("a strike Combater saw in chat is not counted twice", async () => {
  const { actor, spends } = setup();
  await rollStrike(actor, 0, 0);
  assert.deepEqual(spends, []);
  assert.equal(readRecord(actor).spent, 1);
  assert.equal(readRecord(actor).attacks, 1);
});

test("attacks of an earlier count are forgotten when Combater starts the turn afresh", async () => {
  const { actor, state } = setup({ seesChat: false });
  await rollStrike(actor, 0, 0);
  assert.equal(readRecord(actor).attacks, 1);
  // The GM stepped back to this turn: same round, new count.
  Object.assign(state, { turnKey: "t2", spent: 0 });
  assert.equal(readRecord(actor).attacks, 0);
  await rollStrike(actor, 0, 0);
  assert.equal(readRecord(actor).attacks, 1);
});

test("a use Combater did not see is reported to it", async () => {
  const { actor, spends } = setup({ seesChat: false });
  await rollStrike(actor, 0, 0);
  assert.deepEqual(spends, [1]);
  assert.equal(readRecord(actor).spent, 1);
  assert.equal(readRecord(actor).attacks, 1);
});

test("Area Fire costs its two actions and counts as an attack", async () => {
  const { actor, spends } = setup({ seesChat: false });
  const fired = [];
  actor.system.actions.push({ type: "area-fire", label: "Flamethrower", item: { baseType: "flamethrower" }, statistic: { dc: { value: 20 } }, variants: [{ roll: async () => { fired.push(true); } }] });
  await rollStrike(actor, 1, 0);
  assert.equal(fired.length, 1);
  assert.deepEqual(spends, [2]);
  assert.equal(readRecord(actor).attacks, 1);
});

test("going past Combater's budget warns", async () => {
  const { actor, state, warnings } = setup();
  state.spent = 3;
  await rollStrike(actor, 0, 0);
  assert.deepEqual(warnings, ["PF2E_DOCKER.Warn.OverActions"]);
});

test("nothing is charged to another turn, and a guardian's reactions are left to Guarder", () => {
  const charge = { actions: 1, attack: true, reaction: false };
  assert.deepEqual(unreported(charge, live(), live({ turnKey: "t2" })), { actions: 0, attack: false, reaction: false });
  const react = { actions: 0, attack: false, reaction: true };
  const off = live({ ownTurn: false, turnKey: null });
  assert.equal(unreported(react, off, off).reaction, true);
  assert.equal(unreported(react, off, { ...off, reaction: { used: false, guardian: true } }).reaction, false);
  assert.equal(withCombater({ attacks: 2 }, off).attacks, 0, "no penalty off its own turn");
});

test("an attack is counted in its own encounter, even if another one comes to the front meanwhile", async () => {
  const { actor, module } = setup({ seesChat: false });
  const mine = game.combat;
  actor.system.actions[0].variants[0].roll = async () => ({});
  const { spend } = module.api.turn;
  module.api.turn.spend = async (...args) => {
    await spend(...args);
    game.combat = { started: true, round: 4, turn: 0, turns: [], combatants: [], combatant: null };
  };
  mine.combatant.combat = mine;
  await rollStrike(actor, 0, 0);
  game.combat = mine;
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [1, 1]);
});

test("a Ctrl+Shift-click use is counted nowhere: no action, no attack, in the dock or in Combater", async () => {
  const { runUntracked } = await import("../scripts/foundry/untracked.js");
  const { actor, state, spends, module } = setup();
  const asked = [];
  let scope = false;
  // Combater leaves the chat cards posted inside its scope uncounted.
  module.api.turn.untracked = async (id, use) => {
    asked.push(id);
    scope = true;
    try {
      return await use();
    } finally {
      scope = false;
    }
  };
  const roll = actor.system.actions[0].variants[0].roll;
  actor.system.actions[0].variants[0].roll = async () => (scope ? {} : roll());
  const notes = [];
  ui.notifications.info = (m) => notes.push(m);
  await runUntracked(actor, () => rollStrike(actor, 0, 0, {}));
  assert.deepEqual(asked, ["c1"], "Combater is asked to leave it out");
  assert.deepEqual(spends, [], "nothing reported to Combater");
  assert.equal(state.spent, 0);
  assert.equal(state.attacks, 0);
  assert.deepEqual(notes, ["PF2E_DOCKER.Dock.Untracked"], "a note says it wasn't counted");
  await rollStrike(actor, 0, 0, {});
  assert.equal(state.spent, 1, "the next plain click counts again");
});

test("without Combater a Ctrl+Shift-click use leaves the dock's own count alone", async () => {
  const { runUntracked } = await import("../scripts/foundry/untracked.js");
  const { actor, module } = setup();
  module.active = false;
  ui.notifications.info = () => {};
  const before = readRecord(actor);
  await runUntracked(actor, () => rollStrike(actor, 0, 0, {}));
  assert.deepEqual(readRecord(actor), before);
});

test("Ctrl+Shift carries over to what a menu opened by the click picks; a plain click is a plain use", async () => {
  const { carryUntracked, isUntracked, onUntrackedClick, runUntracked } = await import("../scripts/foundry/untracked.js");
  const { actor } = setup();
  let picked = null;
  await runUntracked(actor, () => {
    picked = carryUntracked(() => isUntracked(actor));
  });
  assert.equal(isUntracked(actor), false, "the scope closes with the click");
  assert.equal(await picked(), true, "the pick from its menu is untracked too");
  assert.equal(await carryUntracked(() => isUntracked(actor))(), false, "a menu opened by a plain click isn't");
  const seen = [];
  const handler = onUntrackedClick(function (event) { seen.push([this, isUntracked(actor), event.ctrlKey, event.shiftKey, event.button]); }, () => actor);
  await handler.call("dock", { ctrlKey: true, shiftKey: true, button: 0 });
  await handler.call("dock", { metaKey: true, shiftKey: true, button: 0 });
  await handler.call("dock", { shiftKey: true, button: 0 });
  await handler.call("dock", { ctrlKey: true, button: 0 });
  // Neither key reaches PF2e: the roll is not secret and keeps its dialog.
  assert.deepEqual(seen, [["dock", true, false, false, 0], ["dock", true, false, false, 0], ["dock", false, undefined, true, 0], ["dock", false, true, undefined, 0]]);
});
