// Reactions, a missed Strike's reroll and "You're next": what sets them off, and their cards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attackOffer, missedBy } from "../scripts/domain/attacks.js";
import { mainButton, onlyWaits, openCard } from "../scripts/domain/fold.js";
import { leavesReach, maybeStep, provokes, reachBetween } from "../scripts/domain/provoke.js";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
const settings = { incomingEnabled: true, reactionCards: true, strikeRerolls: "missed", nextTurnShow: true, dockEnabled: true, dockShow: true, combaterEnabled: true, actionTracker: false };
const modules = new Map();
const user = { id: "gm", isGM: true };
const metagame = { results: true, dcs: false };
globalThis.foundry = { ...globalThis.foundry, applications: { api: { ApplicationV2: class {} } }, utils: { escapeHTML: (text) => text } };
globalThis.Hooks ??= { callAll() {}, on() {} };
globalThis.game = {
  ...globalThis.game, user, modules, system: { id: "pf2e" }, combat: null, users: [], messages: { contents: [], get: () => null },
  settings: { get: (_id, key) => settings[key] },
  i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_all, name) => data[name]) },
  pf2e: { settings: { metagame }, system: { sluggify: (name) => name.toLowerCase().replaceAll(" ", "-") } },
};
const { noteMove, noteProvoking, reactionPrompts, skipReaction, waitingFor } = await import("../scripts/foundry/reactions.js");
const { answerReaction, reactionCard, reactionEntries } = await import("../scripts/ui/reactions.js");
const { aimOf, letGoOf, letGoOfFallen, targetRows } = await import("../scripts/ui/strike-target.js");
const { downedFoes, fightOverEntries } = await import("../scripts/ui/fight-over.js");
const { attackCard } = await import("../scripts/ui/attacks.js");
const { dockShows, nextEntries } = await import("../scripts/ui/next-up.js");

const GRID = { size: 100, distance: 5 };
const at = (x, y, size = 1, elevation = 0) => ({ x: x * 100, y: y * 100, width: size, height: size, elevation });
const path = (...points) => points.map(([x, y]) => ({ x: x * 100, y: y * 100 }));

test("reach counts squares: 0 on it, 5 beside it, and height too", () => {
  assert.equal(reachBetween(at(0, 0), at(0, 0), GRID), 0);
  assert.equal(reachBetween(at(0, 0), at(1, 1), GRID), 5);
  assert.equal(reachBetween(at(0, 0), at(2, 0), GRID), 10);
  assert.equal(reachBetween(at(0, 0, 2), at(2, 0), GRID), 5);
  assert.equal(reachBetween(at(0, 0, 1, 15), at(1, 0), GRID), 15);
});

test("leaving a square in reach provokes, walking up to it doesn't", () => {
  const me = at(5, 5);
  assert.equal(leavesReach(at(4, 5), path([4, 5], [0, 5]), me, 5, GRID), true);
  assert.equal(leavesReach(at(0, 5), path([0, 5], [4, 5]), me, 5, GRID), false);
  // Straight past in one drag.
  assert.equal(leavesReach(at(0, 4), path([0, 4], [10, 4]), me, 5, GRID), true);
  assert.equal(leavesReach(at(0, 5), path([0, 5], [4, 5]), me, 10, GRID), true);
  assert.equal(maybeStep(path([4, 5], [3, 5]), 100), true);
  assert.equal(maybeStep(path([4, 5], [2, 5]), 100), false);
});

test("ranged attacks and manipulate actions provoke, melee, damage and rerolls don't", () => {
  assert.equal(provokes({ type: "attack-roll", options: ["item:ranged"] }), "ranged");
  assert.equal(provokes({ type: "attack-roll", options: ["item:melee"] }), null);
  assert.equal(provokes({ type: "attack-roll", options: ["item:ranged"], reroll: true }), null);
  assert.equal(provokes({ type: "damage-roll", traits: ["manipulate"], item: "spell" }), null);
  assert.equal(provokes({ traits: ["concentrate", "manipulate"], item: "spell" }), "spell");
  assert.equal(provokes({ traits: ["concentrate"], item: "spell" }), null);
  assert.equal(provokes({ traits: ["manipulate"], item: "action" }), "action");
});

const scene = { grid: GRID };
const tokens = {};
globalThis.fromUuidSync = (uuid) => tokens[uuid] ?? null;
function creature(id, alliance, place, { reactive = false, conditions = [] } = {}) {
  const strike = { type: "strike", label: "Longsword", totalModifier: 15, ready: true, visible: true, canAttack: true, variants: [{}], item: { isMelee: true } };
  const actor = { uuid: `Actor.${id}`, id, type: "character", alliance, img: `${id}.webp`, isOwner: true, itemTypes: { feat: reactive ? [{ id: "rs", slug: null, name: "Reactive Strike" }] : [], action: [] }, system: { actions: [strike] }, getReach: () => 5, hasCondition: (slug) => conditions.includes(slug), items: new Map() };
  const token = { ...place, id: `t-${id}`, uuid: `Token.${id}`, name: id, actor, parent: scene, texture: {}, object: { visible: true } };
  tokens[token.uuid] = token;
  const combatant = { id: `c-${id}`, tokenId: token.id, actorId: id, actor, token, flags: {}, initiative: 10, isOwner: true, setFlag(scope, key, value) { this.flags[scope] = { [key]: value }; } };
  return combatant;
}
function fight(...list) {
  const combatants = Object.assign([...list], { get: (id) => list.find((one) => one.id === id) });
  globalThis.game.combat = { id: `k${Math.random()}`, started: true, round: 1, turn: 0, turns: list, combatants, combatant: list[0] };
  for (const one of list) one.combat = globalThis.game.combat;
  return globalThis.game.combat;
}
const away = (id = "m1", extra = {}) => ({ id, origin: { x: 400, y: 500 }, destination: { x: 100, y: 500 }, passed: { waypoints: [] }, ...extra });

test("without Combater, an enemy walking away gives Reactive Strike, once, until the turn is over", () => {
  const goblin = creature("goblin", "opposition", at(4, 5));
  const valeros = creature("valeros", "party", at(5, 5), { reactive: true });
  const combat = fight(goblin, valeros, creature("seoni", "party", at(5, 4)));
  assert.equal(noteMove(goblin.token, away("m0", { method: "undo" })), false);
  assert.equal(noteMove(goblin.token, away("m0", { passed: { waypoints: [{ x: 100, y: 500, action: "blink" }] } })), false);
  assert.equal(noteMove(valeros.token, away("m0")), false, "not its turn");
  assert.equal(noteMove(goblin.token, away()), true);
  const [prompt, ...others] = reactionPrompts();
  assert.equal(others.length, 0);
  assert.equal(prompt.state, "pending");
  assert.equal(prompt.sentence, "goblin moves while in reach.");
  assert.deepEqual(prompt.options[0].strikes, [{ id: "0", label: "Longsword", bonus: 15 }]);
  skipReaction(prompt);
  assert.equal(reactionPrompts()[0].state, "skipped");
  assert.equal(noteMove(goblin.token, away("m2", { chain: ["m1"] })), false, "the same drag");
  assert.equal(noteMove(goblin.token, away("m3")), true, "another move");
  assert.equal(reactionPrompts()[0].state, "pending");
  combat.combatant = valeros;
  assert.deepEqual(reactionPrompts(), []);
});

test("nobody is asked who can't react, or about what they can't see", () => {
  const goblin = creature("goblin", "opposition", at(4, 5));
  fight(goblin, creature("out", "party", at(5, 5), { reactive: true, conditions: ["unconscious"] }));
  assert.equal(noteMove(goblin.token, away()), false);
  fight(goblin, creature("valeros", "party", at(5, 5), { reactive: true }));
  user.isGM = false;
  goblin.token.hidden = true;
  assert.equal(noteMove(goblin.token, away()), false);
  goblin.token.hidden = false;
  user.isGM = true;
  settings.reactionCards = false;
  assert.equal(noteMove(goblin.token, away()), false);
  settings.reactionCards = true;
  modules.set("pf2e-reaction", { active: true });
  assert.equal(noteMove(goblin.token, away()), false, "PF2e Reaction has reminders of its own");
  modules.clear();
});

test("a spell cast in reach, and the attack that is part of it, ask once", () => {
  const seoni = creature("seoni", "party", at(4, 5));
  fight(seoni, creature("guard", "opposition", at(5, 5), { reactive: true }));
  const item = { uuid: "Item.ray", type: "spell", system: { traits: { value: ["manipulate"] } } };
  assert.equal(noteProvoking({ id: "a", token: seoni.token, item, flags: { pf2e: {} } }), true);
  assert.equal(noteProvoking({ id: "b", token: seoni.token, item, flags: { pf2e: { context: { type: "spell-attack-roll", options: ["item:ranged"] } } } }), false);
  assert.match(reactionPrompts()[0].sentence, /casts a spell/);
});

test("whom an attack is for: those in reach, the rest under a line, or nobody", () => {
  const foe = (id, near) => ({ token: { id }, name: id, img: "", distance: "5 ft", near });
  const html = targetRows([foe("goblin", true), foe("archer", false)]);
  assert.match(html, /goblin.*Out of reach or range.*archer.*Roll without a target/s);
  assert.doesNotMatch(targetRows([foe("goblin", true)]), /Out of reach/);
});

test("a target that is down, out of reach or an ally asks again, a living foe in reach doesn't", () => {
  const from = { actor: { isAllyOf: (actor) => actor.side === "gm" } };
  const token = (id, extra = {}) => ({ id, near: true, actor: { side: "pc", ...extra } });
  const near = (one) => one.near;
  const foe = token("valeros"), corpse = token("seoni", { isDead: true });
  assert.deepEqual(aimOf(from, [foe], near), { dead: [], asks: false });
  assert.deepEqual(aimOf(from, [], near), { dead: [], asks: true });
  assert.deepEqual(aimOf(from, [corpse], near), { dead: [corpse], asks: true });
  assert.deepEqual(aimOf(from, [corpse, foe], near), { dead: [corpse], asks: false }, "the living one is still aimed at");
  assert.equal(aimOf(from, [{ ...foe, near: false }], near).asks, true);
  assert.equal(aimOf(from, [token("goblin", { side: "gm" })], near).asks, true);
});

test("a confused creature is not asked again about an ally in reach", () => {
  const from = { actor: { isAllyOf: () => true, hasCondition: (slug) => slug === "confused" } };
  const friend = { id: "fumbus", near: true, actor: {} };
  const near = (one) => one.near;
  assert.equal(aimOf(from, [friend], near).asks, false);
  assert.equal(aimOf(from, [{ ...friend, near: false }], near).asks, true, "out of reach still asks");
});

test("the GM's targets don't outlast a monster's turn, a player's and those for a character do", () => {
  const goblin = creature("goblin", "opposition", at(4, 5)), valeros = creature("valeros", "party", at(5, 5));
  valeros.actor.hasPlayerOwner = true;
  const combat = fight(goblin, valeros);
  settings.askTarget = true;
  const gone = [];
  user.targets = new Set([{ setTarget: (on) => gone.push(on) }]);
  letGoOf(combat, { combatantId: valeros.id });
  assert.deepEqual(gone, []);
  user.isGM = false;
  letGoOf(combat, { combatantId: goblin.id });
  assert.deepEqual(gone, []);
  user.isGM = true;
  letGoOf(combat, { combatantId: goblin.id });
  assert.deepEqual(gone, [false]);
  user.targets = new Set();
});

test("a creature that falls is no longer aimed at", () => {
  const goblin = creature("goblin", "opposition", at(4, 5)), valeros = creature("valeros", "party", at(5, 5));
  fight(goblin, valeros);
  settings.askTarget = true;
  const gone = [];
  const token = (one) => ({ actor: one.actor, setTarget: () => gone.push(one.id) });
  user.targets = new Set([token(goblin), token(valeros)]);
  letGoOfFallen(goblin.actor);
  assert.deepEqual(gone, []);
  goblin.actor.isDead = true;
  letGoOfFallen(goblin.actor);
  assert.deepEqual(gone, ["c-goblin"]);
  user.targets = new Set();
});

test("the last enemy down offers to end the encounter, to the GM, until closed", async () => {
  const goblin = creature("goblin", "opposition", at(4, 5)), archer = creature("archer", "opposition", at(8, 5)), valeros = creature("valeros", "party", at(5, 5));
  const combat = fight(valeros, goblin, archer);
  let ended = 0;
  combat.endCombat = () => { ended += 1; };
  goblin.actor.isDead = true;
  assert.equal(downedFoes(combat), null, "one still stands");
  archer.isDefeated = true;
  const [entry] = fightOverEntries(() => true, combat);
  assert.match(entry.html, /The fight is won.*All 2 enemies are down.*End encounter/s);
  await entry.does();
  assert.equal(ended, 1);
  assert.deepEqual(fightOverEntries((key) => key !== entry.key, combat), []);
  user.isGM = false;
  assert.deepEqual(fightOverEntries(() => true, combat), []);
  user.isGM = true;
  assert.equal(downedFoes({ ...combat, started: false }), null);
  assert.equal(downedFoes(fight(valeros)), null, "nobody to beat");
});

test("with Combater its prompts are shown, and nothing is watched here", async () => {
  const goblin = creature("goblin", "opposition", at(4, 5)), valeros = creature("valeros", "party", at(5, 5), { reactive: true });
  fight(goblin, valeros);
  const skipped = [];
  const options = [{ reactionId: "nd", slug: "nimble-dodge", name: "Nimble Dodge", certain: true, note: "+2 AC turns this hit into a miss.", trigger: "", target: "", targetTokenId: null, strikes: [] }];
  const prompt = { messageId: "m", combatantId: valeros.id, state: "pending", usedName: "", sentence: "goblin hits valeros.", asked: true, options };
  modules.set("pf2e-combater", { active: true, api: { turn: { reactionPrompts: () => [prompt], skipReactionPrompt: (...args) => skipped.push(args) } } });
  assert.equal(noteMove(goblin.token, away()), false);
  const shows = () => true;
  const [entry] = reactionEntries(shows, () => true);
  assert.match(entry.html, /Nimble Dodge/);
  assert.match(entry.html, /turns this hit into a miss/);
  entry.does("skipReaction", null, { dataset: {} });
  assert.deepEqual(skipped, [["m", valeros.id]]);
  // Its key, or its button on the dock, is the same as Use on the card, also with the cards off.
  const used = [];
  game.modules.get("pf2e-combater").api.turn.useReactionPrompt = async (...args) => used.push(args);
  settings.reactionCards = false;
  assert.equal(waitingFor(valeros.actor, "other"), null);
  assert.equal(answerReaction(goblin.actor, "nd"), undefined, "someone else's");
  assert.equal(await answerReaction(valeros.actor, "nd", null, null), true);
  settings.reactionCards = true;
  assert.deepEqual(used.map(([message, who, reaction]) => [message, who, reaction]), [["m", valeros.id, "nd"]]);
  prompt.state = "used";
  assert.equal(answerReaction(valeros.actor, "nd"), undefined, "answered already: a plain use");
  prompt.state = "pending";
  // Shield Block has the damage and the shield on a card of its own.
  prompt.options = [{ ...options[0], slug: "shield-block" }];
  assert.deepEqual(reactionEntries(shows, () => true), []);
  prompt.options = options;
  const [waits] = reactionEntries(shows, () => false);
  assert.match(waits.html, /Deciding/);
  assert.equal(onlyWaits(waits.html, "react"), true);
  user.isGM = false;
  assert.deepEqual(reactionEntries(shows, () => false), []);
  user.isGM = true;
  // An older one keeps them in the chat.
  modules.set("pf2e-combater", { active: true, api: { turn: {} } });
  assert.deepEqual(reactionPrompts(), []);
  modules.clear();
});

test("the card: a button per weapon, the rest behind Other", () => {
  const strikes = ["Longsword", "Fist", "Dagger", "Axe"].map((label, i) => ({ id: String(i), label, bonus: 9 - i }));
  const card = { id: "react-1", actor: "Actor.v" };
  const prompt = { state: "pending", sentence: "goblin moves while in reach.", options: [{ reactionId: "rs", name: "Reactive Strike", certain: true, note: "", trigger: "", strikes: strikes.slice(0, 2) }] };
  const few = reactionCard(card, prompt, { role: "own", name: "Valeros", img: "v.webp" });
  assert.match(few, /Longsword \+9/);
  assert.match(few, /Fist \+8/);
  assert.doesNotMatch(few, /Other/);
  assert.match(few, /data-tooltip="No multiple attack penalty"/);
  assert.doesNotMatch(few, /<small>No multiple/);
  assert.equal(mainButton(few), 1);
  prompt.options[0].strikes = strikes;
  const many = reactionCard(card, prompt, { role: "gm", name: "Guard", img: "v.webp" });
  assert.match(many, /Other…/);
  assert.doesNotMatch(many, /Dagger/);
  assert.match(many, /Guard: goblin moves/);
});

test("a missed Strike offers the reroll; hidden results only with a card every time", () => {
  const miss = { outcome: "failure" }, hit = { outcome: "success" };
  assert.deepEqual(attackOffer(miss, { known: true, rerolls: 1 }), { reroll: true, damage: false });
  assert.equal(attackOffer(miss, { known: true, rerolls: 0 }), null);
  assert.equal(attackOffer(hit, { known: true, rerolls: 1 }), null);
  assert.equal(attackOffer(miss, { known: false, rerolls: 1 }), null);
  assert.deepEqual(attackOffer(hit, { known: false, rerolls: 1, always: true }), attackOffer(miss, { known: false, rerolls: 1, always: true }));
  assert.deepEqual(attackOffer({ ...hit, rerolled: true }, { known: true }), { reroll: false, damage: true });
  assert.deepEqual(attackOffer({ ...hit, reaction: true }, { known: true, rerolls: 1 }), { reroll: false, damage: true });
  assert.equal(attackOffer({ ...hit, reaction: true, damaged: true }, { known: true }), null);
  assert.equal(attackOffer({ ...hit, reaction: true }, { known: false }), null);
  assert.deepEqual(attackOffer(hit, { known: true, everyHit: true }), { reroll: false, damage: true });
  assert.equal(attackOffer(hit, { known: false, everyHit: true }), null, "a card after a hit alone would tell");
  assert.equal(attackOffer({ ...hit, strike: false }, { known: true, everyHit: true }), null);
  assert.equal(attackOffer({ ...hit, damaged: true }, { known: true, everyHit: true }), null);
  assert.equal(missedBy({ outcome: "failure", total: 16, dc: 18 }), 2);
  assert.equal(missedBy({ outcome: "failure", total: 20, dc: 18 }), null);
});

test("a hidden result shows neither by its words nor by its color", () => {
  const card = { id: "attack-1", actor: "Actor.v" };
  const view = { offer: { reroll: true, damage: false }, by: 2, from: "Valeros", to: "Crocodile", rerolls: [{ resource: "hero-points", left: 2 }], mine: true };
  const html = (outcome, known) => attackCard(card, { outcome, total: 16, name: "Longsword", img: "l.webp" }, { ...view, known });
  assert.equal(html("failure", false), html("success", false));
  assert.doesNotMatch(html("failure", false), /docker-in-bad|docker-in-tone|failure|Missed/);
  assert.match(html("failure", true), /Missed by 2/);
  assert.match(html("failure", true), /Degree\.Attack\.failure/, "Miss, in the system's words");
  assert.match(html("failure", true), /2 Hero Points left/);
});

test("you're next: a line for the player, never the open card", () => {
  const goblin = creature("goblin", "opposition", at(4, 5)), valeros = creature("valeros", "party", at(5, 5));
  fight(goblin, valeros);
  const mine = (actor) => actor === valeros.actor;
  assert.deepEqual(nextEntries(() => true, mine), [], "not for the GM");
  user.isGM = false;
  const [entry] = nextEntries(() => true, mine);
  assert.match(entry.html, /You(&#39;|&#x27;|')re next/);
  assert.match(entry.html, /after goblin/);
  assert.equal(onlyWaits(entry.html, "next"), true);
  assert.equal(openCard({}, [{ key: entry.key, waiting: true, settled: true }]).open, null);
  dockShows(valeros.actor.uuid);
  assert.deepEqual(nextEntries(() => true, mine), [], "the dock says it already");
  dockShows(goblin.actor.uuid);
  assert.equal(nextEntries(() => true, mine).length, 1, "another creature is on the dock");
  dockShows(null);
  goblin.token.playersCanSeeName = false;
  assert.match(nextEntries(() => true, mine)[0].html, /after goblin/, "the system's token name setting is off");
  globalThis.game.pf2e.settings.tokens = { nameVisibility: true };
  assert.doesNotMatch(nextEntries(() => true, mine)[0].html, /after goblin/);
  delete globalThis.game.pf2e.settings.tokens;
  globalThis.game.combat.combatant = valeros;
  assert.deepEqual(nextEntries(() => true, mine), []);
  user.isGM = true;
});
