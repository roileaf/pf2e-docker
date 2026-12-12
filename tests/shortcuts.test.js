// The bar's pages, and what can become a shortcut besides weapons, spells and rolls.
import test from "node:test";
import assert from "node:assert/strict";

class FakeReplacement {
  static create(value) {
    return Object.assign(new FakeReplacement(), { value });
  }
}
class FakeDeletion {}
globalThis.foundry = { applications: { api: { ApplicationV2: class {} } }, data: { operators: { ForcedReplacement: FakeReplacement, ForcedDeletion: FakeDeletion } } };
globalThis.CONST = { KEYBINDING_PRECEDENCE: { PRIORITY: 0 }, TOKEN_DISPLAY_MODES: { HOVER: 30, ALWAYS: 50 } };

const { DRAGGABLE, barFor, barPages, freePlace, readSlots, registerHotbarKeys, runSlot, showPage, slotFromElement, slotMenu, turnPage, writeSlots } = await import("../scripts/ui/hotbar.js");
const { droppedSlot, flipToggle, runDocument, shortcutFrom, stepCondition } = await import("../scripts/ui/shortcuts.js");
const { slotFace } = await import("../scripts/domain/bar.js");
const { slotsHtml } = await import("../scripts/ui/dock-view.js");

const bare = { strikes: [], actions: [], skills: [], spells: [], inventory: [], basicActions: [], perceptionActions: [] };
const save = (slug) => ({ action: "save", dataset: { slug }, label: slug });

function owner(stored = {}, extra = {}) {
  const items = new Map();
  items.find = (fn) => [...items.values()].find(fn);
  const actor = { uuid: "Actor.o", id: "o", type: "character", isOwner: true, items, system: { actions: [] }, stored, getFlag() { return this.stored; }, ...extra };
  actor.update = async (change) => {
    actor.stored = { ...actor.stored };
    for (const [i, slot] of Object.entries(change.flags["pf2e-docker"].hotbar)) {
      if (slot instanceof FakeDeletion) delete actor.stored[i];
      else actor.stored[i] = slot.value;
    }
  };
  return actor;
}

function setup(documents = {}) {
  const warnings = [];
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = {
    user: { isGM: false }, combat: null, i18n: { format: (key) => key, localize: (key) => key },
    settings: { get: () => { throw new Error("default"); } },
  };
  globalThis.fromUuid = async (uuid) => documents[uuid] ?? null;
  return warnings;
}

/* ---------- pages ---------- */

test("a bar from before pages is page 1, and there is a place for one more page", () => {
  const actor = owner({ 0: save("will") });
  assert.deepEqual(barPages(actor), { page: 0, count: 1, more: true, mode: "explore" });
  assert.equal(readSlots(actor).length, 50);
  assert.equal(barFor(actor, bare).length, 10);
});

test("each page has ten places of its own", async () => {
  const actor = owner({ 0: save("will") });
  assert.equal(showPage(actor, 1), true);
  assert.deepEqual(barFor(actor, bare).filter(Boolean), []);
  await writeSlots(actor, { 12: save("reflex") });
  assert.equal(barFor(actor, bare)[2].label, "reflex");
  showPage(actor, 0);
  assert.equal(barFor(actor, bare)[0].label, "will");
  assert.equal(barFor(actor, bare)[2], null);
  assert.deepEqual(barPages(actor), { page: 0, count: 2, more: true, mode: "explore" });
});

test("no page after an empty one, and never more than five", () => {
  const actor = owner({ 0: save("will") });
  showPage(actor, 1);
  assert.deepEqual(barPages(actor), { page: 1, count: 2, more: false, mode: "explore" });
  assert.equal(showPage(actor, 2), false);
  showPage(actor, 0);
  assert.equal(barPages(actor).count, 1, "a page left empty is gone again");
  const full = owner({ 41: save("will") });
  assert.deepEqual(barPages(full), { page: 0, count: 5, more: false, mode: "explore" });
  assert.equal(showPage(full, 5), false);
});

test("the wheel goes round the pages there are", () => {
  const actor = owner({ 0: save("will"), 10: save("reflex"), 20: save("fortitude") });
  turnPage(actor, 1);
  turnPage(actor, 1);
  assert.equal(barPages(actor).page, 2);
  turnPage(actor, 1);
  assert.equal(barPages(actor).page, 0);
  turnPage(actor, -1);
  assert.equal(barPages(actor).page, 2);
});

test("something dropped on a page's number takes its first free place", () => {
  const slots = readSlots(owner({ 10: save("a"), 11: save("b"), 13: save("c") }));
  assert.equal(freePlace(slots, 1), 12);
  assert.equal(freePlace(slots, 2), 20);
  assert.equal(freePlace(Array.from({ length: 50 }, () => save("x")), 0), -1);
});

test("number keys use the page on show; Alt and a number changes the page, or is left to Foundry", () => {
  setup();
  const actor = owner({ 0: save("will"), 10: save("reflex") });
  const ran = [];
  const keys = {};
  game.keybindings = { register: (_m, name, data) => { keys[name] = data; } };
  const dock = { actor, rendered: true, render: () => {}, element: { querySelector: (q) => (/data-hotbar="1?0"|docker-slots/.test(q) ? {} : null) }, runAction: (_a, dataset) => ran.push(dataset.slug) };
  registerHotbarKeys(() => dock);
  keys.slot1.onDown({ event: {} });
  assert.deepEqual(keys.page2.editable, [{ key: "Digit2", modifiers: ["Alt"] }]);
  assert.equal(keys.page2.onDown({ event: {} }), true);
  keys.slot1.onDown({ event: {} });
  assert.deepEqual(ran, ["will", "reflex"]);
  assert.equal(keys.page5.onDown({ event: {} }), false);
});

test("the bar draws its pages, each place with its own number", () => {
  const t = (key) => key;
  const html = slotsHtml({ ...bare, hotbar: [null, null], pages: { page: 1, count: 2, more: true } }, t);
  assert.match(html, /data-hotbar="10"[\s\S]*data-hotbar="11"/);
  // One button for the pages, showing the one on show: a click turns to the next, round and round.
  assert.equal(html.match(/docker-page-turn/g).length, 1);
  assert.match(html, /class="docker-page docker-page-turn" data-action="barPage" data-page="0"[^>]*>2<\/button>/, "the count is in its hover text");
  assert.match(html, /<button type="button" class="docker-page-arrow" data-action="barPage" data-page="0"[^>]*><i class="fa-solid fa-chevron-up"><\/i><\/button><button type="button" class="docker-page docker-page-turn"/, "an arrow up for the page before");
  assert.match(html, />2<\/button><button type="button" class="docker-page-arrow" data-action="barPage" data-page="0"[^>]*><i class="fa-solid fa-chevron-down"><\/i><\/button>/, "and down for the next");
  assert.match(html, /data-page="2"[^>]*>[^<]*<i class="fa-solid fa-plus">/);
  assert.doesNotMatch(slotsHtml({ ...bare, hotbar: [null], pages: { page: 0, count: 1, more: true } }, t), /docker-page-turn/, "no turning with one page");
  assert.doesNotMatch(slotsHtml({ ...bare, hotbar: [null] }, t), /docker-page/);
});

/* ---------- dock controls ---------- */

test("every control of the dock that does something can be dragged", () => {
  for (const action of ["blastDamage", "carry", "invest", "versatile", "selectAmmo", "movement", "endTurn", "turnMenu", "quickHp", "openSheet", "togglesMenu", "addCondition", "search", "rollInit", "recovery", "restNight", "dailies", "targetCard", "targetRecall", "condition", "effect", "autoFill"]) {
    assert.ok(DRAGGABLE.includes(`[data-action="${action}"]`), action);
  }
});

test("a button without words takes its name from what it does or its label", () => {
  setup();
  const button = (dataset, attributes = {}) => ({ dataset, textContent: "", firstChild: null, querySelector: () => null, closest: () => null, getAttribute: (name) => attributes[name] ?? null });
  assert.equal(slotFromElement(button({ action: "endTurn" })).label, "PF2E_DOCKER.Dock.EndTurn");
  assert.equal(slotFromElement(button({ action: "invest", id: "x" }, { "aria-label": "Invest: Ring" })).label, "Invest: Ring");
});

test("End turn on the bar does nothing in someone else's turn", async () => {
  const warnings = setup();
  const ran = [];
  const actor = owner();
  await runSlot({ actor, runAction: (...args) => ran.push(args) }, { action: "endTurn", dataset: {}, label: "End turn" });
  assert.equal(ran.length, 0);
  assert.equal(warnings.length, 1);
  assert.equal(slotFace({ action: "endTurn", dataset: {}, now: {}, label: "End turn" }, { ...bare, endTurn: false }).dim, true);
  assert.equal(slotFace({ action: "endTurn", dataset: {}, now: {}, label: "End turn" }, { ...bare, endTurn: true }).dim, false);
});

test("gear on the bar shows whether it is invested, and is dimmed once it is gone", () => {
  const data = { ...bare, gear: { groups: [{ items: [{ id: "r", name: "Ring", img: "r.webp", invested: true }] }] } };
  assert.equal(slotFace({ action: "invest", now: { id: "r" }, label: "Ring" }, data).active, true);
  assert.equal(slotFace({ action: "carry", now: { id: "r" }, label: "Ring" }, data).label, "Ring");
  assert.equal(slotFace({ action: "carry", now: { id: "x" }, label: "Rope" }, data).dim, true);
});

test("a feat that isn't an action is there as long as the creature has it", () => {
  const face = (now) => slotFace({ action: "itemAction", dataset: { id: "f" }, now, label: "Plant Nourishment" }, bare);
  assert.equal(face({ id: "f" }).dim, false);
  assert.equal(face(null).dim, true);
});

/* ---------- conditions and checkboxes ---------- */

const chip = (action, dataset, img) => ({ dataset: { action, ...dataset }, textContent: "2", firstChild: null, closest: () => null, getAttribute: () => null, querySelector: (q) => (q === "img" ? { getAttribute: (name) => img[name] } : null) });

test("a condition dragged to the bar is put on or raised by a click, and taken off again", async () => {
  setup();
  const slot = shortcutFrom(owner(), chip("condition", { slug: "frightened" }, { src: "f.webp", alt: "Frightened" }));
  assert.deepEqual([slot.action, slot.dataset, slot.label, slot.img], ["conditionSlot", { slug: "frightened" }, "Frightened", "f.webp"]);
  const calls = [];
  const has = new Set(["prone"]);
  const actor = owner({}, { increaseCondition: async (slug) => calls.push(`+${slug}`), decreaseCondition: async (slug) => calls.push(`-${slug}`), conditions: { bySlug: (slug) => (has.has(slug) ? [{}] : []) } });
  await stepCondition(actor, "frightened", false);
  await stepCondition(actor, "frightened", true);
  await stepCondition(actor, "prone", false);
  await stepCondition(actor, "blinded", false);
  assert.deepEqual(calls, ["+frightened", "-frightened", "-prone", "+blinded"]);
  assert.deepEqual(slotMenu({ actor }, slot).items.map((item) => item.value), ["lower", "remove"]);
  const face = slotFace({ ...slot, now: slot.dataset }, { ...bare, conditions: [{ slug: "frightened", value: 2 }] });
  assert.deepEqual([face.active, face.text], [true, "2"]);
});

test("a checkbox of the sheet flips from the bar", async () => {
  const calls = [];
  const toggle = (checked) => ({ domain: "all", option: "torch", itemId: "i", label: "Torch is lit", checked });
  const actor = owner({}, { synthetics: { toggles: { all: { torch: toggle(false) } } }, toggleRollOption: async (...args) => calls.push(args) });
  const dataset = { domain: "all", option: "torch", item: "i", sub: "" };
  await flipToggle(actor, dataset);
  actor.synthetics.toggles.all.torch = toggle(true);
  await flipToggle(actor, dataset);
  assert.deepEqual(calls.map((c) => c[3]), [true, false]);
  const face = (toggles) => slotFace({ action: "toggle", now: dataset, label: "Torch is lit" }, { ...bare, toggles });
  assert.equal(face([{ domain: "all", option: "torch", itemId: "i", checked: true, suboptions: [] }]).active, true);
  assert.equal(face([]).dim, true);
});

/* ---------- from outside the dock ---------- */

const drop = (data) => JSON.stringify(data);

test("the creature's own things do from the bar what they do in the dock", async () => {
  const actor = owner();
  const add = (id, type, extra = {}) => {
    const item = { id, uuid: `Actor.o.Item.${id}`, documentName: "Item", type, name: id, img: `${id}.webp`, actor, system: {}, ...extra };
    actor.items.set(id, item);
    return item;
  };
  const docs = Object.fromEntries([add("potion", "consumable"), add("rope", "equipment", { system: { equipped: {} } }), add("sword", "weapon", { system: { equipped: {} } }), add("rage", "action")].map((i) => [i.uuid, i]));
  actor.system.actions = [{ slug: "sword", label: "Sword", item: docs["Actor.o.Item.sword"] }];
  setup(docs);
  const slot = async (id) => droppedSlot(actor, drop({ type: "Item", uuid: `Actor.o.Item.${id}` }));
  assert.deepEqual([(await slot("potion")).action, (await slot("rope")).action, (await slot("rage")).action], ["consumable", "carry", "itemAction"]);
  const sword = await slot("sword");
  assert.deepEqual([sword.action, sword.dataset, sword.strike.item], ["strikeAny", { index: "0" }, "sword"]);
  assert.equal((await droppedSlot(actor, drop({ type: "Action", index: 0, actorUUID: "Actor.o" }))).action, "strikeAny");
  assert.deepEqual((await droppedSlot(actor, drop({ type: "Action", elementTrait: "fire", actorUUID: "Actor.o" }))).dataset, { element: "fire", melee: "" });
});

test("a strike of another creature isn't put on this one's bar", async () => {
  const warnings = setup();
  assert.equal(await droppedSlot(owner(), drop({ type: "Action", index: 0, actorUUID: "Actor.other" })), null);
  assert.equal(warnings.length, 1);
});

test("an effect from a compendium goes on with one click and off with the next", async () => {
  const uuid = "Compendium.pf2e.spell-effects.Item.bless";
  const bless = { uuid, documentName: "Item", type: "effect", name: "Bless", img: "b.webp", toObject: () => ({ _id: "bless", name: "Bless", _stats: {} }) };
  setup({ [uuid]: bless });
  const made = [];
  const actor = owner({}, { createEmbeddedDocuments: async (_t, data) => made.push(...data) });
  const slot = await droppedSlot(actor, drop({ type: "Item", uuid }));
  assert.deepEqual(slot, { doc: uuid, label: "Bless", img: "b.webp" });
  await runDocument(actor, slot);
  assert.equal(made[0]._stats.compendiumSource, uuid);
  assert.equal(made[0]._id, undefined);
  let deleted = 0;
  actor.items.set("e", { type: "effect", sourceId: uuid, delete: async () => { deleted++; } });
  await runDocument(actor, slot);
  assert.deepEqual([made.length, deleted], [1, 1]);
});

test("an effect on the creature is kept by where it came from, so it can be put on again", () => {
  const warnings = setup();
  const actor = owner();
  actor.items.set("e", { id: "e", name: "Bless", img: "b.webp", type: "effect", sourceId: "Compendium.x.Item.bless" });
  actor.items.set("h", { id: "h", name: "Homemade", type: "effect" });
  assert.equal(shortcutFrom(actor, chip("effect", { id: "e" }, {})).doc, "Compendium.x.Item.bless");
  assert.equal(shortcutFrom(actor, chip("effect", { id: "h" }, {})), null);
  assert.equal(warnings.length, 1);
});

test("journals open, tables are rolled, scenes are shown", async () => {
  const did = [];
  const doc = (uuid, documentName, extra) => ({ uuid, documentName, name: uuid, sheet: { render: () => did.push("open") }, ...extra });
  const documents = { J: doc("J", "JournalEntry"), T: doc("T", "RollTable", { draw: () => did.push("draw") }), S: doc("S", "Scene", { view: () => did.push("view") }) };
  setup(documents);
  for (const uuid of ["J", "T", "S"]) await runDocument(owner(), await droppedSlot(owner(), drop({ type: "x", uuid })));
  assert.deepEqual(did, ["open", "draw", "view"]);
});

test("something that is no shortcut says so", async () => {
  const warnings = setup();
  assert.equal(await droppedSlot(owner(), "just text"), null);
  assert.equal(await droppedSlot(owner(), drop({ type: "Item", uuid: "gone" })), null);
  assert.equal(warnings.length, 2);
});
