// With Calendaria on, the clock takes its date, daylight, weather, season, moon and festival from Calendaria's API.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
globalThis.game ??= { i18n: { localize: (key) => key } };
const { clockHtml, clockView, readCalendaria } = await import("../scripts/ui/clock.js");

const tr = (key) => key;
const time = (minutes) => ({ day: 8, hour: Math.floor(minutes / 60), minute: minutes % 60, plus: () => time(minutes), toFormat: () => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}` });
const worldClock = { worldTime: time(529), weekday: "Oathday", month: "Erastus", dateAsString: "Oathday, 8th of Erastus, 4724 AR", timeConvention: 24 };

// What Calendaria's API and weather manager give.
const calendaria = (over = {}) => ({
  api: {
    getActiveCalendar: () => ({ days: { hoursPerDay: 24 } }),
    formatDate: (_date, format) => ({ ordinal: "8th of Erastus", yearEra: "4724 AR" })[format],
    getCurrentWeekday: () => ({ name: "Oathday" }),
    getSunrise: () => 5.2,
    getSunset: () => 20.5,
    getCurrentSeason: () => ({ name: "Summer", icon: "fas fa-sun" }),
    getMoonPhase: () => ({ name: "Waxing Gibbous", icon: "modules/calendaria/moon.svg" }),
    getCurrentFestival: () => ({ name: "Burning Blades", icon: "fa-fire" }),
    ...over.api,
  },
  managers: { WeatherManager: {
    getCurrentWeather: () => ({ label: "Light Rain", icon: "fas fa-cloud-rain" }),
    getTemperature: () => 18,
    formatTemperature: (c) => `${c}°C`,
    ...over.weather,
  } },
});

test("Calendaria's date, year and sun times; its sunrise and sunset mark the daylight bar", () => {
  const cal = readCalendaria(calendaria(), 24);
  assert.equal(cal.date, "Oathday, 8th of Erastus");
  assert.deepEqual([cal.year, cal.sunrise, cal.sunset], ["4724 AR", "05:12", "20:30"]);
  const view = clockView(worldClock, { cal });
  assert.equal(view.date, "Oathday, 8th of Erastus");
  assert.ok(Math.abs(view.dawn - 5.2 / 24) < 1e-9 && Math.abs(view.dusk - 20.5 / 24) < 1e-9);
});

test("weather, season, moon and festival are tags; one Calendaria has nothing for is left out", () => {
  const tags = readCalendaria(calendaria(), 24).tags;
  assert.deepEqual(tags.map((tag) => tag.text), ["Light Rain 18°C", "Summer", "Waxing Gibbous", "Burning Blades"]);
  assert.deepEqual(tags.map((tag) => tag.icon), ["fa-cloud-rain", "fa-sun", "fa-moon", "fa-fire"]);
  const bare = readCalendaria(calendaria({ api: { getCurrentFestival: () => null, getCurrentSeason: () => null }, weather: { getCurrentWeather: () => null } }), 24);
  assert.deepEqual(bare.tags.map((tag) => tag.text), ["Waxing Gibbous"]);
});

test("without Calendaria or its calendar, nothing changes", () => {
  assert.equal(readCalendaria(undefined), null);
  assert.equal(readCalendaria(calendaria({ api: { getActiveCalendar: () => null } })), null);
  const plain = clockView(worldClock, {});
  assert.equal(plain.date, "Oathday, 8 Erastus");
  assert.doesNotMatch(clockHtml(plain, tr), /docker-clock-tags|docker-clock-sub/);
});

test("the clock shows the year, sunrise and sunset with their icons, and the tags; in a fight only the weather", () => {
  const cal = readCalendaria(calendaria(), 24);
  const html = clockHtml(clockView(worldClock, { cal }), tr);
  assert.match(html, /<small class="docker-clock-sub">4724 AR<span class="docker-clock-sun" data-tooltip="Clock\.Sunrise"><i class="fa-solid fa-sunrise"><\/i>05:12<\/span><span class="docker-clock-sun" data-tooltip="Clock\.Sunset"><i class="fa-solid fa-sunset"><\/i>20:30<\/span><\/small>/);
  assert.match(html, /docker-clock-tags.*fa-cloud-rain.*Light Rain 18°C.*Burning Blades/s);
  const slim = clockHtml(clockView(worldClock, { cal, fighting: true }), tr);
  assert.match(slim, /Oathday/);
  assert.match(slim, /docker-clock-tag[^s].*18°C/s);
  assert.doesNotMatch(slim, /Summer|Burning Blades|docker-clock-sub/);
});

test("with no sun times, the line is only the year", () => {
  const cal = readCalendaria(calendaria({ api: { getSunrise: () => null } }), 24);
  assert.match(clockHtml(clockView(worldClock, { cal }), tr), /<small class="docker-clock-sub">4724 AR<\/small>/);
});

const note = (id, name, at = null, over = {}) => ({ id, name, flagData: { allDay: !at, startDate: at ? { hour: at[0], minute: at[1] } : {}, icon: "fas fa-flag", color: "#e07a5f", ...over } });
const withNotes = (notes) => calendaria({ api: { getCurrentDateTime: () => ({ year: 4710, month: 6, day: 8 }), getNotesForDate: (y, m, d) => (y === 4710 && m === 6 && d === 8 ? notes : []) } });

test("the day's notes the user may see, in Calendaria's order: time or all day, icon and colour", () => {
  const cal = readCalendaria(withNotes([note("a", "Market day"), note("b", "Wagon arrives", [10, 0]), note("c", "<i>Raid</i>", [22, 5], { icon: "x.webp" })]), 24);
  assert.deepEqual(cal.notes.map((n) => [n.id, n.name, n.time, n.icon, n.color]), [
    ["a", "Market day", "", "fa-flag", "#e07a5f"],
    ["b", "Wagon arrives", "10:00", "fa-flag", "#e07a5f"],
    ["c", "<i>Raid</i>", "22:05", "fa-note-sticky", "#e07a5f"],
  ]);
});

test("three notes show, the rest are a link to the calendar; the time of an all-day one says so", () => {
  const notes = ["A", "B", "C", "D", "E"].map((name, i) => note(name.toLowerCase(), name, i ? [8 + i, 0] : null));
  const html = clockHtml(clockView(worldClock, { cal: readCalendaria(withNotes(notes), 24) }), tr);
  assert.equal(html.match(/data-action="openNote"/g).length, 3);
  assert.match(html, /data-action="openNote" data-note="a"[^>]*><i class="fa-solid fa-flag" style="color:#e07a5f"><\/i><b>Clock\.AllDay<\/b><span>A<\/span>/);
  assert.match(html, /data-action="openClock"[^>]*class="docker-clock-more">Clock\.More/);
  assert.doesNotMatch(html, /<span>D<\/span>/);
});

test("in a fight only how many notes there are; none, no notes part at all", () => {
  const cal = readCalendaria(withNotes([note("a", "A"), note("b", "B")]), 24);
  const slim = clockHtml(clockView(worldClock, { cal, fighting: true }), tr);
  assert.match(slim, /docker-clock-count[^>]*><i class="fa-solid fa-note-sticky"><\/i>2</);
  assert.doesNotMatch(slim, /openNote/);
  const none = clockHtml(clockView(worldClock, { cal: readCalendaria(withNotes([]), 24) }), tr);
  assert.doesNotMatch(none, /docker-clock-notes|docker-clock-count/);
});

test("a colour that isn't one is not written into the page", () => {
  const cal = readCalendaria(withNotes([note("a", "A", null, { color: "red;background:url(x)" })]), 24);
  assert.doesNotMatch(clockHtml(clockView(worldClock, { cal }), tr), /url\(x\)/);
});

test("on hover: Calendaria's full date, and that a click opens its calendar", () => {
  const cal = readCalendaria(calendaria({ api: { formatDate: (_d, f) => ({ ordinal: "8th of Erastus", yearEra: "4710 AR", dateFull: "Oathday, 8 Erastus 4710" })[f] } }), 24);
  const html = clockHtml(clockView(worldClock, { cal }), tr);
  assert.match(html, /data-action="openClock" data-tooltip="Oathday, 8 Erastus 4710&lt;br&gt;Clock\.OpenCalendar"/);
  assert.match(clockHtml(clockView(worldClock, {}), tr), /data-tooltip="Oathday, 8th of Erastus, 4724 AR&lt;br&gt;Clock\.Open"/);
});

const timed = (running) => ({ ...calendaria(), managers: { ...calendaria().managers, TimeClock: { running } } });

test("with Calendaria's pause sync on, the clock says whether time is running or stopped", () => {
  assert.equal(readCalendaria(timed(true), 24, { sync: true }).run, "live");
  assert.equal(readCalendaria(timed(false), 24, { sync: true }).run, "held");
  assert.equal(readCalendaria(timed(true), 24, { sync: false }).run, null, "sync off: nothing to show");
  assert.equal(readCalendaria(timed(true), 24).run, null);
});

test("running: a live dot by the time; stopped: a pause mark; both named on hover, in a fight too", () => {
  const html = (running, fighting = false) => clockHtml(clockView(worldClock, { cal: readCalendaria(timed(running), 24, { sync: true }), fighting }), tr);
  assert.match(html(true), /class="docker-clock docker-clock-live"/);
  assert.match(html(true), /<span class="docker-clock-run" data-tooltip="Clock\.Live"><i class="docker-clock-dot"><\/i><\/span>/);
  assert.match(html(false), /class="docker-clock docker-clock-held"/);
  assert.match(html(false), /<span class="docker-clock-run" data-tooltip="Clock\.Held"><i class="fa-solid fa-pause"><\/i><\/span>/);
  assert.match(html(true, true), /docker-clock-slim docker-clock-live.*docker-clock-dot/s);
  assert.doesNotMatch(clockHtml(clockView(worldClock, { cal: readCalendaria(timed(true), 24) }), tr), /docker-clock-run|docker-clock-live/);
});

test("for the GM the weather tag is a button to Calendaria's weather window; for players it stays a tag", () => {
  const cal = readCalendaria(calendaria(), 24);
  const gm = clockHtml(clockView(worldClock, { cal, setsWeather: true }), tr);
  assert.match(gm, /<button type="button" class="docker-clock-tag docker-clock-weather" data-action="openWeather" data-tooltip="Clock\.Weather"><i class="fa-solid fa-cloud-rain"><\/i>Light Rain 18°C<\/button>/);
  assert.match(gm, /<span class="docker-clock-tag docker-clock-season">/, "only the weather");
  const player = clockHtml(clockView(worldClock, { cal }), tr);
  assert.doesNotMatch(player, /openWeather/);
  assert.match(player, /<span class="docker-clock-tag docker-clock-weather">/);
  assert.match(clockHtml(clockView(worldClock, { cal, setsWeather: true, fighting: true }), tr), /data-action="openWeather"/);
});

test("+1 day passes a day of the calendar Calendaria has, which need not be 24 hours", () => {
  const day = (days) => readCalendaria(calendaria({ api: { getActiveCalendar: () => ({ days }) } }), 24);
  const passes = (cal) => [...clockHtml(clockView(worldClock, { cal, passes: true }), tr).matchAll(/data-pass="(\d+)"/g)].map((m) => Number(m[1])).at(-1);
  assert.equal(passes(day({ hoursPerDay: 20, minutesPerHour: 60, secondsPerMinute: 60 })), 72000);
  assert.equal(passes(day({ hoursPerDay: 24 })), 86400);
  assert.equal(passes(null), 86400);
});

test("a name Calendaria gives as a key is shown translated, and markup in it is escaped", () => {
  const cal = readCalendaria(calendaria({ api: { getCurrentFestival: () => ({ name: "<b>Fest</b>" }) } }), 24);
  assert.doesNotMatch(clockHtml(clockView(worldClock, { cal }), tr), /<b>Fest/);
});
