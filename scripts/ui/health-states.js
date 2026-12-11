// The GM's window for the words players read instead of hit points, and from what percentage each one counts.
import { I18N, MODULE_ID } from "../constants.js";
import { healthStates, MAX_LABEL, newFrom, ringFor, stateLabel, statesToSave, toneOf } from "../domain/health.js";
import { setting } from "../settings.js";
import { esc, tip } from "./dock-view.js";

// The usual words are the ones the party frames have.
const t = (key) => game.i18n.localize(`${I18N}.${key.startsWith("Band.") ? "Party" : "HealthStates"}.${key}`);

const toneAt = (from, all) => toneOf(ringFor(from, all));

/** `states`: { from, label }, the one for 0 hit points among them. */
export function statesHtml(states, tr = t) {
  const all = states.map((s) => s.from);
  const living = all.filter((from) => from > 0).length;
  const row = ({ from, label }) => `<li class="docker-state" data-state-row>
    <i class="docker-state-dot docker-tone-${toneAt(from, all)}"></i>
    ${from > 0 ? `<input type="number" min="1" max="100" step="1" value="${esc(from)}" required aria-label="${esc(tr("From"))}"><span>${esc(tr("From"))}</span>` : `<span class="docker-state-zero">${esc(tr("Zero"))}</span>`}
    <input type="text" maxlength="${MAX_LABEL}" value="${esc(label)}" required aria-label="${esc(tr("Label"))}">
    ${from > 0 && living > 1 ? `<button type="button" class="icon fa-solid fa-trash" data-action="removeState" ${tip(tr("Remove"))} aria-label="${esc(tr("Remove"))}"></button>` : "<span></span>"}</li>`;
  return `<p class="hint">${esc(tr("Note"))}</p>
    <ol class="docker-state-list">${states.map(row).join("")}</ol>
    <button type="button" data-action="addState"${newFrom(all) === null ? " disabled" : ""}><i class="fa-solid fa-plus"></i> ${esc(tr("Add"))}</button>
    <footer class="form-footer"><button type="button" data-action="resetStates"><i class="fa-solid fa-arrow-rotate-left"></i> ${esc(tr("Reset"))}</button><button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${esc(tr("Save"))}</button></footer>`;
}

/** States with their words written out, as the window's fields have them. */
const written = (saved) => healthStates(saved).map((state) => ({ from: state.from, label: stateLabel(state, t) }));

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
    this.element.addEventListener("input", () => this.check());
  }

  get rows() {
    return [...this.element.querySelectorAll("[data-state-row]")];
  }

  read() {
    return this.rows.map((row) => ({ from: Number(row.querySelector("[type=number]")?.value ?? 0), label: row.querySelector("[type=text]").value }));
  }

  /** While typing: each row's colour, and a word on two states with the same percentage. */
  check() {
    const all = this.read().map((s) => s.from);
    this.rows.forEach((row, i) => {
      row.querySelector(".docker-state-dot").className = `docker-state-dot docker-tone-${toneAt(all[i], all)}`;
      row.querySelector("[type=number]")?.setCustomValidity(all.indexOf(all[i]) < i ? t("Twice") : "");
    });
  }

  async show(states, focus = null) {
    this.states = states.sort((a, b) => b.from - a.from);
    await this.render();
    this.check();
    if (focus !== null) this.rows[this.states.findIndex((s) => s.from === focus)]?.querySelector("[type=text]").focus();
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
