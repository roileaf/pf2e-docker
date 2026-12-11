// The condition picker's content: every condition by name, with what the creature has now and buttons to change it.
import { VALUED_CONDITIONS } from "../constants.js";
import { esc } from "./dock-view.js";

/** `types`: slug → name; `current`: the creature's conditions. By name, so nothing moves while you click. */
export function conditionRows(types, current) {
  const now = new Map(current.map((c) => [c.slug, c]));
  return Object.entries(types)
    .map(([slug, label]) => ({ slug, label, on: now.has(slug), value: now.get(slug)?.value || null, valued: VALUED_CONDITIONS.includes(slug) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function conditionMenuHtml(rows, t) {
  const step = (c, way, sign) => `<button type="button" class="docker-cond-step" data-value="${way}:${esc(c.slug)}" title="${esc(`${t(way === "raise" ? "ConditionRaise" : "ConditionLower")}: ${c.label}`)}" aria-label="${esc(`${t(way === "raise" ? "ConditionRaise" : "ConditionLower")}: ${c.label}`)}">${sign}</button>`;
  return rows.map((c) => {
    // Persistent damage can be there several times, one for each kind.
    const several = c.slug === "persistent-damage";
    const toggles = !c.valued && !several;
    const steps = !c.on || toggles ? "" : `${step(c, "lower", "−")}${c.value ? `<b class="docker-cond-now">${c.value}</b>` : ""}${c.valued ? step(c, "raise", "+") : ""}`;
    return `<div class="docker-cond-row ${c.on ? "docker-on" : ""}"><button type="button" class="docker-cond-name" data-value="${c.on && toggles ? "lower" : "raise"}:${esc(c.slug)}" aria-pressed="${c.on}"><img src="systems/pf2e/icons/conditions/${esc(c.slug)}.webp" alt=""><span>${esc(c.label)}</span></button>${steps}</div>`;
  }).join("");
}
