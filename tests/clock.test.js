// The clock: one line in a fight; date, daylight, Treat Wounds waits and the GM's time buttons outside one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { Clock, clockHtml, clockView, parseTime, secondsUntil, treatWaits } = await import("../scripts/ui/clock.js");
const { makeDraggable } = await import("../scripts/ui/overlay.js");
const { registerSettings } = await import("../scripts/settings.js");

const tr = (key) => ({ "Clock.Treat": "Treat {name} again at {time}" })[key] ?? key;
const time = (minutes) => ({
  day: 12, hour: Math.floor(minutes / 60) % 24, minute: minutes % 60,
  plus: ({ seconds }) => time(minutes + seconds / 60),
  toFormat: (f) => `${f === "HH:mm" ? String(Math.floor(minutes / 60) % 24).padStart(2, "0") : `12h ${Math.floor(minutes / 60)}`}:${String(minutes % 60).padStart(2, "0")}`,
});
const worldClock = (over = {}) => ({ worldTime: time(518), weekday: "Oathday", month: "Gozran", dateAsString: "Oathday, 12th of Gozran, 4710 AR", timeConvention: 24, ...over });
const immune = (remaining, over = {}) => ({ slug: "effect-treat-wounds-immunity", name: "Effect: Treat Wounds Immunity", isExpired: false, remainingDuration: { expired: false, remaining }, ...over });
const member = (name, hp, effects = []) => ({ name, system: { attributes: { hp: { value: hp, max: 50 } } }, itemTypes: { effect: effects } });
const waits = [{ name: "Ezren", seconds: 2520 }, { name: "Silva", seconds: 3600 }];

test("who waits for Treat Wounds: hurt members still immune, the soonest first", () => {
  const list = treatWaits([
    member("Silva", 10, [immune(3600)]),
    member("Ezren", 40, [immune(2520)]),
    member("Healthy", 50, [immune(600)]),
    member("Expired", 10, [immune(0, { isExpired: true })]),
    member("Endless", 10, [immune(Infinity)]),
    member("Other", 10, [immune(600, { slug: "effect-battle-medicine-immunity", name: "Effect: Battle Medicine Immunity" })]),
    null,
  ]);
  assert.deepEqual(list, waits);
  assert.equal(treatWaits([member("Unslugged", 10, [immune(60, { slug: null })])]).length, 1);
});

test("outside a fight: short date, time, daylight and when someone can be treated again", () => {
  const view = clockView(worldClock(), { waits, sun: { dawnTime: { hour: 6, minute: 0 }, duskTime: { hour: 18, minute: 0 } } });
  assert.equal(view.date, "Oathday, 12 Gozran");
  const html = clockHtml(view, tr);
  assert.match(html, /data-tooltip="Oathday, 12th of Gozran, 4710 AR/);
  assert.match(html, /08:38/);
  assert.match(html, /--dawn:25\.0%;--dusk:75\.0%/);
  assert.match(html, /left:36\.0%/);
  assert.match(html, /data-tooltip="Treat Ezren again at 09:20&lt;br&gt;Treat Silva again at 09:38"[^>]*>Treat Ezren again at 09:20 <b>\+1<\/b>/);
  assert.doesNotMatch(html, /data-pass/, "only the GM passes time");
});

test("the GM passes time outside a fight", () => {
  const html = clockHtml(clockView(worldClock(), { passes: true }), tr);
  assert.deepEqual([...html.matchAll(/data-action="passTime" data-pass="(\d+)"/g)].map((m) => Number(m[1])), [60, 600, 3600, 28800, 86400]);
});

test("in a fight it is one line", () => {
  const view = clockView(worldClock(), { fighting: true, passes: true, waits });
  assert.equal(view.date, "Oathday");
  const html = clockHtml(view, tr);
  assert.match(html, /docker-clock-slim/);
  assert.doesNotMatch(html, /data-pass|Treat|docker-clock-day/);
});

test("12-hour time, names that need escaping, and no world clock", () => {
  assert.equal(clockView(worldClock({ timeConvention: 12 }), {}).time, "12h 8:38");
  assert.match(clockHtml(clockView(worldClock(), { waits: [{ name: "<Ed>", seconds: 60 }] }), tr), /Treat &lt;Ed&gt; again/);
  assert.equal(clockHtml(clockView(undefined, {}), tr), "");
});

test("a typed time is read the ways people write one", () => {
  const at = (hour, minute = 0) => ({ hour, minute });
  for (const [text, expected] of [
    ["14:30", at(14, 30)], [" 9:05 ", at(9, 5)], ["9", at(9)], ["1430", at(14, 30)], ["930", at(9, 30)], ["14.30", at(14, 30)],
    ["2:30 PM", at(14, 30)], ["2pm", at(14)], ["12 am", at(0)], ["12:15 p.m.", at(12, 15)], ["0:00", at(0)],
  ]) assert.deepEqual(parseTime(text), expected, text);
  for (const text of ["", "noon", "24:00", "14:60", "13 pm", "0 am", "2:3", "-5", "14:30:10"]) assert.equal(parseTime(text), null, text);
});

test("setting a time goes forward to the next one, never back", () => {
  const now = { hour: 14, minute: 30, second: 20 };
  assert.equal(secondsUntil(now, { hour: 15, minute: 0 }), 1780);
  assert.equal(secondsUntil(now, { hour: 14, minute: 0 }), 86400 - 1820, "14:00 tomorrow");
  assert.equal(secondsUntil(now, { hour: 14, minute: 30 }), 0, "the time it already shows is not a day away");
});

/** A page with a chat log, and a clock that keeps its classes and its parent. */
function page(context, { place = "chat", expanded = true, atBottom = true } = {}) {
  const old = { game: globalThis.game, ui: globalThis.ui, document: globalThis.document };
  context.after(() => Object.assign(globalThis, old));
  const classes = new Set();
  const home = (name) => ({ name, prepend(el) { el.parentElement = this; }, append(el) { el.parentElement = this; } });
  const body = home("body");
  const chat = home("chat");
  const seen = { scrolled: 0, place };
  globalThis.document = { body };
  globalThis.game = { settings: { get: () => seen.place } };
  globalThis.ui = { sidebar: { expanded }, chat: { element: chat, isAtBottom: atBottom, scrollBottom: async () => { seen.scrolled += 1; } } };
  const element = { parentElement: body, offsetHeight: 60, classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } };
  const clock = Object.assign(Object.create(Clock.prototype), { element });
  return { clock, element, classes, seen, chat, body };
}

test("the clock goes to the top of the chat log when asked to, and back", (context) => {
  const { clock, element, classes, seen, chat, body } = page(context);
  clock.place();
  assert.equal(element.parentElement, chat);
  assert.ok(classes.has("docker-in-chat"));
  seen.place = "corner";
  clock.place();
  assert.equal(element.parentElement, body);
  assert.ok(!classes.has("docker-in-chat"));
});

test("with the sidebar folded away, or no chat log, the clock is in its usual place", (context) => {
  const { clock, element, body, chat } = page(context, { expanded: false });
  clock.place();
  assert.equal(element.parentElement, body);
  ui.sidebar.expanded = true;
  clock.place();
  assert.equal(element.parentElement, chat);
  ui.chat.element = null;
  clock.place();
  assert.equal(element.parentElement, body);
});

test("the newest message stays in view when the clock takes room or gets taller, and a log scrolled up is left alone", (context) => {
  const { clock, element, seen } = page(context);
  clock.place();
  assert.equal(seen.scrolled, 1);
  clock.place();
  assert.equal(seen.scrolled, 1, "nothing changed");
  element.offsetHeight = 30;
  clock.place();
  assert.equal(seen.scrolled, 2);
  ui.chat.isAtBottom = false;
  element.offsetHeight = 60;
  clock.place();
  assert.equal(seen.scrolled, 2);
});

/** The page above with the chat log on the right, a clock to drag, and a setting that remembers. */
function draggable(context, place) {
  const p = page(context, { place });
  const old = { window: globalThis.window, localStorage: globalThis.localStorage };
  context.after(() => Object.assign(globalThis, old));
  const on = {};
  const stored = new Map([["pf2e-docker.position.clock", "{\"x\":5,\"y\":5}"]]);
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key) };
  globalThis.window = { innerWidth: 1000, innerHeight: 800, addEventListener: (name, fn) => { on[name] = fn; } };
  const chatClasses = new Set();
  Object.assign(p.chat, { getBoundingClientRect: () => ({ left: 700, right: 1000, top: 50, bottom: 800 }), classList: { toggle: (name, add) => (add ? chatClasses.add(name) : chatClasses.delete(name)) } });
  game.settings.set = async (_m, _key, value) => { p.seen.place = value; };
  const { element } = p;
  const style = { removeProperty(name) { delete this[name]; } };
  Object.assign(element, { id: "clock", style, addEventListener: (name, fn) => { on[`own-${name}`] = fn; } });
  Object.assign(element.classList, { add() {}, remove: (name) => p.classes.delete(name) });
  // Wider in the chat log than over the map.
  element.getBoundingClientRect = () => ({ left: element.parentElement === p.chat ? 700 : 100, top: 60, width: element.parentElement === p.chat ? 300 : 200, height: 60 });
  makeDraggable(element, p.clock);
  const down = (x, y) => on["own-pointerdown"]({ button: 0, clientX: x, clientY: y, target: { closest: () => null } });
  const move = (x, y) => on.pointermove({ clientX: x, clientY: y });
  const up = async (x, y) => { on.pointerup({ clientX: x, clientY: y }); await null; await null; };
  return { ...p, style, stored, chatClasses, down, move, up };
}

test("dropping the clock on the chat log pins it to the top", async (context) => {
  const { element, seen, chat, chatClasses, stored, style, down, move, up } = draggable(context, "corner");
  down(150, 70);
  move(400, 300);
  assert.ok(!chatClasses.has("docker-drop"));
  move(800, 300);
  assert.ok(chatClasses.has("docker-drop"), "the log shows where it will go");
  await up(800, 300);
  assert.equal(seen.place, "chat");
  assert.equal(element.parentElement, chat);
  assert.ok(!chatClasses.has("docker-drop"));
  assert.equal(stored.size, 0, "off the chat log again it goes to its usual place, not back over the chat");
  assert.equal(style.left, undefined);
});

test("dragging the clock off the chat log puts it where it is dropped", async (context) => {
  const { clock, element, seen, body, classes, stored, style, down, move, up } = draggable(context, "chat");
  clock.place();
  down(850, 70);
  move(400, 300);
  assert.equal(element.parentElement, body);
  assert.match(style.left, /300px/, "held at the same part of it, though it is narrower over the map");
  clock.place();
  assert.equal(element.parentElement, body, "a redraw meanwhile doesn't take it back");
  await up(400, 300);
  assert.equal(seen.place, "corner");
  assert.ok(!classes.has("docker-in-chat"));
  assert.equal(stored.size, 1);
});

test("a click on the pinned clock, or a short drag within the chat log, leaves it pinned", async (context) => {
  const { clock, element, seen, chat, down, move, up } = draggable(context, "chat");
  clock.place();
  down(850, 70);
  await up(850, 70);
  assert.equal(element.parentElement, chat);
  down(850, 70);
  move(860, 200);
  await up(860, 200);
  assert.equal(seen.place, "chat");
  assert.equal(element.parentElement, chat);
});

test("with another tab open there is no chat log to drop it on", async (context) => {
  const { chat, seen, down, move, up } = draggable(context, "corner");
  chat.getBoundingClientRect = () => ({ left: 0, right: 0, top: 0, bottom: 0 });
  down(150, 70);
  move(800, 300);
  await up(800, 300);
  assert.equal(seen.place, "corner");
});

test("where the clock goes is a setting, in its corner unless changed", (context) => {
  const old = globalThis.game;
  context.after(() => { globalThis.game = old; });
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; } } };
  registerSettings();
  const { choices, default: first, scope, name, hint } = registered.clockPlace;
  assert.deepEqual([Object.keys(choices), first, scope], [["corner", "chat"], "corner", "client"]);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  for (const key of [name, hint, ...Object.values(choices)]) assert.equal(typeof key.split(".").reduce((o, part) => o?.[part], lang), "string", key);
});

test("only the GM can click the time to set it, and not during a fight", () => {
  const html = (options) => clockHtml(clockView(worldClock(), options), tr);
  assert.match(html({ passes: true }), /<button type="button" class="docker-clock-time docker-clock-edit" data-action="setTime"[^>]*>08:38</);
  assert.doesNotMatch(html({}), /setTime/);
  assert.doesNotMatch(html({ passes: true, fighting: true }), /setTime/);
});

test("downtime on wins over the tag buttons' own border: it comes after them", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  const on = css.indexOf(".docker-clock .docker-clock-downtime.docker-on");
  assert.ok(on > css.indexOf(".docker-clock button.docker-clock-tag {"), "after the tag buttons");
  assert.match(css.slice(on, css.indexOf("}", on)), /border: 1px solid var\(--docker-good\)/);
});

test("downtime: the GM switches it on the clock, and everyone sees it is on", () => {
  const clock = { worldTime: { day: 1, hour: 10, minute: 0, toFormat: () => "10:00", plus: () => ({ toFormat: () => "" }) }, weekday: "Moonday", month: "Abadius", timeConvention: 24 };
  const gm = clockHtml(clockView(clock, { downtime: false, setsDowntime: true }), (key) => key);
  assert.match(gm, /<button type="button" class="docker-clock-tag docker-clock-downtime" data-action="toggleDowntime" aria-pressed="false"[^>]*><i class="fa-solid fa-mug-hot"><\/i>Clock\.Downtime<\/button>/);
  assert.match(clockHtml(clockView(clock, { downtime: true, setsDowntime: true }), (key) => key), /docker-clock-downtime docker-on" data-action="toggleDowntime" aria-pressed="true"/);
  assert.match(clockHtml(clockView(clock, { downtime: true }), (key) => key), /<span class="docker-clock-tag docker-clock-downtime docker-on"><i class="fa-solid fa-mug-hot"><\/i>Clock\.Downtime<\/span>/);
  assert.doesNotMatch(clockHtml(clockView(clock, { downtime: false }), (key) => key), /Clock\.Downtime/, "players don't see it while it is off");
  assert.doesNotMatch(clockHtml(clockView(clock, { fighting: true, downtime: true, setsDowntime: true }), (key) => key), /Clock\.Downtime/, "not in a fight");
});
