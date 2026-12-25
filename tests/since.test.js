// "Since your last turn": what it lists, and above all what it must never say.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
const visioner = { active: false, api: { getVisibility: () => "observed" } };
globalThis.canvas = { tokens: { controlled: [], placeables: [] } };
globalThis.game = {
  system: { id: "pf2e" }, user: { id: "me", isGM: false }, modules: { get: (id) => (id === "pf2e-visioner" ? visioner : null) },
  pf2e: { settings: { tokens: { nameVisibility: true } } },
  i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) },
};
const { conditionMap, lasting, sinceRows } = await import("../scripts/domain/since.js");
const { knownSource } = await import("../scripts/foundry/since.js");
const { sinceCard } = await import("../scripts/ui/since.js");

const state = (hp, conditions = [], effects = {}) => ({ hp, conditions: conditionMap(conditions), effects });
const me = { name: "Valeros", hasPlayerOwner: true, getActiveTokens: () => [{ id: "me" }] };
/** A visible goblin's attack that everyone may know about; `change` breaks one thing. */
const attack = ({ token = {}, actor = {}, message = {} } = {}) => {
  const who = { name: "Goblin Boss in Disguise", hasPlayerOwner: false, hasCondition: () => false, ...actor };
  return { visible: true, isContentVisible: true, actor: who, token: { id: "gob", name: "Goblin", hidden: false, playersCanSeeName: true, texture: { src: "gob.webp" }, object: { visible: true }, actor: who, ...token }, ...message };
};
beforeEach(() => {
  game.user.isGM = false;
  game.pf2e.settings.tokens.nameVisibility = true;
  visioner.active = false;
});

test("a creature the player saw is named, by its token and not by its actor", () => {
  assert.deepEqual(knownSource(attack(), me), { by: "Goblin", img: "gob.webp" });
});

test("nobody is named whom the player couldn't see, or whose name they don't know", () => {
  const unknown = {
    "a roll only the GM sees": { message: { visible: false } },
    "a blind roll": { message: { isContentVisible: false } },
    "a token the GM hid": { token: { hidden: true } },
    "a name the players don't know": { token: { playersCanSeeName: false } },
    "a token out of sight": { token: { object: { visible: false } } },
    "a token that isn't on the canvas": { token: { object: null } },
    "a hidden creature": { actor: { hasCondition: (slug) => slug === "hidden" } },
    "an undetected creature": { actor: { hasCondition: (slug) => slug === "undetected" } },
    "an unnoticed creature": { actor: { hasCondition: (slug) => slug === "unnoticed" } },
  };
  for (const [what, change] of Object.entries(unknown)) assert.equal(knownSource(attack(change), me), null, what);
  assert.equal(knownSource({ ...attack(), token: null }, me), null, "without a token there is only the actor's own name");
});

test("Visioner's word counts too, and so does its silence", () => {
  visioner.active = true;
  for (const state of ["hidden", "undetected", "unnoticed"]) {
    visioner.api.getVisibility = () => state;
    assert.equal(knownSource(attack(), me), null, state);
  }
  visioner.api.getVisibility = () => { throw Error("broken"); };
  assert.equal(knownSource(attack(), me), null, "not known: not named");
  visioner.api.getVisibility = () => "observed";
  assert.equal(knownSource(attack(), me).by, "Goblin");
});

test("a friend is named; the GM sees everyone", () => {
  assert.equal(knownSource(attack({ actor: { hasPlayerOwner: true }, token: { name: "Kyra", playersCanSeeName: false, object: null } }), me).by, "Kyra");
  game.user.isGM = true;
  assert.equal(knownSource(attack({ token: { hidden: true } }), me).by, "Goblin");
});

test("damage nobody can be named for is an amount, and what isn't explained says nothing of where it came from", () => {
  const rows = sinceRows({ before: state(50), now: state(31), hits: [{ amount: 14, hp: 14, by: "", what: "" }] });
  assert.deepEqual(rows.map(({ amount, by, what, other }) => [amount, by, what, Boolean(other)]), [[14, "", "", false], [5, "", "", true]]);
  const html = sinceCard({ id: "x", actor: "a" }, { name: "Valeros", img: "v.webp", hp: { value: 31, max: 52 }, first: false, round: 3, rows });
  assert.match(html, /Damage<\/span><b class="docker-in-bad">−14 HP/);
  assert.match(html, /Other changes<\/span><b class="docker-in-bad">−5 HP/);
});

test("being noticed, or no longer hidden, is never on the list", () => {
  const conditions = ["observed", "hidden", "undetected", "unnoticed"].map((slug) => ({ slug, label: slug, img: "" }));
  assert.deepEqual(sinceRows({ before: state(10, conditions), now: state(10) }), []);
  assert.deepEqual(sinceRows({ before: state(10), now: state(10, conditions) }), []);
});

test("hits of the same kind are one row; temporary hit points count as damage and aren't counted again", () => {
  const hits = [{ amount: 6, hp: 6, by: "Goblin", what: "Shortbow" }, { amount: 8, hp: 3, by: "Goblin", what: "Shortbow" }, { amount: -9, hp: -9, by: "Kyra", what: "Heal" }];
  const rows = sinceRows({ before: state(30), now: state(30), hits });
  assert.deepEqual(rows.map(({ amount, by, times }) => [amount, by, times]), [[14, "Goblin", 2], [-9, "Kyra", 1]]);
});

test("conditions: new, worse and over; Frightened fading isn't news", () => {
  const c = (slug, label, value = null) => ({ slug, label, value, img: "" });
  const before = state(9, [c("clumsy", "Clumsy 1", 1), c("frightened", "Frightened 1", 1), c("prone", "Prone")]);
  const rows = sinceRows({ before, now: state(9, [c("clumsy", "Clumsy 2", 2), c("grabbed", "Grabbed")]) });
  assert.deepEqual(rows.map(({ kind, name, more }) => [kind, name, Boolean(more)]), [["gained", "Clumsy 2", true], ["gained", "Grabbed", false], ["over", "Prone", false]]);
});

test("effects made to last until this turn, and auras, end without a word", () => {
  assert.equal(lasting({ unit: "rounds", value: 1 }), false);
  assert.equal(lasting({ unit: "minutes", value: 1 }), true);
  assert.equal(lasting({ unit: "unlimited", value: -1, aura: true }), false);
  assert.deepEqual(sinceRows({ before: state(9, [], { a: { name: "Bless", img: "" } }), now: state(9) }).map(({ kind, name }) => [kind, name]), [["ended", "Bless"]]);
});
