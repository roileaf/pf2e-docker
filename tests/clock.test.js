// The clock: one line in a fight; date, daylight, Treat Wounds waits and the GM's time buttons outside one.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { clockHtml, clockView, parseTime, secondsUntil, treatWaits } = await import("../scripts/ui/clock.js");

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
  assert.deepEqual([...html.matchAll(/data-action="passTime" data-pass="(\d+)"/g)].map((m) => Number(m[1])), [600, 3600, 28800]);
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

test("only the GM can click the time to set it, and not during a fight", () => {
  const html = (options) => clockHtml(clockView(worldClock(), options), tr);
  assert.match(html({ passes: true }), /<button type="button" class="docker-clock-time docker-clock-edit" data-action="setTime"[^>]*>08:38</);
  assert.doesNotMatch(html({}), /setTime/);
  assert.doesNotMatch(html({ passes: true, fighting: true }), /setTime/);
});
