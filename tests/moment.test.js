// What is going on around the dock's creature: the moment, its tabs, and what is known of its target.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { headsFor, momentOf, targetFacts } = await import("../scripts/foundry/moment.js");
const { EDGES, attachPlace, clampDrawerHeight, clampDrawerWidth, clampMove, createFold, rescaled, resized } = await import("../scripts/ui/dock-place.js");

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
  const heads = headsFor(b, { user: { isGM: true }, combat, tokens: [] });
  assert.deepEqual(heads.map((h) => [h.name, h.on, h.now]), [["Ogre 1", false, true], ["Ogre 2", true, false]]);
});

test("the GM's tabs are the monsters in the fight; a player's are their own creatures", () => {
  const kael = creature("kael", { type: "character", hasPlayerOwner: true });
  const ash = creature("ash", { hasPlayerOwner: true });
  const ogre = creature("ogre");
  const dead = creature("dead");
  const combat = fight([{ actor: kael }, { actor: ogre }, { actor: dead, isDefeated: true }, { actor: creature("boss") }]);
  assert.deepEqual(headsFor(ogre, { user: { isGM: true }, combat, tokens: [] }).map((h) => h.name), ["ogre", "boss"]);
  assert.deepEqual(headsFor(kael, { user: { isGM: true }, combat, tokens: [] }), [], "a character the GM looks at stands alone");
  const tokens = [{ actor: ash, name: "Ash" }, { actor: creature("other", { isOwner: false }), name: "x" }, { actor: kael, name: "Kael" }, { actor: kael, name: "Kael" }];
  assert.deepEqual(headsFor(ash, { user: { isGM: false, character: kael }, combat, tokens }).map((h) => [h.name, h.on]), [["Kael", false], ["Ash", true]], "your character comes first");
  assert.deepEqual(headsFor(kael, { user: { isGM: false, character: kael }, combat: null, tokens: tokens.slice(1) }), [], "nothing to switch to");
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

test("dragging a drawer's edge changes only the axes it controls, both sides of a centred drawer at once", () => {
  const start = { width: 600, height: 250 };
  assert.deepEqual(resized(start, "n", 99, -40), { height: 290 }, "up is taller; sideways does nothing");
  assert.deepEqual(resized(start, "e", 30, 99), { width: 660 });
  assert.deepEqual(resized(start, "w", -30, 99), { width: 660 }, "the left edge grows by going left");
  assert.deepEqual(resized(start, "nw", -30, -40), { width: 660, height: 290 });
  assert.deepEqual(resized(start, "ne", -30, 40), { width: 540, height: 210 });
  assert.deepEqual(resized(start, "e", 30, 0, 2), { width: 630 }, "a zoomed dock moves less per screen pixel");
  assert.deepEqual(Object.keys(EDGES).sort(), ["e", "n", "ne", "nw", "w"]);
});

test("a drawer stays between a usable minimum and what fits", () => {
  assert.equal(clampDrawerWidth(100, 1000), 320);
  assert.equal(clampDrawerWidth(5000, 1000), 1000);
  assert.equal(clampDrawerWidth(640.4, 1000), 640);
  assert.equal(clampDrawerWidth(500, 280), 280, "a screen narrower than the minimum wins");
  assert.equal(clampDrawerHeight(10, { height: 800 }), 90);
  assert.equal(clampDrawerHeight(5000, { height: 800 }), 680);
});

test("a drawer size saved in this browser comes back, within the screen it is now on", () => {
  const stored = { "pf2e-docker.drawerWidth": "1400", "pf2e-docker.drawerHeight": "10" };
  const props = new Map();
  const pane = { style: { height: "", removeProperty() { this.height = ""; } } };
  const root = {
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) },
    addEventListener() {},
    querySelector: (selector) => (selector === ".docker-pane" ? pane : selector === ".docker-wrap" ? { style: { getPropertyValue: () => "2" }, getBoundingClientRect: () => ({ width: 0 }) } : null),
  };
  const saved = { window: globalThis.window, localStorage: globalThis.localStorage };
  globalThis.window = { innerWidth: 1000, innerHeight: 800, addEventListener() {} };
  globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem() {}, removeItem() {} };
  try {
    attachPlace(root).apply();
    assert.equal(props.get("--docker-drawer-w"), "500px", "half of 1000 screen pixels at double zoom");
    assert.equal(pane.style.height, "90px");
    delete stored["pf2e-docker.drawerWidth"];
    attachPlace(root).apply();
    assert.equal(props.has("--docker-drawer-w"), false, "nothing saved: the stylesheet's own width");
  } finally {
    Object.assign(globalThis, saved);
  }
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

test("dragging the dock's grip zooms it from its centre, within the setting's range and steps", () => {
  assert.equal(rescaled(1, 50, 1000), 1.1, "a side moves half as far as the width grows");
  assert.equal(rescaled(1, -50, 1000), 0.9);
  assert.equal(rescaled(1, 13, 1000), 1.05, "snaps to the slider's steps");
  assert.equal(rescaled(1, 5000, 1000), 1.4);
  assert.equal(rescaled(1, -5000, 1000), 0.7);
});

test("the zoom grip shows the new size while dragging, keeps it on release, and double-click puts it back", () => {
  const on = {};
  const props = new Map();
  const wrapProps = new Map([["--docker-scale", "1"]]);
  const wrap = { style: { getPropertyValue: (k) => wrapProps.get(k), setProperty: (k, v) => wrapProps.set(k, v) }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 200 }) };
  const root = {
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) },
    addEventListener: (type, fn) => { on[type] = fn; },
    querySelector: (selector) => (selector === ".docker-wrap" ? wrap : null),
  };
  const zoomGrip = { closest: (selector) => (selector === ".docker-zoom" ? zoomGrip : null) };
  const saved = { window: globalThis.window, localStorage: globalThis.localStorage };
  const kept = [];
  globalThis.window = { innerWidth: 2000, innerHeight: 1000, addEventListener: (type, fn) => { on[`window:${type}`] = fn; } };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  try {
    attachPlace(root, { onScale: (scale) => kept.push(scale) });
    on.pointerdown({ button: 0, target: zoomGrip, clientX: 500, clientY: 0, preventDefault() {} });
    on["window:pointermove"]({ clientX: 600, clientY: 0 });
    assert.equal(wrapProps.get("--docker-scale"), "1.2", "the dock grows as the grip moves");
    assert.deepEqual(kept, [], "nothing is saved mid-drag");
    on["window:pointerup"]();
    assert.deepEqual(kept, [1.2]);
    on.dblclick({ target: zoomGrip });
    assert.deepEqual(kept, [1.2, 1]);
    assert.equal(wrapProps.get("--docker-scale"), "1");
  } finally {
    Object.assign(globalThis, saved);
  }
});
