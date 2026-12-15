// Creatures that act on someone else's turn: eidolons share it, companions, summons and familiars get two actions in it.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { bondOf } = await import("../scripts/foundry/bond.js");
const { budgetFor, isActing, isTracking, readRecord } = await import("../scripts/foundry/economy-store.js");
const { headsFor, momentOf, upNext } = await import("../scripts/foundry/moment.js");
const { rollStrike } = await import("../scripts/foundry/use.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");

function setup({ turn = 0, conditions = {} } = {}) {
  const users = [{ id: "gm", isGM: true }, { id: "p", isGM: false }, { id: "q", isGM: false }];
  const make = (id, type, traits = [], owners = ["p"]) => ({
    id, uuid: `Actor.${id}`, name: id, type, isOwner: true, hasPlayerOwner: owners.length > 0, items: new Map(), img: "",
    conditions: { active: (conditions[id] ?? []).map(([slug, value]) => ({ slug, name: slug, value, isInHUD: true })) },
    testUserPermission: (user) => user.isGM || owners.includes(user.id),
    system: { traits: { value: traits }, attributes: { hp: { value: 5, max: 10 } }, actions: [{ label: "Claw", variants: [0, 1, 2].map(() => ({ roll: async () => ({}) })) }] },
  });
  const summoner = make("summoner", "character");
  const other = make("other", "character", [], ["q"]);
  const eidolon = make("eidolon", "character", ["eidolon"]);
  const wolf = make("wolf", "npc", ["minion", "animal"]);
  const familiar = Object.assign(make("cat", "familiar"), { master: summoner });
  const store = {};
  const turns = [summoner, other].map((actor) => ({
    id: `c-${actor.id}`, actorId: actor.id, actor, isOwner: true, initiative: 10,
    getFlag: (_s, key) => store[`${actor.id}.${key}`], setFlag: async (_s, key, value) => { store[`${actor.id}.${key}`] = value; },
  }));
  const combat = { started: true, round: 1, turn, turns, combatants: turns, get combatant() { return this.turns[this.turn]; } };
  const warnings = [];
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = { users, combat, i18n: { format: (key) => key, localize: (key) => key }, pf2e: {} };
  return { summoner, other, eidolon, wolf, familiar, combat, users, warnings, make };
}

test("each is tied to its own player's character", () => {
  const { summoner, eidolon, wolf, familiar, users, make } = setup();
  assert.deepEqual([bondOf(eidolon).kind, bondOf(eidolon).owner], ["eidolon", summoner]);
  assert.deepEqual([bondOf(wolf).kind, bondOf(wolf).owner], ["minion", summoner]);
  assert.deepEqual([bondOf(familiar).kind, bondOf(familiar).owner], ["minion", summoner]);
  assert.equal(bondOf(summoner), null);
  assert.equal(bondOf(make("zombie", "npc", ["minion"], [])), null, "the GM's own");
  const shared = make("shared", "npc", ["minion"], ["p", "q"]);
  assert.equal(bondOf(shared), null, "two could be meant");
  users[1].character = summoner;
  assert.equal(bondOf(shared).owner, summoner, "the one that is a player's own character");
});

test("an eidolon and its summoner share actions, reaction and attack penalty", async () => {
  const { summoner, eidolon, combat } = setup({ conditions: { summoner: [["slowed", 1]] } });
  assert.deepEqual([isTracking(eidolon), isActing(eidolon), budgetFor(eidolon), momentOf(eidolon)], [true, true, 2, "turn"]);
  await rollStrike(eidolon, 0, 0);
  for (const actor of [summoner, eidolon]) assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [1, 1]);
  combat.turn = 1;
  assert.equal(momentOf(eidolon), "wait");
  assert.equal(upNext(eidolon), true);
  await rollStrike(eidolon, 0, 0);
  assert.equal(readRecord(summoner).reactionUsed, true);
});

test("a companion or familiar has two actions and its own attack penalty in its master's turn", async () => {
  const { summoner, wolf, familiar, combat, warnings } = setup();
  assert.deepEqual([budgetFor(wolf), budgetFor(familiar)], [2, 2]);
  for (let i = 0; i < 2; i++) await rollStrike(wolf, 0, i);
  assert.deepEqual([readRecord(wolf).spent, readRecord(wolf).attacks], [2, 2]);
  assert.deepEqual([readRecord(summoner).spent, readRecord(familiar).spent], [0, 0]);
  assert.equal(warnings.length, 0);
  await rollStrike(wolf, 0, 2);
  assert.deepEqual(warnings, ["PF2E_DOCKER.Warn.OverActions"]);
  combat.turn = 1;
  await rollStrike(wolf, 0, 0);
  assert.equal(readRecord(wolf).reactionUsed, false, "it has no reaction to take");
  Object.assign(combat, { turn: 0, round: 2 });
  assert.equal(readRecord(wolf).spent, 0, "fresh on the next turn");
});

test("one with a place of its own in the encounter keeps its own turn", () => {
  const { eidolon, combat } = setup();
  combat.turns.push({ id: "e", actorId: "eidolon", actor: eidolon, isOwner: true, initiative: 5, getFlag: () => undefined });
  assert.deepEqual([momentOf(eidolon), isActing(eidolon), budgetFor(eidolon)], ["wait", false, 3]);
});

test("before initiative is rolled they wait: it isn't theirs to roll", () => {
  const { wolf, summoner, combat } = setup();
  combat.started = false;
  combat.turns[0].initiative = null;
  assert.deepEqual([momentOf(summoner), momentOf(wolf)], ["init", "wait"]);
});

test("a familiar is one click away from its master", () => {
  const { summoner, familiar, combat, users } = setup();
  const user = { ...users[1], character: summoner };
  summoner.familiar = familiar;
  assert.deepEqual(headsFor(summoner, { user, combat, tokens: [{ actor: summoner, name: "S" }] }).map((h) => h.name), ["summoner", "cat"].map((n) => (n === "summoner" ? "S" : n)));
});

const view = (extra) => dockHtml({ name: "Wolf", hp: {}, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], moment: "turn", ...extra }, { tab: null });

test("the dock says whose turn it is part of, and draws only the actions it has", () => {
  const minion = view({ bond: { kind: "minion", owner: "Ezren" }, economy: { budget: 2, spent: 0, attacks: 0, base: 2, noReaction: true } });
  assert.equal(minion.match(/class="docker-act /g).length, 2);
  assert.doesNotMatch(minion, /class="docker-react[ "]/);
  assert.match(minion, /docker-bond" data-tooltip="Bond\.Minion"[\s\S]*Ezren/);
  const eidolon = view({ bond: { kind: "eidolon", owner: "Ezren" }, economy: { budget: 3, spent: 0, attacks: 0 }, conditions: [{ slug: "slowed", label: "Slowed", value: 1, img: "" }] });
  assert.match(eidolon, /class="docker-react[ "]/);
  assert.match(eidolon, /Bond\.Eidolon/);
  assert.doesNotMatch(eidolon, /docker-lost-note/, "the summoner's conditions count");
});

test("a familiar's dock: its abilities, passive ones too, and no tabs it can't use", () => {
  const html = dockHtml({ name: "Cat", isFamiliar: true, hp: {}, saves: [], conditions: [], strikes: [], actions: [{ id: "s", name: "Speech", glyph: "" }], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [], groups: [] } }, { tab: "actions" });
  assert.match(html, /Speech/);
  assert.match(html, /data-tab="actions"[^>]*>Tabs\.abilities</);
  assert.doesNotMatch(html, /data-tab="(strikes|inventory)"|Empty\.(Spells|Exploration)/);
});

test("Twin Takedown pays for its two Strikes: one action in all, two attacks toward the penalty", async () => {
  const { useItemAction } = await import("../scripts/foundry/use.js");
  const { summoner, warnings } = setup();
  game.pf2e.rollItemMacro = async () => ({});
  summoner.items.set("tt", { id: "tt", uuid: "Item.tt", name: "Twin Takedown", system: { actionType: { value: "action" }, actions: { value: 1 }, traits: { value: [] }, description: { value: "<p>Make two Strikes against your hunted prey.</p>" } } });
  await useItemAction(summoner, "tt");
  await rollStrike(summoner, 0, 0);
  await rollStrike(summoner, 0, 1);
  assert.deepEqual([readRecord(summoner).spent, readRecord(summoner).attacks], [1, 2]);
  await rollStrike(summoner, 0, 2);
  assert.deepEqual([readRecord(summoner).spent, readRecord(summoner).attacks], [2, 3], "a third Strike is an action of its own");
  assert.equal(warnings.length, 0);
});

test("Sudden Charge pays for its two Strides and its Strike", async () => {
  const { useItemAction, useBasicAction } = await import("../scripts/foundry/use.js");
  const { summoner } = setup();
  game.pf2e.rollItemMacro = async () => ({});
  game.pf2e.actions = new Map([["stride", { name: "Stride", cost: 1, traits: [], use: async () => [{}] }]]);
  summoner.items.set("sc", { id: "sc", uuid: "Item.sc", name: "Sudden Charge", system: { actionType: { value: "action" }, actions: { value: 2 }, traits: { value: [] }, description: { value: "<p>Stride twice. If you end your movement within melee reach of at least one enemy, you can make a melee Strike against that enemy.</p>" } } });
  await useItemAction(summoner, "sc");
  await useBasicAction(summoner, "stride");
  await useBasicAction(summoner, "stride");
  await rollStrike(summoner, 0, 0);
  assert.deepEqual([readRecord(summoner).spent, readRecord(summoner).attacks], [2, 1]);
  await useBasicAction(summoner, "stride");
  assert.equal(readRecord(summoner).spent, 3, "a third Stride is an action of its own");
});

test("Combater's catalog says what an action includes, ahead of the dock's reading of its text", async () => {
  const { useItemAction } = await import("../scripts/foundry/use.js");
  const { summoner } = setup();
  game.pf2e.rollItemMacro = async () => ({});
  const asked = [];
  game.modules = new Map([["pf2e-combater", { active: true, api: { turn: { includes: (slug) => { asked.push(slug); return slug === "hunted-shot" ? { strike: 2 } : null; } } } }]]);
  summoner.items.set("hs", { id: "hs", uuid: "Item.hs", slug: "hunted-shot", name: "Hunted Shot", system: { actionType: { value: "action" }, actions: { value: 1 }, traits: { value: [] }, description: { value: "<p>You take two quick shots against your hunted prey.</p>" } } });
  await useItemAction(summoner, "hs");
  await rollStrike(summoner, 0, 0);
  await rollStrike(summoner, 0, 1);
  assert.deepEqual(asked, ["hunted-shot"]);
  assert.deepEqual([readRecord(summoner).spent, readRecord(summoner).attacks], [1, 2], "its text names no Strikes; the catalog does");
  delete game.modules;
});
