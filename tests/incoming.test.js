// Saves asked of targeted creatures: what the chat adds up to, and the cards above the dock.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
CONFIG.PF2E = { ...CONFIG.PF2E, saves: { fortitude: "Fortitude", reflex: "Reflex", will: "Will" } };
globalThis.game = { ...globalThis.game, i18n: { localize: (key) => key.split(".").slice(2).join(".") || key, format: (key, data) => `${key.split(".").slice(2).join(".")}(${Object.values(data).join("|")})` } };
const { basicShare, blockedDamage, cardDone, dieNeeded, hitsOf, incomingCards, stepOf, undecided } = await import("../scripts/domain/incoming.js");
const { helperRow, rollDamage, rollSave } = await import("../scripts/foundry/incoming.js");
const { gmCard, hitCard, playerCard } = await import("../scripts/ui/incoming.js");

const reflex = { type: "reflex", dc: 24, basic: true };
const fireball = (id, extra = {}) => ({ kind: "card", id, item: "fireball", name: "Fireball", img: null, saves: [reflex], targets: [{ actor: "val" }, { actor: "dog" }], damaging: true, ...extra });
const save = (actor, outcome, extra = {}) => ({ kind: "save", id: `s-${actor}`, actor, type: "reflex", item: "fireball", card: null, total: 25, outcome, ...extra });
const damage = (id, extra = {}) => ({ kind: "damage", id, item: "fireball", ...extra });
const steps = (card) => Object.fromEntries(card.rows.map((row) => [row.actor, stepOf(card, row)]));

test("a basic save leaves none, half, all or double; a legendary one halves a failure", () => {
  assert.deepEqual(["criticalSuccess", "success", "failure", "criticalFailure"].map((o) => basicShare(o)), [0, 0.5, 1, 2]);
  assert.equal(basicShare("failure", { spared: true }), 0.5);
  assert.equal(basicShare("criticalFailure", { spared: true }), 2);
  assert.equal(basicShare(null), null);
  assert.deepEqual([dieNeeded(24, 14), dieNeeded(10, 14), dieNeeded(40, 5), dieNeeded(NaN, 5)], [10, 2, 20, null]);
});

test("a target rolls, waits for the damage, takes it, and is done", () => {
  const facts = [fireball("m1")];
  const now = () => steps(incomingCards(facts)[0]);
  assert.deepEqual(now(), { val: "roll", dog: "roll" });
  facts.push(save("val", "success"));
  assert.deepEqual(now(), { val: "wait", dog: "roll" });
  facts.push(damage("d1"));
  assert.deepEqual(now(), { val: "take", dog: "roll" });
  facts.push({ kind: "taken", actor: "val", item: "fireball", damage: null }, save("dog", "criticalSuccess"));
  assert.deepEqual(now(), { val: "done", dog: "done" });
  assert.ok(cardDone(incomingCards(facts)[0]));
});

test("cast twice, each roll and each damage belongs to its own card", () => {
  const cards = incomingCards([fireball("m1"), damage("d1"), fireball("m2"), save("val", "failure", { card: "m1" }), save("dog", "failure"), damage("d2"), { kind: "taken", actor: "val", item: "fireball", damage: "d1" }]);
  assert.deepEqual(cards.map(steps), [{ val: "done", dog: "roll" }, { val: "roll", dog: "take" }]);
  assert.deepEqual(cards.map((card) => card.damage.id), ["d1", "d2"]);
});

test("others' rolls, other saves and a cast on nobody are left out", () => {
  const [card] = incomingCards([fireball("m1"), save("rat", "failure"), save("val", "failure", { type: "will" }), fireball("m2", { targets: [] }), save("val", "failure"), damage("d1")]);
  assert.deepEqual(steps(card), { val: "roll", dog: "roll" });
  assert.equal(card.damage, null);
});

test("a reroll replaces the save", () => {
  const [card] = incomingCards([fireball("m1"), save("val", "failure"), save("val", "success", { card: "m1", total: 30 })]);
  assert.equal(card.rows[0].save.total, 30);
});

test("saves and damage that Toolbelt keeps on its cards count too", () => {
  const [card] = incomingCards([fireball("m1", { targets: [{ actor: "val", save: { type: "reflex", outcome: "failure", total: 12 } }, { actor: "dog" }] }), damage("d1", { applied: ["val"], targets: [{ actor: "val", save: null }, { actor: "dog", save: { type: "reflex", outcome: "success", total: 26 } }] })]);
  assert.deepEqual(steps(card), { val: "done", dog: "take" });
  // Its area template picks the targets after the cast, and the damage takes them along.
  const [later] = incomingCards([fireball("m1", { targets: [] }), damage("d1", { targets: [{ actor: "val", save: null }] }), save("val", "failure")]);
  assert.deepEqual(steps(later), { val: "take" });
});

test("no damage to come: rolled is done", () => {
  const [card] = incomingCards([fireball("m1", { damaging: false, saves: [{ type: "will", dc: 20, basic: false }] }), save("val", "failure", { type: "will" })]);
  assert.equal(stepOf(card, card.rows[0]), "done");
});

const view = { caster: "Ogre", name: "Valeros", known: true, dc: true, need: 10, mods: ["+14"], amounts: [{ share: 0.5, total: 11 }], rerolls: [] };

test("a player's card shows the DC and what is needed only when they may know", () => {
  const [card] = incomingCards([fireball("m1")]);
  const open = playerCard(card, card.rows[0], view);
  assert.match(open, /Dc\(Reflex\|24\)/);
  assert.match(open, /Need\(10\)/);
  assert.match(open, /data-in="roll"/);
  const closed = playerCard(card, card.rows[0], { ...view, dc: false, need: null });
  assert.doesNotMatch(closed, /24|Need/);
});

test("after rolling: the degree and the damage it leaves, or every choice when the degree is hidden", () => {
  const [card] = incomingCards([fireball("m1"), save("val", "success"), damage("d1")]);
  assert.match(playerCard(card, card.rows[0], view), /Degree\.success.*data-share="0\.5".*Apply\(11\)|data-share="0\.5".*Take\(11\)/s);
  const hidden = playerCard(card, card.rows[0], { ...view, known: false, amounts: [1, 0.5, 2].map((share) => ({ share, total: 5 })) });
  assert.doesNotMatch(hidden, /Degree|docker-in-good/);
  assert.equal(hidden.split('data-in="take"').length, 4);
});

test("the GM's card counts, rolls for NPCs, damages them and reminds players", () => {
  const names = { val: "<Val>", dog: "Dog" };
  const about = { dog: { img: "", conditions: [], amounts: [[1, 21], [0.5, 10], [2, 42]].map(([share, total]) => ({ share, total, why: [], sure: true, hp: { now: 6, then: 0, max: 6 } })), took: null, undoable: false } };
  const gm = (facts, waitingFor = []) => gmCard(incomingCards(facts)[0], { caster: "Ogre", names, npcs: new Set(["dog"]), waitingFor, about });
  const start = gm([fireball("m1")], [{ actor: "val", name: "<Val>" }]);
  assert.match(start, /Count\(0\|2\)/);
  assert.match(start, /data-in="npcs"/);
  assert.match(start, /data-in="remind"/);
  assert.doesNotMatch(start, /data-in="hurt"|<Val>/);
  const later = gm([fireball("m1"), save("dog", "failure"), damage("d1")]);
  assert.match(later, /Count\(1\|2\)/);
  assert.match(later, /data-in="takeRow" data-row="dog" data-share="1"/);
  assert.match(later, /6 → 0 Hp/);
  assert.match(later, /data-share="0\.5"[^>]*HalfOf\(10\)[^>]*>½.*data-share="2"[^>]*DoubleOf\(42\)[^>]*>×2/s);
  assert.doesNotMatch(later, /data-in="npcs"/);
});

test("Toolbelt's row of a creature among others of its name", () => {
  const goblin = (uuid, own, players) => ({ uuid, name: "Goblin", own, players });
  const targets = [goblin("a", false, false), { uuid: "x", name: "Rat", own: true, players: true }, goblin("b", true, true), goblin("c", false, false)];
  const at = (isGM) => {
    game.user = { isGM };
    return ["a", "b", "c", "x", "none"].map((uuid) => helperRow(targets, uuid));
  };
  assert.deepEqual(at(false), [1, 0, 2, 0, -1]);
  assert.deepEqual(at(true), [0, 2, 1, 0, -1]);
});

test("a Shield Block: hardness comes off, creature and shield take the rest", () => {
  const shield = { hardness: 5, hp: 20, bt: 10 };
  assert.deepEqual(blockedDamage(12, shield), { left: 7, shieldHp: 13, fate: null });
  assert.deepEqual(blockedDamage(15, shield), { left: 10, shieldHp: 10, fate: "Broken" });
  assert.deepEqual(blockedDamage(40, shield), { left: 35, shieldHp: 0, fate: "Destroyed" });
  assert.deepEqual(blockedDamage(4, shield), { left: 0, shieldHp: 20, fate: null });
});

test("a hit is taken once: by the roll the dock names, else the latest one of that weapon", () => {
  const strike = (id, extra = {}) => ({ kind: "damage", id, item: "jaws", hit: { actor: "val", total: 9 }, ...extra });
  const taken = (damage, actor = "val") => ({ kind: "taken", actor, item: "jaws", damage });
  const state = (facts) => hitsOf(facts).map((hit) => hit.taken);
  assert.deepEqual(state([strike("a"), strike("b"), taken("a")]), [true, false]);
  assert.deepEqual(state([strike("a"), strike("b"), taken(null)]), [false, true]);
  assert.deepEqual(state([strike("a"), taken(null, "dog")]), [false]);
  assert.deepEqual(state([strike("a", { applied: ["val"] }), damage("d")]), [true]);
});

test("the hit's card offers the block and says what it does to the shield", () => {
  const [hit] = hitsOf([{ kind: "damage", id: "a", item: "jaws", hit: { actor: "val", total: 15, name: "Jaws", img: null } }]);
  const shield = { name: "<Steel>", hardness: 5, hp: 20, bt: 10 };
  const shares = [[1, 15], [0.5, 7], [2, 30]].map(([share, total]) => ({ share, total, why: [], sure: true, hp: { now: 40, then: 40 - total, max: 50 } }));
  const more = { shares, after: (loss) => ({ hp: { now: 40, then: 40 - loss, max: 50 }, life: null }) };
  const html = hitCard(hit, { caster: "Dog", name: "Valeros", shield, spent: false, ...more });
  assert.match(html, /40 <s>→<\/s> <b>30<\/b>/, "what the block leaves");
  assert.match(html, /data-in="block".*Block\(10\).*data-in="unblocked".*(?:Take|Apply)\(15\).*HalfOf\(7\).*DoubleOf\(30\).*ShieldHp\(5\|20\|10\).*ShieldBroken/s);
  assert.doesNotMatch(html, /<Steel>|ReactionSpent/);
  assert.match(hitCard(hit, { caster: "", name: "Valeros", shield, spent: true, ...more }), /ReactionSpent/);
  assert.doesNotMatch(hitCard({ ...hit, taken: true }, { caster: "Dog", name: "Valeros", shield: null }), /data-in="(block|unblocked)"/);
});

test("a failed save with no damage to come waits for a reroll, or for being kept", () => {
  const fear = (outcome) => {
    const [card] = incomingCards([fireball("m1", { damaging: false, saves: [{ type: "will", dc: 20, basic: false }] }), save("val", outcome, { type: "will" })]);
    return [card, card.rows[0]];
  };
  const waits = (outcome, how) => undecided(...fear(outcome), { rerolls: true, known: true, ...how });
  assert.deepEqual(["criticalFailure", "failure", "success"].map((o) => waits(o)), [true, true, false]);
  assert.equal(waits("failure", { rerolls: false }), false);
  // Waiting only on a failure would give a hidden degree away.
  assert.equal(waits("success", { known: false }), true);
  const [card] = incomingCards([fireball("m1"), save("val", "failure")]);
  assert.equal(undecided(card, card.rows[0], { rerolls: true, known: true }), false);

  const both = { ...view, rerolls: [{ resource: "hero-points", left: 2 }, { resource: "mythic-points", left: 1 }] };
  const html = playerCard(...fear("failure"), both);
  assert.match(html, /data-resource="hero-points".*data-resource="mythic-points".*Keep.*Left\.hero-points\.Many\(2\) · Left\.mythic-points\.One\(1\)/s);
  assert.doesNotMatch(playerCard(...fear("success"), both), /Keep/);
  assert.doesNotMatch(playerCard(...fear("failure"), view), /Keep|data-in="reroll"/);
});

test("a save Afflictioner asks for: the creature's next one against a trait, asked again or over", () => {
  const ask = (id, extra = {}) => ({ kind: "card", id, item: null, affliction: "venom", saves: [{ type: "fortitude", dc: 18, basic: false }], targets: [{ actor: "val" }], damaging: false, ...extra });
  const roll = (outcome, extra = {}) => ({ kind: "save", id: outcome, actor: "val", type: "fortitude", item: null, card: null, trait: true, total: 20, outcome, ...extra });
  const [card] = incomingCards([ask("m1"), roll("success", { trait: false }), roll("failure"), roll("success")]);
  assert.equal(card.rows[0].save.outcome, "failure");
  assert.ok(cardDone(card));
  assert.deepEqual(incomingCards([ask("m1"), ask("m2")]).map(({ id }) => id), ["m2"]);
  assert.deepEqual(incomingCards([ask("m1"), roll("failure"), ask("m2"), roll("success")]).map((c) => c.rows[0].save.outcome), ["failure", "success"]);
  assert.deepEqual([incomingCards([ask("m1", { gone: true })]).length, incomingCards([ask("m1", { gone: true }), roll("success")]).length], [0, 1]);
});

test("Area Fire's save card takes its own damage, not that of a Strike with the same weapon", () => {
  const fire = fireball("c1", { item: "gun", damaging: false, area: true });
  const strike = damage("d1", { item: "gun", strike: true });
  const [waiting] = incomingCards([fire, save("val", "failure", { item: "gun" }), strike]);
  assert.equal(waiting.damage, null);
  assert.deepEqual(steps(waiting), { val: "wait", dog: "roll" });
  const [hurt] = incomingCards([fire, save("val", "failure", { item: "gun" }), damage("d2", { item: "gun", strike: false }), strike]);
  assert.equal(hurt.damage.id, "d2");
  assert.deepEqual(steps(hurt), { val: "take", dog: "roll" });
});

/** Rolls a save under both kinds of system setting: the keys each way of rolling got. `helper`: Toolbelt has a button for it. */
async function keysFor(t, { windows, helper, event = null, quick = false }) {
  const got = [];
  const only = ({ shiftKey, ctrlKey, metaKey }) => ({ shiftKey, ctrlKey, metaKey });
  const button = { dispatchEvent: (click) => got.push(only(click)) };
  const row = { querySelector: (selector) => (selector === ".name" ? { textContent: "Dog" } : button) };
  const token = { uuid: "dog", name: "Dog", isOwner: true, actor: { saves: { reflex: { check: { roll: ({ event, messageMode }) => { assert.equal(messageMode, "gm", "seen by whom the chat is set to"); got.push(only(event)); } } } } } };
  const had = { game: globalThis.game, ui: globalThis.ui, from: globalThis.fromUuidSync, MouseEvent: globalThis.MouseEvent, document: globalThis.document };
  t.after(() => { globalThis.game = had.game; globalThis.ui = had.ui; globalThis.fromUuidSync = had.from; globalThis.MouseEvent = had.MouseEvent; globalThis.document = had.document; });
  globalThis.game = { ...had.game, user: { isGM: true, settings: { showCheckDialogs: windows } }, settings: { get: () => "gm" }, modules: new Map([["pf2e-toolbelt", { active: true }]]) };
  globalThis.ui = { chat: { element: { querySelectorAll: () => [row], querySelector: () => ({ querySelector: () => button }) } } };
  globalThis.document = { querySelector: () => null };
  globalThis.fromUuidSync = () => token;
  globalThis.MouseEvent = class { constructor(type, init) { Object.assign(this, init); } };
  const message = { id: "m1", flags: helper ? { "pf2e-toolbelt": { targetHelper: { targets: ["dog"] } } } : {} };
  await rollSave({ id: "m1", message }, { token }, { type: "reflex", dc: 20 }, { event, quick });
  rollDamage({ id: "m1" }, event);
  return got;
}

test("a card's rolls follow Shift and Ctrl, and rolling for NPCs opens no window, with Toolbelt or without", async (t) => {
  const none = { shiftKey: false, ctrlKey: false, metaKey: false };
  for (const helper of [true, false]) {
    for (const event of [none, { ...none, shiftKey: true }, { ...none, ctrlKey: true }]) {
      assert.deepEqual(await keysFor(t, { windows: true, helper, event }), [event, event]);
      // Shift skips the window for who has it on, and opens it for who doesn't.
      for (const windows of [true, false]) assert.deepEqual((await keysFor(t, { windows, helper, event, quick: true }))[0], { ...event, shiftKey: windows });
    }
  }
});
