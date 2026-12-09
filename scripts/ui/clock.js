// Clock (top right): the Golarion date and time from the system's world clock, with a day bar.
// Dice tray (bottom right): click a die to roll it, shift-click to build a pool and click Roll.
import { I18N, MODULE_ID } from "../constants.js";
import { esc } from "./dock-view.js";
import { Overlay } from "./overlay.js";

const t = (key) => game.i18n.localize(`${I18N}.${key}`);

export function clockHtml({ date, time, dayFraction }) {
  if (!date) return "";
  return `<div class="docker-clock" data-action="openClock">
    <div class="docker-clock-date">${esc(date)}</div>
    <div class="docker-clock-time">${esc(time)}</div>
    <div class="docker-clock-day"><i style="left:${(dayFraction * 100).toFixed(1)}%"></i></div>
  </div>`;
}

export class Clock extends Overlay {
  static SHOW = "clockShow";

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-clock`,
    actions: { openClock: () => game.pf2e?.worldClock?.render(true) },
  };

  build() {
    const wc = game.pf2e?.worldClock;
    const now = wc?.worldTime;
    if (!now) return "";
    const time = wc.timeConvention === 12 ? now.toFormat("h:mm a") : now.toFormat("HH:mm");
    return clockHtml({ date: wc.dateAsString, time, dayFraction: (now.hour * 60 + now.minute) / 1440 });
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
  Hooks.on("updateWorldTime", () => clock.scheduleRefresh());
  void clock.render({ force: true });
  return clock;
}

export function registerDiceTray() {
  const tray = new DiceTray();
  void tray.render({ force: true });
  return tray;
}
