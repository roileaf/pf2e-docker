// What is going on around the dock's creature: the moment, its tabs, and what is known of its target.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { headsFor, momentOf, targetFacts, upNext } = await import("../scripts/foundry/moment.js");
const { clampMove, createFold } = await import("../scripts/ui/dock-place.js");

const hp = (value, max = 100) => ({ attributes: { hp: { value, max } } });
const creature = (id, extra = {}) => ({ id, uuid: `Actor.${id}`, name: id, type: "npc", isOwner: true, img: `${id}.webp`, system: hp(80), ...extra });
const fight = (entries, { started = true, current = 0 } = {}) => {
  const turns = entries.map((e, i) => ({ id: `c${i}`, actorId: e.actor.id, name: e.actor.name, initiative: 10, isOwner: e.actor.isOwner, ...e }));
  return { started, round: 1, turns, combatants: turns, combatant: started ? turns[current] : null };
};

test("the moment: exploring, rolling initiative, your turn, waiting, dying", () => {
  const kael = creature("kael", { type: "character" });
  const ogre = creature("ogre");
  assert.equal(momentOf(kael, null), "explore");
  assert.equal(momentOf(kael, fight([{ actor: ogre }])), "explore", "not in this fight");
  assert.equal(momentOf(kael, fight([{ actor: ogre }, { actor: kael, initiative: null }])), "init");
  assert.equal(momentOf(kael, fight([{ actor: kael }, { actor: ogre }])), "turn");
  assert.equal(momentOf(kael, fight([{ actor: ogre }, { actor: kael }])), "wait");
  assert.equal(momentOf(kael, fight([{ actor: kael }], { started: false })), "wait");
  kael.system.attributes.dying = { value: 2 };
  assert.equal(momentOf(kael, fight([{ actor: kael }])), "dying");
});

test("two tokens of one monster are two creatures", () => {
  const token = (id) => creature("ogre", { uuid: `Scene.s.Token.${id}`, isToken: true, token: { id } });
  const [a, b] = [token("t1"), token("t2")];
  const combat = fight([{ actor: a, tokenId: "t1", name: "Ogre 1" }, { actor: b, tokenId: "t2", name: "Ogre 2" }]);
  assert.equal(momentOf(a, combat), "turn");
  assert.equal(momentOf(b, combat), "wait");
  const tokens = [{ actor: a, name: "Ogre 1" }, { actor: b, name: "Ogre 2" }];
  const heads = headsFor(b, { user: { isGM: false }, combat, tokens });
  assert.deepEqual(heads.map((h) => [h.name, h.on, h.now]), [["Ogre 1", false, true], ["Ogre 2", true, false]]);
});

test("a player's own creatures are one click away; the GM has the initiative tracker for that", () => {
  const kael = creature("kael", { type: "character", hasPlayerOwner: true });
  const ash = creature("ash", { hasPlayerOwner: true });
  const ogre = creature("ogre");
  const dead = creature("dead");
  const combat = fight([{ actor: kael }, { actor: ogre }, { actor: dead, isDefeated: true }, { actor: creature("boss") }]);
  for (const actor of [ogre, kael]) assert.deepEqual(headsFor(actor, { user: { isGM: true }, combat, tokens: [{ actor: ogre, name: "ogre" }, { actor: kael, name: "Kael" }] }), []);
  const tokens = [{ actor: ash, name: "Ash" }, { actor: creature("other", { isOwner: false }), name: "x" }, { actor: kael, name: "Kael" }, { actor: kael, name: "Kael" }];
  assert.deepEqual(headsFor(ash, { user: { isGM: false, character: kael }, combat, tokens }).map((h) => [h.name, h.on]), [["Kael", false], ["Ash", true]], "your character comes first");
  assert.deepEqual(headsFor(kael, { user: { isGM: false, character: kael }, combat: null, tokens: tokens.slice(1) }), [], "nothing to switch to");
});

test("a world where players own the whole party: the faces are yours, not the other players' characters", () => {
  const kael = creature("kael", { type: "character" });
  const ash = creature("ash", { type: "character" });
  const cat = creature("cat", { type: "familiar" });
  const wolf = creature("wolf");
  const me = { id: "u1", isGM: false, character: kael };
  const users = [me, { id: "u2", isGM: false, character: ash }, { id: "u3", isGM: false, character: { ...ash, familiar: cat } }, { id: "gm", isGM: true, character: wolf }];
  const tokens = [kael, ash, cat, wolf].map((actor) => ({ actor, name: actor.name }));
  assert.deepEqual(headsFor(kael, { user: me, users, combat: null, tokens }).map((h) => h.name), ["kael", "wolf"]);
  assert.deepEqual(headsFor(ash, { user: me, users, combat: null, tokens }).map((h) => h.name), ["kael", "ash", "wolf"], "the one on the dock stays, say while covering for a player");
});

test("players learn the target's AC and DCs only when the world shares them", () => {
  const target = { actor: creature("ogre", { system: { attributes: { hp: { value: 1, max: 1 }, ac: { value: 26 } } }, saves: { fortitude: { mod: 18, dc: { value: 28 } }, reflex: { mod: 12, dc: { value: 22 } }, will: { mod: 15, dc: { value: 25 } } }, perception: { dc: { value: 25 } } }) };
  const from = { isFlanking: () => true };
  assert.deepEqual(targetFacts(from, target, { known: false }), { offGuard: true });
  const gm = targetFacts(from, target, { known: true });
  assert.equal(gm.ac, 24, "flanked: two lower than on its sheet");
  assert.deepEqual([gm.dcs.reflex, gm.dcs.perception, gm.lowSave], [22, 25, "reflex"]);
  target.actor.hasCondition = (slug) => slug === "off-guard";
  assert.equal(targetFacts(from, target, { known: true }).ac, 26, "the condition is already in its AC");
});

test("a moved dock can't leave the screen", () => {
  const view = { width: 1000, height: 800 };
  const home = { left: 100, top: 500, width: 800, height: 290 };
  assert.deepEqual(clampMove({ x: 50, y: -100 }, home, view), { x: 50, y: -100 });
  assert.deepEqual(clampMove({ x: 900, y: 400 }, home, view), { x: 100, y: 10 });
  assert.deepEqual(clampMove({ x: -900, y: -4000 }, home, view), { x: -100, y: -500 });
  assert.deepEqual(clampMove({ x: 5, y: 5 }, { left: 0, top: 0, width: 1200, height: 900 }, view), { x: 0, y: 0 }, "bigger than the screen: stay home");
});

test("the dock folds while others act and opens again on its turn", () => {
  const fold = createFold(false);
  assert.equal(fold.now("turn", { auto: true }), false);
  assert.equal(fold.now("wait", { auto: true }), true);
  assert.equal(fold.now("turn", { auto: true }), false);
  assert.equal(fold.now("wait", { auto: false }), false, "only with the setting on");
  for (const moment of ["explore", "init", "dying"]) assert.equal(fold.now(moment, { auto: true }), false);
});

test("opening it by hand lasts until the next turn, and is not remembered", () => {
  const fold = createFold(false);
  fold.now("wait", { auto: true });
  assert.equal(fold.toggle(), false, "nothing to remember");
  assert.equal(fold.now("wait", { auto: true }), false);
  fold.now("turn", { auto: true });
  assert.equal(fold.now("wait", { auto: true }), true);
});

test("a dock folded by hand stays folded on its turn", () => {
  const fold = createFold(false);
  fold.now("turn", { auto: true });
  assert.equal(fold.toggle(), true, "remember it");
  assert.equal(fold.folded, true);
  assert.equal(fold.now("wait", { auto: true }), true);
  assert.equal(fold.now("turn", { auto: true }), true);
});

test("it doesn't fold away while someone types in it", () => {
  const fold = createFold(false);
  fold.now("turn", { auto: true });
  assert.equal(fold.now("wait", { auto: true, busy: true }), false);
  assert.equal(fold.now("wait", { auto: true }), true);
});

test("flanking helps in melee only: the AC a bow or a ranged spell meets stays whole", () => {
  const target = { actor: creature("ogre", { system: { attributes: { hp: { value: 1, max: 1 }, ac: { value: 26 } } }, saves: {} }) };
  const facts = targetFacts({ isFlanking: () => true }, target, { known: true });
  assert.deepEqual([facts.ac, facts.rangedAc], [24, 26]);
});

test("next to act: the first after the one acting who still takes turns", () => {
  const [kael, ogre, boss] = [creature("kael"), creature("ogre"), creature("boss")];
  const gm = { isGM: true };
  const next = (who, entries, current = 0, user = gm) => upNext(who, fight(entries, { current }), user);
  const all = [{ actor: ogre }, { actor: kael }, { actor: boss }];
  assert.deepEqual([next(kael, all), next(boss, all), next(ogre, all)], [true, false, false], "the one acting isn't next");
  assert.equal(next(ogre, all, 2), true, "the round begins again");
  assert.equal(next(kael, [{ actor: ogre }, { actor: boss, isDefeated: true }, { actor: kael }]), true, "the defeated are passed over");
  assert.equal(next(kael, [{ actor: ogre }, { actor: kael, isDefeated: true }]), false);
  assert.equal(upNext(kael, fight(all, { started: false }), gm), false);
  assert.equal(upNext(kael, null, gm), false);
});

test("next to act: a player isn't told that a hidden creature comes first, the GM is", () => {
  const [kael, ogre, lurker] = [creature("kael"), creature("ogre"), creature("lurker")];
  const entries = [{ actor: ogre }, { actor: lurker, hidden: true }, { actor: kael }];
  assert.equal(upNext(kael, fight(entries), { isGM: false }), true, "as the tracker shows it to them");
  assert.equal(upNext(kael, fight(entries), { isGM: true }), false);
});
