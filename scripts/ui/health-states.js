// The GM's window for the words players read instead of hit points, and from what percentage each one counts.
import { I18N, MODULE_ID } from "../constants.js";
import { DEFAULT_COLOURS, healthStates, hexColour, MAX_LABEL, newFrom, ringFor, stateLabel, statesToSave, toneOf } from "../domain/health.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";

// The usual words are the ones the party frames have.
const t = (key) => game.i18n.localize(`${I18N}.${key.startsWith("Band.") ? "Party" : "HealthStates"}.${key}`);

const toneAt = (from, all) => toneOf(ringFor(from, all));

// The picker's choices: the usual three, and the ring's own green, amber and red.
const PRESETS = ["#1f7a3a", "#5fcf98", "#f0b34e", "#e5664f", "#8f1d1d", "#141414"];

/** The swatch: the state's colour, or the ring's when it has none. */
const swatchHtml = (color, tone, tr) => `<button type="button" class="docker-state-swatch${color ? "" : ` docker-tone-${tone}`}" data-action="pickColour"${color ? ` style="background: ${esc(color)}"` : ""} aria-label="${esc(tr("Colour"))}"></button>`;

/** Under a row: the presets, a box for any "#rrggbb", and back to the usual colour. */
export function colourPickerHtml(color, tr = t) {
  const presets = PRESETS.map((hex) => `<button type="button" class="${hex === color ? "docker-on" : ""}" data-action="setColour" data-colour-pick="${hex}" style="background: ${hex}" aria-label="${hex}"></button>`).join("");
  return `<div class="docker-state-colours"><div class="docker-state-presets">${presets}</div><input type="color" data-colour-wheel value="${esc(color ?? "#000000")}" aria-label="${esc(tr("Colour"))}"><input type="text" data-colour-hex value="${esc(color ?? "")}" maxlength="7" pattern="#[0-9a-fA-F]{6}" placeholder="#rrggbb" aria-label="${esc(tr("Colour"))}"><button type="button" data-action="usualColour">${esc(tr("UsualColour"))}</button></div>`;
}

/** `states`: { from, label, color }, the one for 0 hit points among them. */
export function statesHtml(states, tr = t) {
  const all = states.map((s) => s.from);
  const living = all.filter((from) => from > 0).length;
  const row = ({ from, label, color }) => `<li class="docker-state" data-state-row>
    ${swatchHtml(hexColour(color), toneAt(from, all), tr)}<input type="hidden" data-colour value="${esc(hexColour(color) ?? "")}">
    ${from > 0 ? `<input type="number" min="1" max="100" step="1" value="${esc(from)}" required aria-label="${esc(tr("From"))}"><span>${esc(tr("From"))}</span>` : `<span class="docker-state-zero">${esc(tr("Zero"))}</span>`}
    <input type="text" maxlength="${MAX_LABEL}" value="${esc(label)}" required aria-label="${esc(tr("Label"))}">
    ${from > 0 && living > 1 ? `<button type="button" class="icon fa-solid fa-trash" data-action="removeState" aria-label="${esc(tr("Remove"))}"></button>` : "<span></span>"}</li>`;
  return `<p class="hint">${esc(tr("Note"))}</p>
    <ol class="docker-state-list">${states.map(row).join("")}</ol>
    <button type="button" data-action="addState"${newFrom(all) === null ? " disabled" : ""}><i class="fa-solid fa-plus"></i> ${esc(tr("Add"))}</button>
    <footer class="form-footer"><button type="button" data-action="resetStates"><i class="fa-solid fa-arrow-rotate-left"></i> ${esc(tr("Reset"))}</button><button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${esc(tr("Save"))}</button></footer>`;
}

/** States with their words written out, as the window's fields have them. */
const written = (saved) => healthStates(saved).map((state) => ({ from: state.from, label: stateLabel(state, t), color: state.color ?? null }));

export class HealthStates extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-health-states`,
    classes: ["docker-states", "standard-form"],
    tag: "form",
    window: { title: `${I18N}.HealthStates.Title`, icon: "fa-solid fa-heart-pulse", contentClasses: ["standard-form"] },
    position: { width: 460, height: "auto" },
    form: { closeOnSubmit: true, handler: HealthStates.#save },
    actions: {
      addState: HealthStates.#add,
      removeState: HealthStates.#remove,
      resetStates: HealthStates.#reset,
      pickColour: HealthStates.#pick,
      setColour: HealthStates.#setColour,
      usualColour: HealthStates.#usualColour,
    },
  };

  /** What is in the window, not saved yet. */
  states = null;

  async _renderHTML() {
    this.states ??= written(setting("healthStates"));
    return statesHtml(this.states);
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("input", (event) => {
      // A full "#rrggbb" typed in the picker's box is taken at once.
      if (event.target.matches?.("[data-colour-hex], [data-colour-wheel]")) {
        const hex = hexColour(event.target.value);
        if (hex) this.colour(event.target.closest("[data-state-row]"), hex);
      }
      this.check();
    });
  }

  get rows() {
    return [...this.element.querySelectorAll("[data-state-row]")];
  }

  read() {
    return this.rows.map((row) => ({ from: Number(row.querySelector("[type=number]")?.value ?? 0), label: row.querySelector("[type=text]:not([data-colour-hex])").value, color: hexColour(row.querySelector("[data-colour]").value) }));
  }

  /** While typing: each row's colour, and a word on two states with the same percentage. */
  check() {
    const states = this.read();
    const all = states.map((s) => s.from);
    this.rows.forEach((row, i) => {
      const swatch = row.querySelector(".docker-state-swatch");
      swatch.className = `docker-state-swatch${states[i].color ? "" : ` docker-tone-${toneAt(all[i], all)}`}`;
      swatch.style.background = states[i].color ?? "";
      row.querySelector("[type=number]")?.setCustomValidity(all.indexOf(all[i]) < i ? t("Twice") : "");
    });
  }

  async show(states, focus = null) {
    this.states = states.sort((a, b) => b.from - a.from);
    await this.render();
    this.check();
    if (focus !== null) this.rows[this.states.findIndex((s) => s.from === focus)]?.querySelector("[type=text]").focus();
  }

  /** Set a row's colour (null: none, the ring's), and light its preset. */
  colour(row, color) {
    row.querySelector("[data-colour]").value = color ?? "";
    // The picker's box and wheel show it too, unless it came from them.
    const hexBox = row.querySelector("[data-colour-hex]");
    const wheel = row.querySelector("[data-colour-wheel]");
    if (hexBox && hexColour(hexBox.value) !== color) hexBox.value = color ?? "";
    if (wheel && color && wheel.value !== color) wheel.value = color;
    for (const preset of row.querySelectorAll("[data-colour-pick]")) preset.classList.toggle("docker-on", preset.dataset.colourPick === color);
    this.check();
  }

  /** The swatch opens its row's picker, and closes any other. */
  static #pick(_event, target) {
    const row = target.closest("[data-state-row]");
    const open = row.querySelector(".docker-state-colours");
    for (const other of this.element.querySelectorAll(".docker-state-colours")) other.remove();
    if (!open) row.insertAdjacentHTML("beforeend", colourPickerHtml(hexColour(row.querySelector("[data-colour]").value), t));
  }

  static #setColour(_event, target) {
    const row = target.closest("[data-state-row]");
    this.colour(row, target.dataset.colourPick);
  }

  /** Back to the usual: the deep colours for full, nearly dead and down, the ring's for the rest. */
  static #usualColour(_event, target) {
    const row = target.closest("[data-state-row]");
    const from = Number(row.querySelector("[type=number]")?.value ?? 0);
    const usual = DEFAULT_COLOURS[from] ?? null;
    this.colour(row, usual);
  }

  static async #add() {
    const states = this.read();
    const from = newFrom(states.map((s) => s.from));
    if (from !== null) await this.show([...states, { from, label: "" }], from);
  }

  static async #remove(_event, target) {
    const gone = this.rows.indexOf(target.closest("[data-state-row]"));
    await this.show(this.read().filter((_state, i) => i !== gone));
  }

  static async #reset() {
    await this.show(written([]));
  }

  static async #save() {
    await game.settings.set(MODULE_ID, "healthStates", statesToSave(this.read(), t));
  }
}

export function registerHealthStates() {
  game.settings.registerMenu(MODULE_ID, "healthStatesMenu", {
    name: `${I18N}.HealthStates.Name`,
    hint: `${I18N}.HealthStates.Hint`,
    label: `${I18N}.HealthStates.Edit`,
    icon: "fa-solid fa-heart-pulse",
    type: HealthStates,
    restricted: true,
  });
}
