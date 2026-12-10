// Clock (top right): the date and time from the system's world clock. In a fight it is one line; outside one it
// also shows the daylight, when someone hurt can have their wounds treated again, and the GM's time buttons.
// Dice tray (bottom right): click a die to roll it, shift-click to build a pool and click Roll.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";
import { Overlay } from "./overlay.js";

const t = (key) => game.i18n.localize(`${I18N}.${key}`);

// Seconds the GM's buttons pass.
const STEPS = [[600, "Clock.TenMinutes"], [3600, "Clock.Hour"], [28800, "Clock.EightHours"]];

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

/**
 * What the clock shows, from the system's world clock; null without one. `waits`: from treatWaits; `sun`: the
 * system's { dawnTime, duskTime }; `passes`: whether this user passes time.
 */
export function clockView(worldClock, { fighting = false, waits = [], passes = false, sun = null } = {}) {
  const now = worldClock?.worldTime;
  if (!now) return null;
  const format = (at) => at.toFormat(worldClock.timeConvention === 12 ? "h:mm a" : "HH:mm");
  const ofDay = ({ hour, minute }) => (hour * 60 + minute) / 1440;
  return {
    slim: fighting,
    date: fighting ? worldClock.weekday : `${worldClock.weekday}, ${now.day} ${worldClock.month}`,
    fullDate: worldClock.dateAsString,
    time: format(now),
    day: ofDay(now),
    dawn: ofDay(sun?.dawnTime ?? { hour: 5, minute: 0 }),
    dusk: ofDay(sun?.duskTime ?? { hour: 19, minute: 0 }),
    waits: waits.map(({ name, seconds }) => ({ name, time: format(now.plus({ seconds })) })),
    passes,
  };
}

const percent = (fraction) => `${(fraction * 100).toFixed(1)}%`;

export function clockHtml(view, tr = t) {
  if (!view) return "";
  const head = `<span class="docker-clock-date">${esc(view.date)}</span><b class="docker-clock-time">${esc(view.time)}</b>`;
  const open = `data-action="openClock" title="${esc(`${view.fullDate}\n${tr("Clock.Open")}`)}"`;
  if (view.slim) return `<div class="docker-clock docker-clock-slim" ${open}>${head}</div>`;
  const waits = view.waits.map(({ name, time }) => tr("Clock.Treat").replace("{name}", name).replace("{time}", time));
  const more = waits.length > 1 ? ` <b>+${waits.length - 1}</b>` : "";
  return `<div class="docker-clock" ${open}>
    <div class="docker-clock-now">${head}</div>
    <div class="docker-clock-day" style="--dawn:${percent(view.dawn)};--dusk:${percent(view.dusk)}"><i style="left:${percent(view.day)}"></i></div>
    ${waits.length ? `<small class="docker-clock-treat" title="${esc(waits.join("\n"))}">${esc(waits[0])}${more}</small>` : ""}
    ${view.passes ? `<div class="docker-clock-pass">${STEPS.map(([seconds, label]) => `<button type="button" data-action="passTime" data-pass="${seconds}" title="${esc(tr("Clock.PassHint"))}">${esc(tr(label))}</button>`).join("")}</div>` : ""}
  </div>`;
}

export class Clock extends Overlay {
  static SHOW = "clockShow";

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-clock`,
    actions: {
      openClock: () => game.pf2e?.worldClock?.render(true),
      passTime: (_event, target) => passTime(target, 1),
    },
  };

  build() {
    const waits = setting("clockTreat") ? treatWaits([...(game.actors?.party?.members ?? [])]) : [];
    return clockHtml(clockView(game.pf2e?.worldClock, {
      fighting: Boolean(game.combat?.started),
      waits,
      passes: Boolean(game.user?.isGM) && setting("clockPassTime"),
      sun: game.pf2e?.settings?.worldClock,
    }));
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
    <div class="docker-dice-row">${dice.map((d) => `<button type="button" data-action="die" data-die="${d}" class="${d === "d20" ? "docker-d20" : ""}" title="${esc(tr("Dice.Hint"))}">${d === "d100" ? "d%" : d}</button>`).join("")}</div>
    <div class="docker-dice-foot">${formula
      ? `<span class="docker-dice-pool">${esc(formula)}</span><button type="button" data-action="rollPool">${esc(tr("Dice.Roll"))}</button><button type="button" data-action="clearPool" title="${esc(tr("Dice.Clear"))}"><i class="fa-solid fa-xmark"></i></button>`
      : `<span class="docker-dice-last">${last ? `${esc(last.formula)} = <b>${last.total}</b>` : esc(tr("Dice.Empty"))}</span>`}</div>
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

  async roll(formula) {
    const roll = await new Roll(formula).evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker(), flavor: t("Dice.Flavor") }, { rollMode: game.settings.get("core", "rollMode") });
    this.last = { formula, total: roll.total };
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
  void clock.render({ force: true });
  return clock;
}

export function registerDiceTray() {
  const tray = new DiceTray();
  void tray.render({ force: true });
  return tray;
}
