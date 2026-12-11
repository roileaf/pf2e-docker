// Recall Knowledge through PF2e Combater: its question, one secret roll and the GM's ruling, instead of a skill menu.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { recallInCombater, recallKnowledge, recallSomethingElse } = await import("../scripts/foundry/use.js");
const { basicActionList, skillActionMap } = await import("../scripts/foundry/actor-data.js");
const { cardHtml, cardView } = await import("../scripts/ui/creature-card.js");

const token = { document: { uuid: "Scene.s.Token.ogre" } };

function setup({ offer = { blocked: false, attempts: 0, hint: "" }, rolled = true, api = true, settings = {} } = {}) {
  const asked = [];
  const spent = [];
  const state = { ownTurn: true, turnKey: "t1", total: 3, spent: 0, attacks: 0, reaction: {} };
  const turn = {
    state: () => ({ ...state }), spend: async (_id, n) => { spent.push(n); state.spent += n; },
    ...(api ? { recallOffer: () => offer, recall: async (...ids) => { asked.push(ids); if (rolled instanceof Error) throw rolled; return rolled; } } : {}),
  };
  const actor = { id: "hero", uuid: "Actor.hero", isOwner: true, conditions: { active: [] }, items: new Map(), system: { actions: [] } };
  const combatant = { id: "c1", actorId: "hero", actor, isOwner: true, getFlag: () => undefined, setFlag: async () => {} };
  const warnings = [];
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m) } };
  globalThis.game = {
    user: { isGM: false, targets: new Set([token]) }, i18n: { format: (k) => k, localize: (k) => k },
    modules: { get: (id) => (id === "pf2e-combater" ? { active: true, api: { turn } } : null) }, settings: { get: (_m, k) => settings[k] ?? true },
    combat: { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant },
  };
  return { actor, asked, spent, warnings };
}

test("with one creature targeted Combater runs it, and it costs one action", async () => {
  const { actor, asked, spent } = setup();
  assert.equal(await recallInCombater(actor), true);
  assert.deepEqual(asked, [["Actor.hero", "Scene.s.Token.ogre"]]);
  assert.deepEqual(spent, [1]);
});

test("a question that was closed, or a roll that failed, costs nothing", async () => {
  for (const rolled of [false, new Error("no")]) {
    const { actor, spent } = setup({ rolled });
    assert.equal(await recallInCombater(actor), true);
    assert.deepEqual(spent, []);
  }
});

test("after a failed check nothing is rolled: it says why", async () => {
  const { actor, asked, warnings } = setup({ offer: { blocked: true, attempts: 1, hint: "Already failed" } });
  assert.equal(await recallInCombater(actor), true);
  assert.deepEqual(asked, []);
  assert.deepEqual(warnings, ["Already failed"]);
});

test("Recall Knowledge is one button, not one per skill", () => {
  const recall = { slug: "recall-knowledge", name: "Recall Knowledge", cost: 1, statistic: ["arcana", "nature"], traits: [] };
  const trip = { slug: "trip", name: "Trip", cost: 1, statistic: "athletics", traits: [] };
  assert.deepEqual(basicActionList([recall, trip]).map((a) => a.slug), ["recall-knowledge"]);
  assert.deepEqual(Object.keys(skillActionMap([recall, trip])), ["athletics"]);
});

test("without Combater's offer: one secret d20 for every knowledge skill and lore, for one action", async () => {
  const { actor, spent, asked } = setup({ offer: null });
  const posted = [];
  const skill = (label, mod, extra = {}) => ({ label, mod, rank: 1, ...extra });
  actor.name = "Kael";
  actor.skills = { arcana: skill("Arcana", 3), nature: skill("Nature <b>", 9), athletics: skill("Athletics", 14), "ale-lore": skill("Ale Lore", 5, { lore: true }) };
  game.pf2e = { actions: new Map([["recall-knowledge", { name: "Recall Knowledge", statistic: ["arcana", "nature"] }]]) };
  foundry.utils = { escapeHTML: (s) => String(s).replaceAll("<", "&lt;") };
  const thrown = [];
  globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate({ allowInteractive = true } = {}) { thrown.push(allowInteractive); this.total = 12; return this; } };
  globalThis.ChatMessage = { implementation: { getSpeaker: () => ({}), getWhisperRecipients: () => [{ id: "gm" }], create: async (data) => { posted.push(data); return data; } } };
  await recallKnowledge(actor);
  assert.equal(posted.length, 1);
  assert.deepEqual(thrown, [false], "a player who throws real dice, or types them in, would see the secret result");
  const [card] = posted;
  assert.deepEqual([card.blind, card.whisper, card.rolls.map((r) => r.formula)], [true, ["gm"], ["1d20"]]);
  assert.match(card.flavor, /Nature &lt;b>[\s\S]*21[\s\S]*Ale Lore[\s\S]*17[\s\S]*Arcana[\s\S]*15/, "the best first");
  assert.doesNotMatch(card.flavor, /Athletics/);
  assert.deepEqual(asked, []);
  assert.deepEqual(spent, [1]);
  game.user.targets = new Set([{ ...token, name: "Ogre" }]);
  await recallKnowledge(actor);
  assert.match(posted[1].flavor, /: Ogre<\/h4>/);
  await recallSomethingElse(actor);
  assert.doesNotMatch(posted[2].flavor, /Ogre/, "something else isn't about the creature targeted");
  // PF2e's "Show Secret Checks".
  game.pf2e.settings = { metagame: { secretChecks: true } };
  await recallKnowledge(actor);
  assert.deepEqual([posted[3].blind, posted[3].whisper, thrown[3]], [undefined, undefined, true], "everyone's to see, so thrown like any other roll");
  assert.match(posted[3].flavor, /: Ogre</);
  game.user.targets = new Set([{ ...token, name: "Ogre", document: { ...token.document, playersCanSeeName: false } }]);
  await recallKnowledge(actor);
  assert.doesNotMatch(posted[4].flavor, /Ogre/, "a name the players may not see");
});

test("otherwise Docker rolls it itself", async () => {
  assert.equal(await recallInCombater(setup({ api: false }).actor), false, "an older Combater");
  assert.equal(await recallInCombater(setup({ offer: null }).actor), false, "not offered for this creature");
  assert.equal(await recallInCombater(setup({ settings: { targetIntelEnabled: false } }).actor), false);
  const { actor } = setup();
  game.user.targets = new Set([token, { document: { uuid: "x" } }]);
  assert.equal(await recallInCombater(actor), false, "about which of the two?");
});

test("the card's button is off once the creature can't be recalled any more", () => {
  setup({ api: false });
  const ogre = { name: "Ogre", visible: true, document: { playersCanSeeName: true }, actor: { type: "npc", system: { attributes: { hp: { value: 1, max: 2 } } }, conditions: { active: [] }, saves: {} } };
  const html = (recallBlocked) => cardHtml(cardView(ogre, { user: { isGM: false }, recall: true, recallBlocked }), (k) => k);
  assert.match(html("Already failed"), /data-card="recall"[^>]* disabled data-tooltip="Already failed"/);
  assert.doesNotMatch(html(""), /data-card="recall"[^>]*disabled/);
});
