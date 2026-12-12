// The condition picker's content: every condition by name, with what the creature has now and buttons to change it.
import { VALUED_CONDITIONS } from "../constants.js";
import { esc, tip } from "./dock-view.js";

// PF2e lists Starfinder's own conditions too; a Pathfinder table has no use for them.
const STARFINDER_ONLY = new Set(["glitching", "suppressed", "untethered"]);

/**
 * `types`: slug → name; `current`: the creature's conditions. By name, so nothing moves while you click.
 * `starfinder`: Starfinder is played here, so its conditions are offered too. One the creature has always shows.
 */
export function conditionRows(types, current, { starfinder = false } = {}) {
  const now = new Map(current.map((c) => [c.slug, c]));
  return Object.entries(types)
    .filter(([slug]) => starfinder || !STARFINDER_ONLY.has(slug) || now.has(slug))
    .map(([slug, label]) => ({ slug, label, on: now.has(slug), value: now.get(slug)?.value || null, valued: VALUED_CONDITIONS.includes(slug) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** `system`: whose icons to show, "pf2e" or "sf2e". */
export function conditionMenuHtml(rows, t, system = "pf2e") {
  const step = (c, way, sign) => `<button type="button" class="docker-cond-step" data-value="${way}:${esc(c.slug)}" ${tip(`${t(way === "raise" ? "ConditionRaise" : "ConditionLower")}: ${c.label}`)} aria-label="${esc(`${t(way === "raise" ? "ConditionRaise" : "ConditionLower")}: ${c.label}`)}">${sign}</button>`;
  return rows.map((c) => {
    // Persistent damage can be there several times, one for each kind.
    const several = c.slug === "persistent-damage";
    const toggles = !c.valued && !several;
    const steps = !c.on || toggles ? "" : `${step(c, "lower", "−")}${c.value ? `<b class="docker-cond-now">${c.value}</b>` : ""}${c.valued ? step(c, "raise", "+") : ""}`;
    return `<div class="docker-cond-row ${c.on ? "docker-on" : ""}"><button type="button" class="docker-cond-name" data-value="${c.on && toggles ? "lower" : "raise"}:${esc(c.slug)}" aria-pressed="${c.on}"><img src="systems/${esc(system)}/icons/conditions/${esc(c.slug)}.webp" alt=""><span>${esc(c.label)}</span></button>${steps}</div>`;
  }).join("");
}
