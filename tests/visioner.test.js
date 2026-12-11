// PF2e Visioner: Take Cover through its preview, its hidden-health rule, and a card clear of its badges.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { useBasicAction } = await import("../scripts/foundry/use.js");
const { readRecord } = await import("../scripts/foundry/economy-store.js");
const { cardPosition, targetView } = await import("../scripts/ui/target-card.js");
const { ribbonView } = await import("../scripts/ui/ribbon.js");

function setup(api) {
  const used = [];
  const asked = [];
  const actor = { id: "hero", uuid: "Actor.hero", isOwner: true, conditions: { active: [] }, system: {} };
  const token = { id: "t-hero", actor };
  actor.getActiveTokens = () => [token];
  const flags = {};
  const combatant = { id: "c-hero", actorId: "hero", actor, isOwner: true, getFlag: (_s, key) => flags[key], setFlag: async (_s, key, value) => { flags[key] = value; } };
  const combat = { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant };
  const visioner = api && { active: true, api: Object.fromEntries(Object.entries(api).map(([name, fn]) => [name, (t) => { asked.push(t); return fn(t); }])) };
  const action = (slug) => ({ name: slug, cost: 1, use: async () => { used.push(slug); } });
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: () => {} } };
  globalThis.canvas = { tokens: { controlled: [], placeables: [token] } };
  globalThis.game = {
    combat, user: { isGM: false }, i18n: { format: (key) => key, localize: (key) => key },
    modules: { get: (id) => (id === "pf2e-visioner" ? visioner : undefined) },
    pf2e: { actions: new Map(["take-cover", "stride"].map((slug) => [slug, action(slug)])) },
  };
  return { actor, token, used, asked };
}

test("Take Cover goes to Visioner's preview and costs its action", async () => {
  const { actor, token, used, asked } = setup({ takeCover: async () => "handled" });
  await useBasicAction(actor, "take-cover");
  assert.deepEqual(asked, [token]);
  assert.deepEqual(used, []);
  assert.equal(readRecord(actor).spent, 1);
});

test("already in cover: nothing happens and nothing is spent", async () => {
  const { actor, used } = setup({ takeCover: async () => "active" });
  await useBasicAction(actor, "take-cover");
  assert.deepEqual(used, []);
  assert.equal(readRecord(actor).spent, 0);
});

test("the system's Take Cover is used when Visioner can't: off, no GM, older, failing or not installed", async () => {
  const apis = [{ takeCover: async () => "unavailable" }, {}, { takeCover: async () => { throw new Error("boom"); } }, null];
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const api of apis) {
      const { actor, used } = setup(api);
      await useBasicAction(actor, "take-cover");
      assert.deepEqual(used, ["take-cover"]);
      assert.equal(readRecord(actor).spent, 1);
    }
  } finally { console.warn = warn; }
});

test("other actions don't ask Visioner", async () => {
  const { actor, used, asked } = setup({ takeCover: async () => "handled" });
  await useBasicAction(actor, "stride");
  assert.deepEqual([used, asked], [["stride"], []]);
});

const foe = (isOwner = false) => ({
  name: "Redcap", document: { playersCanSeeName: true },
  actor: { type: "npc", isOwner, system: { attributes: { hp: { value: 10, max: 40 } } }, conditions: { active: [] } },
});

test("the hover card leaves out health Visioner hides, except on a player's own creature", () => {
  setup({ hidesHealthEstimate: () => true });
  assert.equal(targetView(foe(), { user: { isGM: false } }).health, null);
  assert.equal(targetView(foe(), { user: { isGM: true } }).health, null, "the GM & players choice covers the GM");
  assert.equal(targetView(foe(true), { user: { isGM: false } }).health.value, 10);
  setup({ hidesHealthEstimate: () => false });
  assert.equal(targetView(foe(), { user: { isGM: false } }).health.state !== undefined, true);
  setup({});
  assert.ok(targetView(foe(), { user: { isGM: false } }).health, "an older Visioner hides nothing");
});

test("the ribbon leaves out the health band Visioner hides, but the GM's bars stay", () => {
  const { asked } = setup({ hidesHealthEstimate: () => true });
  const token = foe();
  const row = (name) => ({ id: name, name, actor: token.actor, initiative: 10, token: { object: token }, isOwner: false });
  const combat = { started: true, round: 1, turns: [row("a")], combatant: null };
  assert.equal(ribbonView(combat, { isGM: false }).entries[0].health, null);
  assert.deepEqual(asked, [token]);
  assert.ok(ribbonView(combat, { isGM: true }).entries[0].health.reveal);
  // Off this scene there is no token to ask about.
  combat.turns[0].token = {};
  assert.ok(ribbonView(combat, { isGM: false }).entries[0].health);
});

test("the card sits beside the token, flips at the right edge and steps past the badges", () => {
  const view = { width: 1000, height: 600 };
  const card = { width: 200, height: 80 };
  const token = (left, top, size = 100) => ({ left, right: left + size, top });
  const badge = (left, top) => ({ left, right: left + 40, top, bottom: top + 36 });
  assert.deepEqual(cardPosition(token(100, 200), card, view), { left: 212, top: 200 });
  assert.deepEqual(cardPosition(token(850, 200), card, view), { left: 638, top: 200 });
  // Near the bottom the card moves up, level with a badge row wider than a small token.
  const small = token(100, 570, 30);
  const row = [badge(43, 530), badge(95, 530), badge(147, 530)];
  assert.deepEqual(cardPosition(small, card, view, row), { left: 195, top: 512 });
  // Level with the token the badges are above the card already.
  assert.equal(cardPosition(token(100, 200, 30), card, view, row.map((b) => ({ ...b, top: 160, bottom: 196 }))).left, 142);
  // Another token's badges don't push it away.
  assert.equal(cardPosition(small, card, view, [badge(300, 530)]).left, 142);
  // Neither side fits: stay on screen.
  assert.deepEqual(cardPosition({ left: 50, right: 950, top: 10 }, card, view), { left: 792, top: 10 });
});