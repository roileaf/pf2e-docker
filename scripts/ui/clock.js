// Clock (top right, or at the top of the chat log): the date and time from the system's world clock. In a fight it is one line; outside one it
// also shows the daylight, when someone hurt can have their wounds treated again, and the GM's time buttons.
// Dice tray (bottom right): click a die to roll it, shift-click to build a pool and click Roll.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { esc, tip, tipHtml, tipName } from "./dock-view.js";
import { dockArea } from "./dock-place.js";
import { Overlay, trayLift } from "./overlay.js";

const t = (key) => game.i18n.localize(`${I18N}.${key}`);

// Seconds the GM's buttons pass.
const STEPS = [[600, "Clock.TenMinutes"], [3600, "Clock.Hour"], [28800, "Clock.EightHours"], ["day", "Clock.Day"]];

/** Hurt party members still immune to Treat Wounds (the system's effect), the soonest to be treated first. */
export function treatWaits(members) {
  return members
    .flatMap((actor) => {
      const hp = actor?.system?.attributes?.hp;
      if (!(hp?.value < hp?.max)) return [];
      const left = (actor.itemTypes?.effect ?? [])
        .filter((effect) => /treat[- ]wounds[- ]immunity/i.test(effect.slug ?? effect.name) && !effect.isExpired)
        .map((effect) => effect.remainingDuration?.remaining)
        .filter((seconds) => Number.isFinite(seconds) && seconds > 0);
      return left.length ? [{ name: actor.name, seconds: Math.max(...left) }] : [];
    })
    .sort((a, b) => a.seconds - b.seconds);
}

const loc = (text) => (text ? game.i18n.localize(String(text)) : "");
/** A Font Awesome icon's own class out of Calendaria's ("fas fa-sun" → "fa-sun"); null for a picture or nothing. */
const faIcon = (icon) => /(?:^|\s)(fa-[a-z0-9-]+)/.exec(String(icon ?? ""))?.[1] ?? null;
/** Decimal hours → "05:12" or "5:12 am". */
function hours(value, convention) {
  const total = Math.round(value * 60);
  const hour = Math.floor(total / 60) % 24;
  const minute = String(total % 60).padStart(2, "0");
  return convention === 12 ? `${hour % 12 || 12}:${minute} ${hour < 12 ? "am" : "pm"}` : `${String(hour).padStart(2, "0")}:${minute}`;
}

/**
 * What Calendaria adds to the clock, from its global (`globalThis.CALENDARIA`): its date, the year and sun times,
 * where its sunrise and sunset are in the day, and tags for the weather, season, moon and festival it has.
 * Null without Calendaria or an active calendar.
 */
export function readCalendaria(calendaria, convention = 24, { sync = false } = {}) {
  const api = calendaria?.api;
  const calendar = api?.getActiveCalendar?.();
  if (!calendar) return null;
  const perDay = Number(calendar.days?.hoursPerDay) || 24;
  const daySeconds = perDay * (Number(calendar.days?.minutesPerHour) || 60) * (Number(calendar.days?.secondsPerMinute) || 60);
  const weekday = loc(api.getCurrentWeekday?.()?.name);
  const day = api.formatDate?.(null, "ordinal") ?? "";
  // Number(null) is 0, a sunrise at midnight: nothing stays nothing.
  const rise = Number(api.getSunrise?.() ?? NaN);
  const set = Number(api.getSunset?.() ?? NaN);
  const sun = Number.isFinite(rise) && Number.isFinite(set) && rise < set ? { rise, set } : null;
  const weatherManager = calendaria.managers?.WeatherManager;
  const weather = weatherManager?.getCurrentWeather?.(null, globalThis.game?.scenes?.active);
  const temperature = weather ? weatherManager.formatTemperature?.(weatherManager.getTemperature?.()) : "";
  // Calendaria gives each user only the notes they may see, in the order of the day.
  const today = api.getCurrentDateTime?.();
  const notes = today ? (api.getNotesForDate?.(today.year, today.month, today.day) ?? []) : [];
  const tag = (kind, item, fallback, text = loc(item?.name)) => (item && text ? { kind, icon: faIcon(item.icon) ?? fallback, text } : null);
  return {
    weekday,
    date: [weekday, day].filter(Boolean).join(", "),
    // With its pause sync on, Calendaria's clock runs while the game does: say whether it is running.
    run: sync ? (calendaria.managers?.TimeClock?.running ? "live" : "held") : null,
    daySeconds,
    fullDate: api.formatDate?.(null, "dateFull") ?? "",
    year: api.formatDate?.(null, "yearEra") ?? "",
    sunrise: sun ? hours(sun.rise, convention) : "",
    sunset: sun ? hours(sun.set, convention) : "",
    dawn: sun ? sun.rise / perDay : null,
    dusk: sun ? sun.set / perDay : null,
    notes: notes.map(({ id, name, flagData = {} }) => ({
      id,
      name: name ?? "",
      time: flagData.allDay || !Number.isFinite(flagData.startDate?.hour) ? "" : hours(flagData.startDate.hour + (flagData.startDate.minute ?? 0) / 60, convention),
      icon: faIcon(flagData.icon) ?? "fa-note-sticky",
      color: /^#[0-9a-f]{3,8}$/i.test(flagData.color ?? "") ? flagData.color : "",
    })),
    tags: [
      tag("weather", weather, "fa-cloud", [loc(weather?.label), temperature].filter(Boolean).join(" ")),
      tag("season", api.getCurrentSeason?.(), "fa-leaf"),
      tag("moon", api.getMoonPhase?.(), "fa-moon"),
      tag("festival", api.getCurrentFestival?.(), "fa-star"),
    ].filter(Boolean),
  };
}

/**
 * What the clock shows, from the system's world clock; null without one. `cal`: from readCalendaria, which then
 * gives the date, the daylight and the tags. `waits`: from treatWaits; `sun`: the
 * system's { dawnTime, duskTime }; `passes`: whether this user passes time.
 */
export function clockView(worldClock, { fighting = false, waits = [], passes = false, sun = null, cal = null, setsWeather = false, downtime = false, setsDowntime = false } = {}) {
  const now = worldClock?.worldTime;
  if (!now) return null;
  const format = (at) => at.toFormat(worldClock.timeConvention === 12 ? "h:mm a" : "HH:mm");
  const ofDay = ({ hour, minute }) => (hour * 60 + minute) / 1440;
  return {
    slim: fighting,
    date: fighting ? (cal?.weekday || worldClock.weekday) : cal?.date || `${worldClock.weekday}, ${now.day} ${worldClock.month}`,
    year: cal?.year ?? "",
    sunrise: cal?.sunrise ?? "",
    sunset: cal?.sunset ?? "",
    notes: cal?.notes ?? [],
    tags: (cal?.tags ?? []).filter((tag) => !fighting || tag.kind === "weather"),
    fullDate: cal?.fullDate || worldClock.dateAsString,
    run: cal?.run ?? null,
    // A day of Calendaria's calendar, which need not be 24 hours.
    daySeconds: cal?.daySeconds || 86400,
    // The GM can open Calendaria's weather window from the weather tag.
    setsWeather: Boolean(cal && setsWeather),
    // Downtime, which brings up everyone's downtime bar: the GM's switch; the others see it only while it is on.
    downtime: !fighting && Boolean(downtime),
    setsDowntime: !fighting && Boolean(setsDowntime),
    // A click opens Calendaria's calendar when it is on.
    opens: cal ? "Clock.OpenCalendar" : "Clock.Open",
    time: format(now),
    day: ofDay(now),
    dawn: cal?.dawn ?? ofDay(sun?.dawnTime ?? { hour: 5, minute: 0 }),
    dusk: cal?.dusk ?? ofDay(sun?.duskTime ?? { hour: 19, minute: 0 }),
    waits: waits.map(({ name, seconds }) => ({ name, time: format(now.plus({ seconds })) })),
    passes,
  };
}

/** "14:30", "1430", "9", "2:30 pm" → { hour, minute }; null for anything else. */
export function parseTime(text) {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?\s*(?:([ap])\.?m\.?)?$/i.exec(String(text).trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (match[3].toLowerCase() === "p" ? 12 : 0);
  }
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** Seconds to the next time the clock shows `to`, so setting it never turns time back; 0 when it shows it now. */
export function secondsUntil(now, to) {
  if (now.hour === to.hour && now.minute === to.minute) return 0;
  const passed = now.hour * 3600 + now.minute * 60 + Math.floor(now.second ?? 0);
  return (to.hour * 3600 + to.minute * 60 - passed + 86400) % 86400;
}

/** Sunrise or sunset: its icon and time, named on hover. */
const sunTime = (icon, time, name) => `<span class="docker-clock-sun" ${tip(name)}><i class="fa-solid fa-${icon}"></i>${esc(time)}</span>`;

// The day's notes listed in the clock; the rest are in the calendar.
const NOTES_SHOWN = 3;

const percent = (fraction) => `${(fraction * 100).toFixed(1)}%`;

export function clockHtml(view, tr = t) {
  if (!view) return "";
  const time = view.passes && !view.slim
    ? `<button type="button" class="docker-clock-time docker-clock-edit" data-action="setTime" ${tip(tr("Clock.SetHint"))}>${esc(view.time)}</button>`
    : `<b class="docker-clock-time">${esc(view.time)}</b>`;
  const tags = (view.tags ?? []).map(({ kind, icon, text }) => {
    const inner = `<i class="fa-solid ${esc(icon)}"></i>${esc(view.slim && kind === "weather" ? text.split(" ").pop() : text)}`;
    return kind === "weather" && view.setsWeather
      ? `<button type="button" class="docker-clock-tag docker-clock-${kind}" data-action="openWeather" ${tip(tr("Clock.Weather"))}>${inner}</button>`
      : `<span class="docker-clock-tag docker-clock-${kind}">${inner}</span>`;
  }).join("");
  const downtimeTag = `<i class="fa-solid fa-mug-hot"></i>${esc(tr("Clock.Downtime"))}`;
  const downtime = view.setsDowntime
    ? `<button type="button" class="docker-clock-tag docker-clock-downtime${view.downtime ? " docker-on" : ""}" data-action="toggleDowntime" aria-pressed="${Boolean(view.downtime)}" ${tip(tr("Clock.DowntimeHint"))}>${downtimeTag}</button>`
    : view.downtime ? `<span class="docker-clock-tag docker-clock-downtime docker-on">${downtimeTag}</span>` : "";
  const run = view.run ? `<span class="docker-clock-run" ${tip(tr(view.run === "live" ? "Clock.Live" : "Clock.Held"))}>${view.run === "live" ? '<i class="docker-clock-dot"></i>' : '<i class="fa-solid fa-pause"></i>'}</span>` : "";
  const head = `<span class="docker-clock-date">${esc(view.date)}</span>${run ? `<span class="docker-clock-at">${run}${time}</span>` : time}`;
  const state = view.run ? ` docker-clock-${view.run}` : "";
  const open = `data-action="openClock" ${tip(`${view.fullDate}\n${tr(view.opens ?? "Clock.Open")}`)}`;
  const notes = view.notes ?? [];
  const count = notes.length ? `<span class="docker-clock-count" ${tip(notes.map(({ time, name }) => `${time || tr("Clock.AllDay")} ${name}`).join("\n"))}><i class="fa-solid fa-note-sticky"></i>${notes.length}</span>` : "";
  if (view.slim) return `<div class="docker-clock docker-clock-slim${state}" ${open}>${head}${tags}${count}</div>`;
  const shown = notes.slice(0, NOTES_SHOWN).map(({ id, name, time, icon, color }) => `<button type="button" class="docker-clock-note" data-action="openNote" data-note="${esc(id)}"><i class="fa-solid ${esc(icon)}"${color ? ` style="color:${color}"` : ""}></i><b>${esc(time || tr("Clock.AllDay"))}</b><span>${esc(name)}</span></button>`).join("");
  const rest = notes.length > NOTES_SHOWN ? `<button type="button" data-action="openClock" class="docker-clock-more">${esc(tr("Clock.More").replace("{n}", notes.length - NOTES_SHOWN))}</button>` : "";
  const waits = view.waits.map(({ name, time }) => tr("Clock.Treat").replace("{name}", name).replace("{time}", time));
  const more = waits.length > 1 ? ` <b>+${waits.length - 1}</b>` : "";
  return `<div class="docker-clock${state}" ${open}>
    <div class="docker-clock-now">${head}</div>
    ${view.year || view.sunrise ? `<small class="docker-clock-sub">${esc(view.year)}${view.sunrise ? sunTime("sunrise", view.sunrise, tr("Clock.Sunrise")) + sunTime("sunset", view.sunset, tr("Clock.Sunset")) : ""}</small>` : ""}
    <div class="docker-clock-day" style="--dawn:${percent(view.dawn)};--dusk:${percent(view.dusk)}"><i style="left:${percent(view.day)}"></i></div>
    ${tags || downtime ? `<div class="docker-clock-tags">${downtime}${tags}</div>` : ""}
    ${shown ? `<div class="docker-clock-notes">${shown}${rest}</div>` : ""}
    ${waits.length ? `<small class="docker-clock-treat" ${tip(waits.join("\n"))}>${esc(waits[0])}${more}</small>` : ""}
    ${view.passes ? `<div class="docker-clock-pass">${STEPS.map(([seconds, label]) => `<button type="button" data-action="passTime" data-pass="${seconds === "day" ? view.daySeconds ?? 86400 : seconds}" ${tip(tr("Clock.PassHint"))}>${esc(tr(label))}</button>`).join("")}</div>` : ""}
  </div>`;
}

/** Whether the pointer is over the chat log. With the sidebar folded or on another tab there is none. */
function overChat({ clientX, clientY }) {
  const rect = ui.sidebar?.expanded ? ui.chat?.element?.getBoundingClientRect() : null;
  return Boolean(rect && clientX > rect.left && clientX < rect.right && clientY > rect.top && clientY < rect.bottom);
}

/** Whether Calendaria's time runs and stops with the game's pause. */
function calendariaSync() {
  try {
    return Boolean(calendaria() && game.settings.get("calendaria", "syncClockPause"));
  } catch {
    return false;
  }
}

/** Calendaria, while it is on. */
const calendaria = () => (game.modules?.get("calendaria")?.active ? globalThis.CALENDARIA : null);

export class Clock extends Overlay {
  static SHOW = "clockShow";

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-clock`,
    actions: {
      // Calendaria's own calendar when it is on, else the system's world clock.
      openClock: () => (calendaria()?.api?.showBigCal ? calendaria().api.showBigCal() : game.pf2e?.worldClock?.render(true)),
      passTime: (_event, target) => passTime(target, 1),
      openNote: (_event, target) => calendaria()?.api?.openNote?.(target.dataset.note),
      // Calendaria has no public call for its weather window; its big calendar opens it. Without that, the calendar.
      openWeather: () => {
        const apps = calendaria()?.apps;
        if (apps?.BigCal?._onOpenWeatherPicker) void apps.BigCal._onOpenWeatherPicker();
        else calendaria()?.api?.showBigCal?.();
      },
      toggleDowntime: () => game.settings.set(MODULE_ID, "downtime", !setting("downtime")),
      setTime: function (_event, target) {
        this.#editTime(target);
      },
    },
  };

  build() {
    const waits = setting("clockTreat") ? treatWaits([...(game.actors?.party?.members ?? [])]) : [];
    return clockHtml(clockView(game.pf2e?.worldClock, {
      fighting: Boolean(game.combat?.started),
      waits,
      passes: Boolean(game.user?.isGM) && setting("clockPassTime"),
      sun: game.pf2e?.settings?.worldClock,
      cal: readCalendaria(calendaria(), game.pf2e?.worldClock?.timeConvention, { sync: calendariaSync() }),
      setsWeather: Boolean(game.user?.isGM),
      downtime: setting("downtime"),
      setsDowntime: Boolean(game.user?.isGM),
    }));
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.place();
  }

  /** The room it takes in the chat log. */
  chatHeight = 0;
  /** Whether it is being dragged. */
  lifted = false;

  /** Dragged off the chat log it is over the map again; dropped on the log it is pinned to the top of it. */
  onLift() {
    this.lifted = true;
    this.chatHeight = 0;
    if (this.element.parentElement !== document.body) document.body.append(this.element);
    this.element.classList.remove("docker-in-chat");
  }

  onDragOver(event) {
    ui.chat?.element?.classList.toggle("docker-drop", overChat(event));
  }

  onDrop(event) {
    this.lifted = false;
    ui.chat?.element?.classList.toggle("docker-drop", false);
    const pinned = overChat(event);
    void Promise.resolve(game.settings.set(MODULE_ID, "clockPlace", pinned ? "chat" : "corner")).then(() => this.place());
    return pinned;
  }

  /** In the chat log or over the map. A folded sidebar shows no chat log, so then it is over the map. */
  place() {
    if (this.lifted) return;
    const chat = setting("clockPlace") === "chat" && ui.sidebar?.expanded ? ui.chat?.element : null;
    const home = chat ?? document.body;
    if (this.element.parentElement !== home) {
      if (chat) chat.prepend(this.element);
      else home.append(this.element);
    }
    this.element.classList.toggle("docker-in-chat", Boolean(chat));
    const height = chat ? this.element.offsetHeight : 0;
    if (height === this.chatHeight) return;
    this.chatHeight = height;
    // The log got shorter or taller without a scroll: keep its newest message in view.
    if (chat && ui.chat.isAtBottom) void ui.chat.scrollBottom();
  }

  /** A redraw waits until the time being typed is entered or given up. */
  _replaceHTML(result, content, options) {
    if (!content.querySelector(".docker-clock-input")) super._replaceHTML(result, content, options);
  }

  /** The time turns into a field: Enter goes to the next such time, Escape or a click elsewhere gives up. */
  #editTime(button) {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "docker-clock-input";
    input.value = button.textContent;
    input.dataset.tooltip = tipHtml(t("Clock.SetHint"));
    input.setAttribute("aria-label", t("Clock.Set"));
    let closed = false;
    const close = () => {
      // Taking the field out of the page blurs it, which would close it again.
      if (closed) return;
      closed = true;
      input.replaceWith(button);
      this.scheduleRefresh();
    };
    // A click in the field is not one on the clock, which opens the world clock.
    input.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("input", () => input.removeAttribute("aria-invalid"));
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") close();
      if (event.key !== "Enter") return;
      const to = parseTime(input.value);
      const now = game.pf2e?.worldClock?.worldTime;
      if (!to || !now) {
        input.setAttribute("aria-invalid", "true");
        input.select();
        return;
      }
      const seconds = secondsUntil(now, to);
      close();
      if (seconds) void game.time.advance(seconds);
    });
    button.replaceWith(input);
    input.focus();
    input.select();
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.element.addEventListener("contextmenu", (event) => {
      const button = event.target.closest("[data-pass]");
      if (!button) return;
      event.preventDefault();
      void passTime(button, -1);
    });
  }
}

/** Off until the redraw that follows, so a double-click doesn't pass the time twice. */
async function passTime(button, sign) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await game.time.advance(sign * Number(button.dataset.pass));
  } finally {
    button.disabled = false;
  }
}

export function diceHtml({ pool = [], last = null } = {}, tr = t) {
  const dice = ["d4", "d6", "d8", "d10", "d12", "d20", "d100"];
  const formula = poolFormula(pool);
  return `<div class="docker-dice">
    <div class="docker-dice-row">${dice.map((d) => `<button type="button" data-action="die" data-die="${d}" class="${d === "d20" ? "docker-d20" : ""}" ${tip(tr("Dice.Hint"))}>${d === "d100" ? "d%" : d}</button>`).join("")}</div>
    <div class="docker-dice-foot">${formula
      ? `<span class="docker-dice-pool">${esc(formula)}</span><button type="button" data-action="rollPool">${esc(tr("Dice.Roll"))}</button><button type="button" data-action="clearPool" ${tipName(tr("Dice.Clear"))}><i class="fa-solid fa-xmark"></i></button>`
      : `<span class="docker-dice-last">${!last ? esc(tr("Dice.Empty")) : last.total === null ? `${esc(last.formula)}: ${esc(tr("Dice.Blind"))}` : `${esc(last.formula)} = <b>${last.total}</b>`}</span>`}</div>
  </div>`;
}

/** ["d6","d6","d8"] → "2d6 + 1d8" */
export function poolFormula(pool) {
  const counts = new Map();
  for (const die of pool) counts.set(die, (counts.get(die) ?? 0) + 1);
  return [...counts].map(([die, n]) => `${n}${die}`).join(" + ");
}

export class DiceTray extends Overlay {
  static SHOW = "diceShow";

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-dice`,
    actions: {
      die: DiceTray.#die,
      rollPool: DiceTray.#rollPool,
      clearPool: DiceTray.#clearPool,
    },
  };

  pool = [];
  last = null;

  build() {
    return diceHtml({ pool: this.pool, last: this.last });
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.place();
  }

  /** Above the dock while the dock is in its corner. A tray you moved stays where you put it. */
  place() {
    const dock = document.getElementById(`${MODULE_ID}-dock`);
    const right = parseFloat(document.body.style.getPropertyValue("--docker-right")) || 320;
    const lift = trayLift(dock && dockArea(dock), { right, width: this.element.offsetWidth, height: this.element.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
    document.body.style.setProperty("--docker-dice-lift", `${lift}px`);
  }

  async roll(formula) {
    const roll = await new Roll(formula).evaluate();
    // Sent the way the chat box is set; a blind roll is the GM's to read.
    const message = await roll.toMessage({ speaker: ChatMessage.getSpeaker(), flavor: t("Dice.Flavor") });
    this.last = { formula, total: message?.blind && !game.user.isGM ? null : roll.total };
    this.scheduleRefresh();
  }

  static async #die(event, target) {
    const die = target.dataset.die;
    if (event.shiftKey || this.pool.length) {
      this.pool.push(die);
      this.scheduleRefresh();
      return;
    }
    await this.roll(`1${die}`);
  }

  static async #rollPool() {
    const formula = poolFormula(this.pool);
    this.pool = [];
    if (formula) await this.roll(formula);
  }

  static #clearPool() {
    this.pool = [];
    this.scheduleRefresh();
  }
}

export function registerClock() {
  const clock = new Clock();
  // Time, a fight starting or ending, and the party's health and effects.
  for (const hook of ["updateWorldTime", "updateCombat", "deleteCombat", "combatStart", "canvasReady", "updateActor", "createItem", "updateItem", "deleteItem"]) Hooks.on(hook, () => clock.scheduleRefresh());
  Hooks.on("collapseSidebar", () => clock.scheduleRefresh());
  // Calendaria's weather, calendar and day.
  for (const hook of ["ready", "calendarSwitched", "calendarUpdated", "weatherChange", "dayChange", "seasonChange", "moonPhaseChange", "noteCreated", "noteUpdated", "noteDeleted", "clockStartStop"]) Hooks.on(`calendaria.${hook}`, () => clock.scheduleRefresh());
  Hooks.on("pauseGame", () => clock.scheduleRefresh());
  void clock.render({ force: true });
  return clock;
}

export function registerDiceTray() {
  const tray = new DiceTray();
  let frame = null;
  Hooks.on(`${MODULE_ID}.layout`, () => {
    // Once the page has settled: a closing dock is still there when it says so.
    frame ??= requestAnimationFrame(() => {
      frame = null;
      if (tray.rendered) tray.place();
    });
  });
  void tray.render({ force: true });
  return tray;
}
