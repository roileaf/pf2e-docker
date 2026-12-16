// The dock's hotbar: what a slot remembers, what it runs later, and when its keys are live.
import test from "node:test";
import assert from "node:assert/strict";

class FakeReplacement {
  static create(value) {
    return Object.assign(new FakeReplacement(), { value });
  }
}
class FakeDeletion {}
globalThis.foundry = {
  applications: { api: { ApplicationV2: class {} } },
  data: { operators: { ForcedReplacement: FakeReplacement, ForcedDeletion: FakeDeletion } },
};
globalThis.CONST = { KEYBINDING_PRECEDENCE: { PRIORITY: 0 }, TOKEN_DISPLAY_MODES: { HOVER: 30, ALWAYS: 50 } };

const { registerHotbarKeys, barFor, canUndoBar, readSlots, resolveSlot, rememberStrike, runSlot, slotFromElement, slotKeysShown, slotMenu, slotsShown, undoBar, writeSlots } = await import("../scripts/ui/hotbar.js");
const { attachDetails } = await import("../scripts/ui/details.js");
const { Dock } = await import("../scripts/ui/dock.js");
const { targetView } = await import("../scripts/ui/target-card.js");
const { ribbonView } = await import("../scripts/ui/ribbon.js");

const aux = (action, annotation, hands) => ({ action, annotation, hands });
const strike = (id, label, auxiliaryActions = []) => ({ slug: label.toLowerCase(), label, item: { id }, variants: [{}, {}, {}], auxiliaryActions });

function hero(actions = []) {
  const items = new Map(actions.map((s) => [s.item.id, s.item]));
  return { type: "character", isOwner: true, items, system: { actions }, flags: {}, getFlag() { return this.flags; } };
}

function fakeGame(settings = {}) {
  const warnings = [];
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = {
    user: { isGM: false }, i18n: { format: (key) => key, localize: (key) => key },
    settings: { get: (_m, key) => { if (key in settings) return settings[key]; throw new Error("default"); } },
  };
  return warnings;
}

test("a strike slot follows its weapon when the list changes", () => {
  const sword = strike("s", "Sword");
  const bow = strike("b", "Bow");
  const slot = rememberStrike(hero([sword, bow]), { action: "strike", dataset: { index: "1", variant: "0" }, label: "Bow +10" });
  assert.equal(resolveSlot(hero([strike("d", "Dagger"), sword, bow]), slot).index, 2);
  assert.equal(resolveSlot(hero([bow]), slot).index, 0);
  assert.equal(resolveSlot(hero([sword]), slot), null, "the weapon is gone: run nothing");
});

test("an attack button dragged to the bar becomes its whole strike", () => {
  const name = { textContent: "Sword" };
  const row = { querySelector: (s) => (s.includes("img") ? { getAttribute: () => "s.webp" } : name) };
  const chip = (alt) => ({ dataset: { action: "strike", index: "0", variant: "1", alt }, textContent: "+9", querySelector: () => null, closest: (s) => (s.includes("tools") ? { querySelector: () => ({ textContent: "Thrown" }) } : row) });
  assert.deepEqual(slotFromElement(chip("")), { action: "strikeAny", dataset: { index: "0" }, label: "Sword", img: "s.webp", icon: null, glyph: "1" });
  const thrown = slotFromElement(chip("0"));
  assert.deepEqual([thrown.dataset, thrown.label], [{ index: "0", alt: "0" }, "Sword (Thrown)"]);
});

test("slots saved as one attack are read as the whole strike", () => {
  const actor = hero([strike("s", "Sword")]);
  actor.flags = { 0: { action: "strike", dataset: { index: "0", variant: "1", alt: "" }, label: "Sword +9" } };
  assert.deepEqual([readSlots(actor)[0].action, readSlots(actor)[0].dataset], ["strikeAny", { index: "0" }]);
});

test("strikes that share an item are told apart", () => {
  const jaws = { ...strike("form", "Jaws") };
  const claw = { ...strike("form", "Claw") };
  const slot = rememberStrike(hero([jaws, claw]), { action: "strikeAny", dataset: { index: "1" }, label: "Claw" });
  assert.equal(resolveSlot(hero([claw, jaws]), slot).index, 0);
});

test("slots saved before this kept only the position: the label finds the weapon", () => {
  const old = { action: "strike", dataset: { index: "0", variant: "0" }, label: "Bow +10" };
  assert.equal(resolveSlot(hero([strike("s", "Sword"), strike("b", "Bow")]), old).index, 1);
  assert.equal(resolveSlot(hero([strike("s", "Sword")]), old), null);
});

test("Draw stays Draw: a weapon button that isn't offered right now runs nothing", () => {
  const worn = strike("s", "Sword", [aux("interact", "draw", 1)]);
  const held = strike("s", "Sword", [aux("interact", "sheathe", 0), aux("release", "drop", 0)]);
  const draw = rememberStrike(hero([worn]), { action: "auxiliary", dataset: { index: "0", aux: "0" }, label: "Sword Draw" });
  assert.equal(resolveSlot(hero([worn]), draw).aux, 0);
  assert.equal(resolveSlot(hero([held]), draw), null);
  const drop = rememberStrike(hero([held]), { action: "auxiliary", dataset: { index: "0", aux: "1" }, label: "Sword Drop" });
  assert.equal(resolveSlot(hero([held]), drop).aux, 1);
});

test("a prepared spell uses a slot that still holds it", () => {
  const actor = hero();
  actor.items.set("fb", {}).set("haste", {});
  let prepared = [{ id: "fb", expended: false }, { id: "fb", expended: false }];
  actor.spellcasting = { get: () => ({ system: { slots: { slot3: { prepared } } } }) };
  const slot = { action: "spell", dataset: { entry: "e", id: "fb", group: "3", rank: "3", slot: "0", prepared: "1" }, label: "Fireball" };
  assert.equal(Number(resolveSlot(actor, slot).slot), 0);
  prepared = [{ id: "fb", expended: true }, { id: "fb", expended: false }];
  assert.equal(resolveSlot(actor, slot).slot, 1, "the first copy is spent: use the second");
  prepared = [{ id: "haste", expended: false }, { id: "fb", expended: false }];
  assert.equal(resolveSlot(actor, slot).slot, 1, "another spell is prepared there now");
  prepared = [{ id: "haste", expended: false }];
  assert.equal(resolveSlot(actor, slot), null);
});

test("a slot whose thing is gone says so and runs nothing", async () => {
  const warnings = fakeGame();
  const ran = [];
  const dock = { actor: hero(), runAction: (...args) => ran.push(args) };
  await runSlot(dock, { action: "consumable", dataset: { id: "potion" }, label: "Potion" });
  assert.equal(ran.length, 0);
  assert.deepEqual(warnings, ["PF2E_DOCKER.Warn.SlotGone"]);
});

test("writing a slot replaces what was there instead of merging with it", async () => {
  const actor = hero();
  let change;
  actor.update = async (data) => { change = data; };
  await writeSlots(actor, { 0: { action: "strike", label: "Sword" }, 1: null });
  const slots = change.flags["pf2e-docker"].hotbar;
  assert.ok(slots[0] instanceof FakeReplacement);
  assert.deepEqual(slots[0].value, { action: "strike", label: "Sword" });
  assert.ok(slots[1] instanceof FakeDeletion);
});

// A stand-in for an actor whose flag updates are applied, as Foundry applies them.
function owner(extra = {}) {
  const actor = { uuid: "Actor.o", type: "npc", isOwner: true, items: new Map(), system: { actions: [] }, stored: undefined, getFlag() { return this.stored; }, ...extra };
  actor.update = async (change) => {
    actor.stored = { ...actor.stored };
    for (const [i, slot] of Object.entries(change.flags["pf2e-docker"].hotbar)) {
      if (slot instanceof FakeDeletion) delete actor.stored[i];
      else actor.stored[i] = slot.value;
    }
  };
  return actor;
}
const bare = { strikes: [], actions: [], skills: [], spells: [], inventory: [{ id: "hp", name: "Healing Potion", glyph: "1" }], basicActions: [], perceptionActions: [{ slug: "seek", name: "Seek", glyph: "1" }] };
const labels = (actor) => readSlots(actor).filter(Boolean).map((s) => s.label);

test("a new bar is only saved once changed, then whole; undo brings back what was there", async () => {
  const actor = owner();
  barFor(actor, bare);
  assert.deepEqual(labels(actor), ["Healing Potion", "Seek"]);
  assert.equal(actor.stored, undefined);
  assert.equal(canUndoBar(actor), false);
  await writeSlots(actor, { 0: null });
  assert.deepEqual(labels(actor), ["Seek"], "the rest stays");
  assert.equal(canUndoBar(actor), true);
  await undoBar(actor);
  assert.deepEqual(labels(actor), ["Healing Potion", "Seek"]);
  assert.equal(canUndoBar(actor), false);
});

test("an emptied bar stays empty", async () => {
  const actor = owner();
  barFor(actor, bare);
  await writeSlots(actor, { 0: null, 1: null });
  assert.deepEqual(barFor(actor, bare).filter(Boolean), []);
});

test("monsters of one kind share the bar of the actor they come from", async () => {
  const baseActor = owner();
  const token = (id) => ({ uuid: `Token.${id}`, isToken: true, token: { baseActor }, type: "npc", isOwner: true, items: new Map(), system: { actions: [] }, getFlag: () => undefined });
  barFor(token(1), bare);
  await writeSlots(token(1), { 3: { action: "perception", dataset: {}, label: "Perception" } });
  assert.ok(labels(token(2)).includes("Perception"));
});

test("the dock redraws when the bar it shows changes, also a monster's, kept on the actor it comes from", () => {
  const baseActor = owner();
  const monster = { uuid: "Scene.s.Token.1.Actor.o", isToken: true, token: { baseActor } };
  const concerns = (shown, changed) => Dock.prototype.concerns.call({ actor: shown, watched: new Set(["Actor.target"]) }, changed);
  assert.equal(concerns(monster, baseActor), true);
  assert.equal(concerns(monster, monster), true);
  assert.equal(concerns(monster, { uuid: "Actor.target" }), true);
  assert.equal(concerns(monster, { uuid: "Actor.else" }), false);
  assert.equal(concerns(monster, null), false);
  assert.equal(concerns(null, baseActor), false);
});

test("a button in the side panel drags with its own name, not its key", () => {
  const node = (text) => ({ textContent: text });
  const element = { dataset: { action: "itemAction", id: "x", rail: "0" }, firstChild: node("⇧1"), closest: () => null, querySelector: (q) => (q.includes(".docker-hb-name") ? node("Reac\u00adtive Strike") : null) };
  const slot = slotFromElement(element);
  assert.equal(slot.label, "Reactive Strike");
  assert.deepEqual(slot.dataset, { id: "x" });
});

test("Shift and a number use the side panel, and fall through when it has no such button", () => {
  fakeGame();
  const keys = {};
  game.keybindings = { register: (_m, name, data) => { keys[name] = data; } };
  let clicked = 0;
  registerHotbarKeys(() => ({ actor: hero(), rendered: true, element: { querySelector: (q) => (q === "[data-rail=\"0\"]" ? { click: () => { clicked++; } } : null) } }));
  assert.deepEqual(keys.rail1.editable, [{ key: "Digit1", modifiers: ["Shift"] }]);
  assert.equal(keys.rail1.onDown({ event: {} }), true);
  assert.equal(keys.rail2.onDown({ event: {} }), false);
  assert.equal(clicked, 1);
});

test("number keys are only taken while the slots are on screen", () => {
  const actor = hero();
  actor.flags = { 0: { action: "save", dataset: { slug: "will" }, label: "Will" } };
  const ran = [];
  const open = { querySelector: (q) => (q === "[data-hotbar=\"0\"]" ? { dataset: {}, getBoundingClientRect: () => ({}) } : null) };
  const dock = { actor, rendered: true, element: open, runAction: (...args) => ran.push(args) };
  const press = (settings) => {
    fakeGame(settings);
    const keys = {};
    game.keybindings = { register: (_m, name, data) => { keys[name] = data; } };
    registerHotbarKeys(() => dock);
    return keys.slot1.onDown({ event: {} });
  };
  assert.equal(press({}), true);
  assert.equal(press({ dockHotbar: false }), false);
  assert.equal(press({ dockMacros: false }), false, "Foundry's macro bar shows and keeps its number keys");
  assert.equal(slotsShown(actor), true, "the slots stay on screen all the same");
  assert.equal(slotKeysShown(), false);
  assert.equal(press({ dockMacros: false, dockHotbarYield: false }), true);
  assert.equal(slotsShown({ type: "npc" }), true, "monsters have a bar too");
  ran.length = 0;
  dock.element = { querySelector: () => null };
  assert.equal(press({}), false, "folded to one line, the dock has no slots on screen");
  assert.equal(ran.length, 0);
});

test("Shift-click on a condition lowers it; on an item it opens the sheet", () => {
  fakeGame();
  const opened = [];
  const item = { parent: {}, sheet: { render: () => opened.push("sheet") } };
  const handlers = {};
  const root = { addEventListener: (type, fn) => { handlers[type] = fn; } };
  attachDetails(root, () => ({ conditions: { bySlug: () => [item] }, items: new Map([["x", item]]) }));
  const click = (dataset) => {
    let stopped = false;
    handlers.click({ shiftKey: true, target: { closest: () => ({ dataset }) }, preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
    return stopped;
  };
  assert.equal(click({ action: "condition", detail: "condition:frightened" }), false);
  assert.equal(opened.length, 0);
  assert.equal(click({ hotbar: "0", detail: "item:x" }), false, "on a bar slot, Shift picks the attack");
  assert.equal(click({ action: "effect", detail: "item:x" }), true);
  assert.equal(opened.length, 1);
});

test("a menu opened from a slot or the search box appears there, not in the screen's corner", () => {
  globalThis.document = { createElement: () => ({ dataset: {} }) };
  const rect = (left) => ({ getBoundingClientRect: () => ({ left }) });
  let seen;
  const dock = {
    actor: {}, element: { querySelector: () => rect(700) },
    options: { actions: { basicAction: (_event, target) => { seen = target.getBoundingClientRect().left; } } },
  };
  Dock.prototype.runAction.call(dock, "basicAction", { slug: "aid" }, {}, rect(300));
  assert.equal(seen, 300);
  Dock.prototype.runAction.call(dock, "basicAction", { slug: "aid" }, {});
  assert.equal(seen, 700);
  delete globalThis.document;
});

const bow = () => ({ ...strike("b", "Bow"), variants: [{ label: "+10", roll: () => "0" }, { label: "+5 (MAP -5)", roll: () => "1" }, { label: "+0 (MAP -10)", roll: () => "2" }] });
// An actor in a running fight: `attacks` made so far this turn, on its own turn or someone else's.
function fighter(attacks, { acting = true } = {}) {
  const rolled = [];
  const weapon = bow();
  for (const [i, v] of weapon.variants.entries()) v.roll = async () => { rolled.push(i); return null; };
  const actor = { ...hero([weapon]), id: "h", uuid: "Actor.h" };
  fakeGame({ actionTracker: true, actionAutoSpend: false });
  const me = { id: "c", actorId: "h", actor, isOwner: true, getFlag: () => ({ round: 1, spent: attacks, attacks, reactionUsed: false }) };
  const other = { id: "o", actorId: "x" };
  game.combat = { started: true, round: 1, turn: acting ? 0 : 1, turns: [me, other], combatant: acting ? me : other, combatants: [me, other] };
  return { actor, rolled };
}

test("a click on a strike slot rolls the next attack; no menu in between", async () => {
  const next = async (attacks, options) => {
    const { actor, rolled } = fighter(attacks, options);
    await Dock.prototype.strikeAny.call({ actor }, 0, {});
    return rolled;
  };
  assert.deepEqual(await next(0), [0]);
  assert.deepEqual(await next(1), [1]);
  assert.deepEqual(await next(4), [2]);
  assert.deepEqual(await next(2, { acting: false }), [0], "off its turn there is no penalty");
});

test("right-click on a slot: a strike's attacks, and taking it off the bar", () => {
  const { actor } = fighter(1);
  const attackItems = Dock.prototype.attackItems.bind({ actor });
  const menu = (slot) => slotMenu({ actor, attackItems }, slot).items.map((item) => [item.value, item.cls]);
  const sword = { action: "strikeAny", dataset: { index: "0" }, label: "Bow" };
  assert.deepEqual(menu(sword), [["0", ""], ["1", "docker-menu-next"], ["2", ""], ["remove", "docker-menu-danger"]]);
  for (const slot of [{ action: "save", dataset: { slug: "will" }, label: "Will" }, { macro: "Macro.x", label: "M" }, { action: "consumable", dataset: { id: "gone" }, label: "Potion" }]) {
    assert.deepEqual(menu(slot).map(([value]) => value), ["remove"], slot.label);
  }
});

test("an attack picked from a slot's menu is rolled for whose slot it was, also when the dock has moved on", async () => {
  const { actor, rolled } = fighter(0);
  const dock = { actor, attackItems: Dock.prototype.attackItems.bind({ actor }) };
  const { pick } = slotMenu(dock, { action: "strikeAny", dataset: { index: "0" }, label: "Bow" });
  dock.actor = hero();
  await pick("2", {});
  assert.deepEqual(rolled, [2]);
});

test("names are hidden only when the system's name setting says tokens decide", () => {
  const turns = [{ id: "r", name: "Redcap", initiative: 1, playersCanSeeName: false, actor: { system: {} } }];
  const combat = { turns, started: true, round: 1 };
  assert.equal(ribbonView(combat, { isGM: false }, { tokenNames: true }).entries[0].name, null);
  assert.equal(ribbonView(combat, { isGM: false }, { tokenNames: false }).entries[0].name, "Redcap");

  const token = { name: "Redcap", document: { playersCanSeeName: false }, actor: { system: {}, type: "npc" } };
  fakeGame();
  game.pf2e = { settings: { tokens: { nameVisibility: true } } };
  assert.notEqual(targetView(token, { user: game.user }).name, "Redcap");
  game.pf2e.settings.tokens.nameVisibility = false;
  assert.equal(targetView(token, { user: game.user }).name, "Redcap");
});

test("hover distance is the system's, edge to edge", () => {
  fakeGame();
  globalThis.canvas = { scene: { grid: { units: "ft" } } };
  const token = { name: "Ogre", document: { playersCanSeeName: true }, actor: { system: {}, type: "npc" } };
  assert.equal(targetView(token, { user: game.user, from: { distanceTo: () => 5 } }).distance, "5 ft");
  assert.equal(targetView(token, { user: game.user, from: { distanceTo: () => NaN } }).distance, null);
  delete globalThis.canvas;
});

test("right-click on a skill action's slot offers each skill it rolls with, the given ones too", () => {
  const act = { slug: "demoralize", name: "Demoralize", glyph: "1", attack: false, dc: "will" };
  const data = {
    perception: 5, perceptionActions: [],
    skills: [
      { slug: "intimidation", label: "Intimidation", mod: 11, rank: 1, trained: true, actions: [act] },
      { slug: "athletics", label: "Athletics", mod: 14, rank: 2, trained: true, actions: [] },
    ],
    skillLayout: { extra: { demoralize: ["athletics"] } },
  };
  const slot = { action: "basicAction", dataset: { slug: "demoralize", statistic: "athletics" }, label: "Demoralize" };
  const values = slotMenu({ actor: {}, data }, slot).items.map((item) => item.value);
  assert.deepEqual(values, ["athletics|", "intimidation|", "remove"]);
  assert.deepEqual(slotMenu({ actor: {}, data: { ...data, skillLayout: null } }, slot).items.map((item) => item.value), ["remove"]);
});
