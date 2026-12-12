// Where the dock's info card opens, and reaching it with the pointer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attachDetails, bareCard, detailSpot, headingTo, hiddenLine } from "../scripts/ui/details.js";
import { registerSettings } from "../scripts/settings.js";

const button = { left: 800, right: 1000, top: 700, bottom: 740, width: 200 };
const view = { right: 1600, height: 1000 };
const dock = (left, right, bottom = 990) => ({ left, right, bottom });
const spot = (place, at, { target = button, within = view } = {}) => detailSpot(target, at, within, { place, heightAt: () => 400 });

test("the card stands beside the dock, level with its bottom, on the side with more room", () => {
  assert.deepEqual(spot("beside", dock(700, 1200)), { left: 352, top: 590, width: 340 });
  assert.deepEqual(spot("beside", dock(400, 900)), { left: 908, top: 590, width: 340 });
});

test("it stays put from one button to the next", () => {
  const other = { ...button, left: 720, right: 780, top: 900, width: 60 };
  assert.deepEqual(spot("beside", dock(700, 1200), { target: other }), spot("beside", dock(700, 1200)));
});

test("a side can be chosen; without room there the card takes the other one", () => {
  assert.equal(spot("left", dock(500, 1000)).left, 152);
  assert.equal(spot("right", dock(700, 1200)).left, 1208);
  assert.equal(spot("right", dock(700, 1500)).left, 352);
  assert.equal(spot("left", dock(100, 900)).left, 908);
});

test("a tight side makes the card narrower before giving up on it", () => {
  assert.deepEqual(spot("right", dock(700, 1280)), { left: 1288, top: 590, width: 304 });
  assert.equal(spot("right", dock(633, 1361), { within: { right: 1646, height: 1056 } }).width, 269, "a full HD window with the sidebar open");
});

test("above the button, when chosen or when neither side has room; below when it must", () => {
  assert.deepEqual(spot("above", dock(700, 1200)), { left: 730, top: 294, width: 340 });
  const within = { right: 1100, height: 1000 };
  assert.deepEqual(spot("beside", dock(200, 900), { within }), { left: 730, top: 294, width: 340 });
  assert.deepEqual(spot("beside", dock(200, 900), { within, target: { ...button, top: 100, bottom: 140 } }), { left: 730, top: 146, width: 340 });
});

test("it never leaves the window, also with the dock at the top", () => {
  assert.equal(spot("beside", dock(700, 1200, 120)).top, 8);
  assert.equal(spot("beside", dock(700, 1200, 1100)).top, 592);
});

test("the place is a setting with a name for each choice", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; } } };
  registerSettings();
  const { choices, default: first } = registered.dockCardPlace;
  assert.deepEqual(Object.keys(choices), ["beside", "left", "right", "above"]);
  assert.equal(first, "beside");
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  for (const key of Object.values(choices)) assert.equal(typeof key.split(".").reduce((o, part) => o?.[part], lang), "string", key);
});

const card = { left: 300, right: 640, top: 600, bottom: 990 };

test("heading for the card: the way the pointer goes leads to it", () => {
  assert.equal(headingTo({ x: 900, y: 700 }, { x: 880, y: 702 }, card), true);
  assert.equal(headingTo({ x: 900, y: 520 }, { x: 880, y: 528 }, card), true, "down and across, from the panel above");
  assert.equal(headingTo({ x: 900, y: 700 }, { x: 920, y: 700 }, card), false, "away from it");
  assert.equal(headingTo({ x: 900, y: 700 }, { x: 900, y: 680 }, card), false, "up to the next row");
  assert.equal(headingTo({ x: 900, y: 700 }, { x: 899, y: 700 }, card), false, "as good as still");
  assert.equal(headingTo({ x: 500, y: 400 }, { x: 502, y: 420 }, card), true, "from above");
});

/** The dock with a card open for tile "a", tile "b" on the way to it, and the pointer to move. */
async function opened(context) {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const cards = [];
  const box = (rect) => ({ getBoundingClientRect: () => rect });
  globalThis.window = { innerWidth: 1600, innerHeight: 1000 };
  globalThis.document = {
    querySelector: () => null,
    body: { append: (element) => cards.push(element) },
    createElement: () => {
      const on = {};
      const element = { ...box(card), style: {}, on, addEventListener: (type, fn) => { on[type] = fn; }, contains: () => false, remove() { cards.splice(cards.indexOf(element), 1); } };
      return element;
    },
  };
  globalThis.foundry = { applications: { ux: { TextEditor: { implementation: { enrichHTML: async (html) => html } } } } };
  globalThis.game = { i18n: { localize: (key) => key, has: () => false }, settings: { get: () => "beside" } };
  globalThis.CONFIG = {};
  const items = new Map(["a", "b"].map((id) => [id, { name: id, type: "action", system: { description: { value: `about ${id}` } } }]));
  const on = {};
  const hide = attachDetails({ querySelectorAll: () => [box({ left: 648, right: 1200, top: 600, bottom: 990, width: 552, height: 390 })], addEventListener: (type, fn) => { on[type] = fn; } }, () => ({ items }));
  const tile = (id) => {
    const element = { ...box(button), dataset: { detail: `item:${id}` }, isConnected: true, classList: { contains: () => false }, contains: (other) => other === element, querySelector: () => null };
    element.closest = (q) => (q === "[data-detail]" ? element : null);
    return element;
  };
  const tiles = { a: tile("a"), b: tile("b") };
  const tick = async (ms) => {
    context.mock.timers.tick(ms);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const over = (id, x, y = 700) => on.pointerover({ target: tiles[id], clientX: x, clientY: y });
  const out = (id) => on.pointerout({ target: tiles[id], relatedTarget: null });
  const move = async (x, y = 700) => {
    on.pointermove({ clientX: x, clientY: y });
    await tick(20);
  };
  over("a", 1000);
  await tick(260);
  const showing = () => cards.map((c) => c.innerHTML.match(/about (\w)/)[1]).join("");
  assert.equal(showing(), "a");
  return { cards, tiles, hide, over, out, move, tick, showing };
}

test("crossing another button on the way to the card keeps the card", async (context) => {
  const { cards, over, out, move, tick, showing } = await opened(context);
  for (const x of [980, 960, 940]) await move(x);
  out("a");
  over("b", 920);
  for (const x of [900, 860, 820, 780, 740, 700, 660]) await move(x);
  assert.equal(showing(), "a");
  cards[0].on.pointerenter();
  await tick(2000);
  assert.equal(showing(), "a", "and it stays while the pointer is in it");
});

test("a quick start from rest, straight onto another button, keeps the card too", async (context) => {
  const { cards, over, out, move, tick, showing } = await opened(context);
  out("a");
  over("b", 900); // the browser says where the pointer is twice: what it is over, then that it moved
  await move(900);
  await move(780);
  assert.equal(showing(), "a");
  cards[0].on.pointerenter();
  await tick(2000);
  assert.equal(showing(), "a");
});

test("stopping on another button, or turning to it, shows that one", async (context) => {
  const { over, out, move, tick, showing } = await opened(context);
  for (const x of [980, 960]) await move(x);
  out("a");
  over("b", 940);
  await tick(250);
  await tick(500);
  assert.equal(showing(), "b");
});

test("going to another button that isn't on the way shows it without a wait", async (context) => {
  const { over, out, move, tick, showing } = await opened(context);
  for (const x of [1010, 1030]) await move(x);
  out("a");
  over("b", 1050);
  assert.equal(showing(), "", "the old card goes at once");
  await tick(500);
  assert.equal(showing(), "b");
});

test("a card goes away with the button it was about, unless it is being read", async (context) => {
  const { cards, tiles, hide, showing } = await opened(context);
  hide.ifGone();
  assert.equal(showing(), "a", "still there");
  tiles.a.isConnected = false;
  cards[0].matches = (selector) => selector === ":hover";
  hide.ifGone();
  assert.equal(showing(), "a", "the pointer is in the card");
  cards[0].matches = () => false;
  hide.ifGone();
  assert.equal(showing(), "");
});

// With "pictures only" a slot says everything on hover.
test("a slot with nothing to read still says its name, its roll, why it can't be used and what a click does", () => {
  const html = bareCard({ name: "Jaws <1>", line: "<b>+14</b>", note: { text: "Too far\n30 ft", works: false }, hint: "Right-click: more" });
  assert.match(html, /<header><b>Jaws &lt;1&gt;<\/b><\/header>/);
  assert.match(html, /docker-detail-line"><b>\+14<\/b></);
  assert.match(html, /docker-detail-verdict docker-v-no">Too far<br>30 ft</);
  assert.match(html, /<footer>Right-click: more<\/footer>/);
  assert.equal(bareCard({ name: "Jaws" }), "<header><b>Jaws</b></header>");
});

test("a reason and the click hint are two lines", () => {
  assert.match(bareCard({ name: "Jaws", hint: "No actions left\nRight-click: more" }), /<footer>No actions left<br>Right-click: more<\/footer>/);
});

test("the line a small slot hides is told on hover, unless the reason says it already", () => {
  const slot = ({ shown = false, dim = false } = {}) => ({
    classList: { contains: (name) => name === "docker-dim" && dim },
    querySelector: () => ({ getClientRects: () => (shown ? [{}] : []), cloneNode: () => ({ innerHTML: "<b>+14</b>", querySelectorAll: () => [] }) }),
  });
  assert.equal(hiddenLine(slot()), "<b>+14</b>");
  assert.equal(hiddenLine(slot({ shown: true })), "");
  assert.equal(hiddenLine(slot({ dim: true })), "");
  assert.equal(hiddenLine({ classList: { contains: () => false }, querySelector: () => null }), "");
});

test("the first card comes after a short rest; the next one, while cards are up, at once", async (context) => {
  const { over, out, move, tick, showing } = await opened(context);
  for (const x of [1010, 1030]) await move(x);
  out("a");
  over("b", 1050);
  await tick(80);
  assert.equal(showing(), "b", "one card open already: the next one doesn't wait");
});
