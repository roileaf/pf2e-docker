// The Inventory tab's filter: a name to look for and a button per kind, beside the coins. It only hides what doesn't
// match, so the dock can be drawn again meanwhile and the filter stays.
import { GEAR_FILTER_FROM, gearKinds, matchesGear } from "../domain/gear-filter.js";
import { esc, tipName } from "./dock-view.js";

const ICONS = { weapons: "sword", armor: "shield-halved", consumables: "flask", magic: "scroll", unknown: "question" };

/** The filter's HTML, or "" with too few things to need one. */
export function gearFilterHtml(groups, t) {
  const items = groups.flatMap((group) => group.items);
  if (items.length < GEAR_FILTER_FROM) return "";
  const buttons = gearKinds(items).map((kind) => `<button type="button" data-action="gearPick" data-kind="${kind}" aria-pressed="false" ${tipName(t(`Gear.Filter.${kind}`))}><i class="fa-solid fa-${ICONS[kind]}" inert></i></button>`).join("");
  return `<span class="docker-gear-filter"><input type="search" class="docker-gear-find" placeholder="${esc(t("Gear.Filter.Find"))}" aria-label="${esc(t("Gear.Filter.Find"))}">${buttons}</span>`;
}

/** Shows what matches `state` ({ find, pick }) and hides the rest. */
export function applyGearFilter(root, state) {
  const field = root.querySelector(".docker-gear-find");
  if (!field) return;
  if (field.value !== state.find) field.value = state.find;
  // What is typed here is never waiting to be entered.
  field.defaultValue = state.find;
  const buttons = [...root.querySelectorAll('[data-action="gearPick"]')];
  // The last thing of a kind is gone, and its button with it.
  if (!buttons.some((button) => button.dataset.kind === state.pick)) state.pick = null;
  for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.kind === state.pick));
  let any = false;
  for (const group of root.querySelectorAll(".docker-gear-group")) {
    let shown = 0;
    for (const item of group.querySelectorAll(".docker-item")) {
      const { name, kind, unknown } = item.dataset;
      item.hidden = !matchesGear({ name, kind, unknown: unknown !== undefined }, state);
      if (!item.hidden) shown++;
    }
    const filtering = Boolean(state.find || state.pick);
    group.hidden = filtering && !shown;
    group.style.setProperty("--n", Math.max(1, shown));
    any ||= !group.hidden;
  }
  const none = root.querySelector(".docker-gear-none");
  if (none) none.hidden = any;
}

/** Typing in the field; Escape clears it. `state()`: the dock's { find, pick }. */
export function attachGearFilter(element, state, signal) {
  const isField = (event) => event.target.matches?.(".docker-gear-find");
  element.addEventListener("input", (event) => {
    if (!isField(event)) return;
    state().find = event.target.value;
    applyGearFilter(element, state());
  }, { signal });
  element.addEventListener("keydown", (event) => {
    if (!isField(event)) return;
    // Foundry's keys, and the dock's, aren't for what is typed here.
    if (event.key !== "Tab") event.stopPropagation();
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (state().find) {
      state().find = "";
      applyGearFilter(element, state());
    } else event.target.blur();
  }, { signal, capture: true });
}

export const gearNone = (t) => `<p class="docker-empty-note docker-gear-none" hidden>${esc(t("Gear.Filter.None"))}</p>`;
