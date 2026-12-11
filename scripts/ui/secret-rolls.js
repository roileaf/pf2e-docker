// The GM's window for the rolls that are always secret.
import { I18N, MODULE_ID } from "../constants.js";
import { pickedRolls } from "../domain/secret-rolls.js";
import { skillActionMap } from "../foundry/actor-data.js";
import { showsSecretChecks } from "../foundry/secret-rolls.js";
import { setting } from "../settings.js";
import { esc, tip } from "./dock-view.js";

const t = (key) => game.i18n.localize(`${I18N}.SecretRolls.${key}`);

/**
 * Groups of rolls to tick: { title, rows: [{ value, label, on, rule, actions }] }. `rule` is a check PF2e already
 * rolls in secret, so there is nothing to tick.
 */
export function secretGroups({ names, actions, picked, showSecret }, tr = t) {
  const keys = pickedRolls(picked);
  const box = (value, label, secret = false) => ({ value, label, on: keys.includes(value), rule: secret && !showSecret });
  const row = (slug, label) => ({ ...box(slug, label), actions: (actions[slug] ?? []).map((a) => box(`action:${a.slug}`, a.name, a.secret)) });
  const sorted = (entries) => entries.map(([slug, label]) => row(slug, label)).sort((a, b) => a.label.localeCompare(b.label));
  return [
    { title: tr("General"), rows: [{ ...box("action:recall-knowledge", names.recall, true), actions: [] }, row("perception", names.perception), ...Object.entries(names.saves).map(([slug, label]) => row(slug, label))] },
    { title: tr("Skills"), rows: [...sorted(Object.entries(names.skills)), row("lore", tr("Lore"))] },
  ];
}

export function secretRollsHtml(groups, tr = t) {
  const box = ({ value, label, on, rule }) => `<label class="docker-secret"${rule ? tip(tr("ByRule")) : ""}><input type="checkbox" value="${esc(value)}"${on || rule ? " checked" : ""}${rule ? " disabled data-rule" : ""}> ${esc(label)}</label>`;
  const row = (r) => `<li data-secret-row>${box(r)}${r.actions.length ? `<div class="docker-secret-actions">${r.actions.map(box).join("")}</div>` : ""}</li>`;
  return `<p class="hint">${esc(tr("Note"))}</p>
    <div class="docker-secret-groups">${groups.map((g) => `<section><h3>${esc(g.title)}</h3><ul>${g.rows.map(row).join("")}</ul></section>`).join("")}</div>
    <footer class="form-footer"><button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${esc(tr("Save"))}</button></footer>`;
}

function worldNames() {
  const loc = (key) => game.i18n.localize(key);
  const labels = (map) => Object.fromEntries(Object.entries(map ?? {}).map(([slug, v]) => [slug, loc(v?.label ?? v)]));
  return {
    saves: labels(CONFIG.PF2E.saves),
    perception: loc("PF2E.PerceptionLabel"),
    recall: loc(game.pf2e.actions.get("recall-knowledge")?.name ?? "PF2E.Actions.RecallKnowledge.Title"),
    skills: labels(CONFIG.PF2E.skills),
  };
}

export class SecretRolls extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-secret-rolls`,
    classes: ["docker-secrets", "standard-form"],
    tag: "form",
    window: { title: `${I18N}.SecretRolls.Title`, icon: "fa-solid fa-eye-slash", contentClasses: ["standard-form"], resizable: true },
    position: { width: 620, height: 680 },
    form: { closeOnSubmit: true, handler: SecretRolls.#save },
  };

  async _renderHTML() {
    return secretRollsHtml(secretGroups({ names: worldNames(), actions: skillActionMap(), picked: setting("secretRolls"), showSecret: showsSecretChecks() }));
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
    this.cover();
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("change", ({ target }) => {
      // An action several skills can roll is listed under each of them.
      for (const twin of this.boxes) if (twin.value === target.value) twin.checked = target.checked;
      this.cover();
    });
  }

  get boxes() {
    return [...this.element.querySelectorAll("input[type=checkbox]:not([data-rule])")];
  }

  /** A ticked skill covers its actions: theirs are out of reach, as they make no difference. */
  cover() {
    for (const row of this.element.querySelectorAll("[data-secret-row]")) {
      const [own, ...actions] = row.querySelectorAll("input[type=checkbox]");
      for (const action of actions) {
        if (action.dataset.rule !== undefined) continue;
        action.disabled = own.checked;
        action.parentElement.classList.toggle("docker-covered", own.checked);
        if (own.checked) action.parentElement.dataset.tooltip = t("BySkill");
        else delete action.parentElement.dataset.tooltip;
      }
    }
  }

  static async #save() {
    const picked = new Set(this.boxes.filter((box) => box.checked).map((box) => box.value));
    await game.settings.set(MODULE_ID, "secretRolls", [...picked]);
  }
}

export function registerSecretRolls() {
  game.settings.registerMenu(MODULE_ID, "secretRollsMenu", {
    name: `${I18N}.SecretRolls.Name`,
    hint: `${I18N}.SecretRolls.Hint`,
    label: `${I18N}.SecretRolls.Edit`,
    icon: "fa-solid fa-eye-slash",
    type: SecretRolls,
    restricted: true,
  });
}
