// Recall Knowledge without one clear target asks which creature it is about.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { recallChoices } = await import("../scripts/ui/recall-menu.js");

const hero = { uuid: "Actor.hero", hasPlayerOwner: true, alliance: "party", conditions: { active: [] }, system: {} };
function token(id, { distance = 10, seen = true, named = true, actor = {} } = {}) {
  const made = { id, name: id, visible: seen, document: { uuid: `T.${id}`, playersCanSeeName: named, texture: { src: `${id}.webp` } }, actor: { uuid: `Actor.${id}`, type: "npc", hasPlayerOwner: false, alliance: "opposition", conditions: { active: [] }, system: { attributes: { hp: { value: 5, max: 10 } } }, ...actor } };
  made.distance = distance;
  return made;
}

function setup({ tokens, targets = [], offers = {}, combater = true }) {
  const own = { id: "hero", actor: hero, visible: true, document: { uuid: "T.hero" }, distanceTo: (other) => other.distance };
  const turn = { intel: () => null, recallOffer: (_actor, uuid) => (uuid in offers ? offers[uuid] : { blocked: false, hint: "" }) };
  globalThis.canvas = { scene: { grid: { units: "ft" } }, tokens: { controlled: [own], placeables: [own, ...tokens] } };
  globalThis.game = {
    user: { isGM: false, targets: new Set(targets) }, combat: null, i18n: { localize: (k) => k, format: (k) => k },
    modules: { get: (id) => (combater && id === "pf2e-combater" ? { active: true, api: { turn } } : null) },
    settings: { get: () => true }, pf2e: { settings: { tokens: { nameVisibility: true } } },
  };
}

test("with one creature targeted there is nothing to ask", () => {
  const ogre = token("ogre");
  setup({ tokens: [ogre, token("wolf")], targets: [ogre] });
  assert.equal(recallChoices(hero), null);
  setup({ tokens: [ogre], targets: [ogre], offers: { "T.ogre": null } });
  assert.equal(recallChoices(hero), null, "also one Combater can't help with, such as a hazard");
});

test("without a target it lists the creatures in sight, the nearest first", () => {
  setup({ tokens: [token("ogre", { distance: 30 }), token("wolf", { distance: 5 }), token("ghost", { seen: false })] });
  assert.deepEqual(recallChoices(hero).map((c) => [c.token.id, c.name, c.distance, c.img]), [["wolf", "wolf", "5 ft", "wolf.webp"], ["ogre", "ogre", "30 ft", "ogre.webp"]]);
});

test("with several targets, those come first", () => {
  const [ogre, wolf, bat] = [token("ogre", { distance: 30 }), token("wolf", { distance: 5 }), token("bat", { distance: 60 })];
  setup({ tokens: [ogre, wolf, bat], targets: [ogre, bat] });
  assert.deepEqual(recallChoices(hero).map((c) => c.token.id), ["ogre", "bat", "wolf"]);
});

test("a target from the party is not what it is about, and the party isn't listed", () => {
  const friend = token("friend", { actor: { hasPlayerOwner: true, alliance: "party" } });
  setup({ tokens: [friend, token("wolf")], targets: [friend] });
  assert.deepEqual(recallChoices(hero).map((c) => c.token.id), ["wolf"]);
});

test("a name the players can't see stays hidden, and a failed check says why it can't be tried again", () => {
  setup({ tokens: [token("ogre", { named: false })], offers: { "T.ogre": { blocked: true, hint: "Already failed" } } });
  const [choice] = recallChoices(hero);
  assert.match(choice.name, /Unknown/);
  assert.equal(choice.blocked, "Already failed");
});

test("nothing to list: it rolls as before", () => {
  setup({ tokens: [token("ogre")], combater: false });
  assert.equal(recallChoices(hero), null, "without Combater");
  setup({ tokens: [] });
  assert.equal(recallChoices(hero), null, "nobody in sight");
});
