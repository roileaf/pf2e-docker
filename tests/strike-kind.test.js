// A strike slot says whether it is melee, ranged or thrown, and how much ammunition is left. Where the weapon has
// only a stock picture and no art was found for it, a sword or a bow stands in for it. How far it reaches is on the hover card.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.game ??= { i18n: { localize: (key) => key, format: (key) => key } };
const { strikeList } = await import("../scripts/foundry/actor-data.js");
const { slotFace } = await import("../scripts/domain/bar.js");
const { dockHtml, slotsHtml } = await import("../scripts/ui/dock-view.js");

const stock = "systems/pf2e/icons/default-icons/melee.svg";
const arrows = { isOfType: (type) => type === "ammo", uses: { max: 1, value: 1 }, quantity: 20 };
const bow = { img: stock, isRanged: true, isMelee: false, range: { increment: 60, max: 360 }, ammo: arrows, system: { usage: { hands: 1 } } };
const glaive = { img: stock, isRanged: false, isMelee: true, system: { usage: { hands: 2 } } };
const dagger = { img: "dagger.webp", isRanged: false, isMelee: true, quantity: 3, system: { usage: { hands: 1 } } };
const thrownDagger = { ...dagger, isRanged: true, isMelee: false, isThrown: true, range: { increment: 10 } };
const entry = (label, item, altUsages = []) => ({ type: "strike", label, slug: "mind-lash", totalModifier: 15, item, variants: [{ label: "+15" }], damage() {}, altUsages });
const actor = { getReach: ({ weapon }) => (weapon === glaive ? 10 : 5), system: { actions: [entry("Composite Shortbow", bow), entry("Glaive", glaive), entry("Dagger", dagger, [entry("Dagger", thrownDagger)])] } };

test("a strike knows how far it reaches: its range increment, or its reach", () => {
  const [shortbow, pole, knife] = strikeList(actor);
  assert.deepEqual([shortbow.ranged, shortbow.reach], [true, 60]);
  assert.deepEqual([pole.ranged, pole.reach], [false, 10]);
  assert.deepEqual([knife.ranged, knife.reach], [false, 5]);
  assert.deepEqual([knife.altUsages[0].ranged, knife.altUsages[0].reach], [true, 10], "thrown");
});

test("a strike knows how much it has left to shoot or throw", () => {
  const [shortbow, pole, knife] = strikeList(actor);
  assert.equal(shortbow.count, "20", "the arrows loaded in it");
  assert.equal(pole.count, "");
  assert.equal(knife.count, "×3", "daggers to throw");
});

const data = () => ({ strikes: strikeList(actor), economy: { budget: 3, spent: 0, attacks: 0 }, moment: "explore" });
const slot = (index, label, alt) => ({ action: "strikeAny", dataset: { index: String(index), ...(alt === undefined ? {} : { alt: String(alt) }) }, label, img: null, icon: null, glyph: "1" });

test("a strike slot's face says melee, ranged or thrown", () => {
  const face = (s) => slotFace({ now: s.dataset, ...s }, data());
  assert.equal(face(slot(0, "Bow")).kind, "ranged");
  assert.equal(face(slot(1, "Glaive")).kind, "melee");
  assert.equal(face(slot(2, "Dagger")).kind, "melee", "a click on it strikes in melee, though it can also be thrown");
  assert.equal(face(slot(2, "Dagger", 0)).kind, "thrown", "the throw itself");
  assert.equal(face(slot(0, "Bow")).count, "20");
});

test("a weapon that is mainly for throwing keeps the throwing mark", () => {
  const javelin = { ...actor, system: { actions: [entry("Javelin", thrownDagger)] } };
  assert.equal(slotFace({ now: { index: "0" }, ...slot(0, "Javelin") }, { ...data(), strikes: strikeList(javelin) }).kind, "thrown");
});

const html = (hotbar) => slotsHtml({ ...data(), hotbar: [...hotbar, ...Array(10 - hotbar.length).fill(null)] }, (key) => key);
const slotAt = (markup, i) => markup.split("<a ").find((part) => part.includes(`data-hotbar="${i}"`));

test("with a stock picture and no art found, a bow or a sword stands in for it, with no name over it", () => {
  const markup = html([slot(0, "Composite Shortbow"), slot(1, "Glaive")]);
  assert.match(slotAt(markup, 0), /docker-kind-ranged[^"]*fa-bow-arrow/);
  assert.match(slotAt(markup, 1), /docker-kind-melee[^"]*fa-sword/);
  for (const i of [0, 1]) assert.doesNotMatch(slotAt(markup, i), /docker-hb-named/, "told apart by the picture");
  for (const i of [0, 1]) assert.doesNotMatch(slotAt(markup, i), /docker-hb-reach/, "the distance is on the hover card");
});

test("with its own picture, a strike keeps it and gets a small mark in the corner", () => {
  const markup = html([slot(2, "Dagger"), slot(2, "Dagger", 0)]);
  assert.match(slotAt(markup, 0), /<img class="docker-art" src="dagger\.webp"/);
  assert.match(slotAt(markup, 0), /<span class="docker-hb-kind docker-kind-melee"><i class="fa-solid fa-sword"><\/i><\/span>/);
  assert.match(slotAt(markup, 1), /<span class="docker-hb-kind docker-kind-thrown"><i class="fa-solid fa-reply"><\/i><\/span>/);
});

test("the ammunition left is in the slot's corner", () => {
  const markup = html([slot(0, "Composite Shortbow"), slot(1, "Glaive"), slot(2, "Dagger")]);
  assert.match(slotAt(markup, 0), /<span class="docker-hb-count">20<\/span>/);
  assert.doesNotMatch(slotAt(markup, 1), /docker-hb-count/);
  assert.match(slotAt(markup, 2), /<span class="docker-hb-count">×3<\/span>/);
});

test("two stock strikes of the same kind still show their names", () => {
  const twin = { ...actor, system: { actions: [entry("Jab", glaive), entry("Sweep", glaive)] } };
  const markup = slotsHtml({ strikes: strikeList(twin), economy: { attacks: 0 }, moment: "explore", hotbar: [slot(0, "Jab"), slot(1, "Sweep"), ...Array(8).fill(null)] }, (key) => key);
  assert.match(slotAt(markup, 0), /docker-hb-named/);
  assert.match(slotAt(markup, 1), /docker-hb-named/);
});

const { reachRow } = await import("../scripts/domain/strike-art.js");

test("the hover card says how far a weapon reaches", () => {
  const t = (key) => key;
  assert.deepEqual(reachRow({ isRanged: true, range: { increment: 60, max: 360 } }, 5, t), ["Range", "60/360 Range.Unit"]);
  assert.deepEqual(reachRow({ isRanged: true, range: { increment: 30 } }, 5, t), ["Range", "30/180 Range.Unit"]);
  assert.deepEqual(reachRow({ isRanged: false }, 10, t), ["Reach", "10 Range.Unit"]);
  assert.equal(reachRow({ isRanged: false }, null, t), null);
});

test("the hover card says how many actions a ranged weapon takes to reload", async () => {
  const { reloadRow } = await import("../scripts/domain/strike-art.js");
  const t = (key) => ({ Reload: "Reload", "Reload.Actions": "{n} actions", "Reload.Action": "1 action", "Reload.None": "none" })[key] ?? key;
  assert.deepEqual(reloadRow({ isRanged: true, reload: "0" }, t), ["Reload", "0"], "a bow: free");
  assert.deepEqual(reloadRow({ isRanged: true, reload: "1" }, t), ["Reload", "1"]);
  assert.deepEqual(reloadRow({ isRanged: true, reload: "2" }, t), ["Reload", "2"]);
  assert.deepEqual(reloadRow({ isRanged: true, reload: "-" }, t), ["Reload", "—"], "thrown, or loaded some other way");
  assert.deepEqual(reloadRow({ isRanged: true, system: { reload: { value: "1" } } }, t), ["Reload", "1"], "from the data when there's no getter");
  assert.deepEqual(reloadRow({ type: "melee", system: { traits: { value: ["range-increment-30", "reload-1"] } } }, t), ["Reload", "1"], "a creature's ranged attack: from its trait");
  assert.equal(reloadRow({ isRanged: false, reload: null }, t), null, "a sword has none");
  assert.equal(reloadRow({ isRanged: true, reload: null, system: {} }, t), null);
});

test("a weapon with built-in ammo never says it has none, and counts no arrows", () => {
  // What PF2e says of it: nothing is loaded, and nothing can be.
  const none = (reload) => ({ compatible: [], selected: null, loaded: [], requiresReload: reload, reloadGlyph: reload ? "1" : null, capacity: reload ? 1 : 0, remaining: reload ? 1 : 0 });
  const builtIn = { builtIn: true, baseType: null, capacity: null };
  const strikes = (item, reload) => strikeList({ ...actor, system: { actions: [{ ...entry("Growth Gun", item), ammunition: none(reload) }] } });
  const opened = (list) => dockHtml({ name: "", hp: { value: 1, max: 1, temp: 0, ratio: 1 }, saves: [], conditions: [], strikes: list, actions: [], basicActions: [], skills: [], spells: [], inventory: [], economy: null }, { tab: "strikes", openStrike: 0 }, (key) => key);
  for (const reload of [false, true]) {
    const [strike] = strikes({ ...bow, system: { ...bow.system, ammo: builtIn } }, reload);
    assert.equal(strike.count, "", "the arrows it had before the box was ticked");
    assert.doesNotMatch(opened([strike]), /NoAmmo/);
    const [plain] = strikes({ ...bow, ammo: null }, reload);
    assert.match(opened([plain]), /NoAmmo/, "any other weapon still says so");
  }
});
