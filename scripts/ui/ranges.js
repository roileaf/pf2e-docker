// Ranges on the dock: how far each strike and spell reaches, what is out of range of your targets, and the
// range on the map while the pointer rests on a button. Added to the finished HTML, like Combater's marks.
// Where Combater has an opinion on a button, its mark and reason are the ones shown.
import { I18N } from "../constants.js";
import { oddsOf } from "../domain/bar.js";
import { endRangePreview, previewRange, rangeCheck, rangeOf } from "../foundry/range-finder.js";
import { setting } from "../settings.js";
import { readSlots, resolveSlot } from "./hotbar.js";
import { seenTargets, tokenFor } from "./overlay.js";
import { tipHtml } from "./dock-view.js";

const PREVIEW_DELAY = 250;
// Lets a target change or the end of a move settle first.
const REFRESH_DELAY = 100;
const RANGED = '[data-action="spell"], [data-action="itemAction"], [data-action="basicAction"], [data-action="consumable"]';

/** What a dock control (its action and dataset) can have a range for, or null. `key` tells two sources apart. */
export function rangeSource(actor, action, dataset = {}) {
  if (action === "basicAction") return dataset.slug ? { key: `action:${dataset.slug}`, slug: dataset.slug } : null;
  if (action === "strike" || action === "strikeAny") {
    const actionIndex = Number(dataset.index);
    const item = actor?.system?.actions?.[actionIndex]?.item;
    return item ? { key: `strike:${actionIndex}`, item, actionIndex } : null;
  }
  if (action === "consumable") {
    // What is in one nobody identified stays unsaid.
    const item = actor?.items?.get(dataset.id);
    const spell = item && item.isIdentified !== false ? item.embeddedSpell : null;
    return spell ? { key: `item:${dataset.id}`, item: spell } : null;
  }
  if (action !== "spell" && action !== "itemAction") return null;
  const item = (action === "spell" ? actor?.spellcasting?.collections?.get(dataset.entry)?.get(dataset.id) : null) ?? actor?.items?.get(dataset.id);
  if (!item) return null;
  const source = { key: action === "spell" ? `spell:${dataset.entry}:${dataset.id}` : `item:${dataset.id}`, item };
  // An aura stands around its user: nobody has to be in it when it goes up.
  return item.system?.traits?.value?.includes?.("aura") ? { ...source, around: true } : source;
}

/** Label, penalty and one line of explanation, from the range and a check per target. */
export function rangeStatus(range, checks, t) {
  if (!range?.label) return null;
  const fill = (key, data) => Object.entries(data).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));
  const nearest = [...checks].sort((a, b) => a.distance - b.distance);
  // One target that works is enough; otherwise the nearest one says why not.
  const best = nearest.find((c) => c.inRange) ?? nearest.find((c) => c.needs) ?? nearest[0] ?? null;
  const penalty = best?.inRange && best.penalty ? `−${Math.abs(best.penalty)}` : "";
  const out = Boolean(best) && !best.inRange && !best.needs;
  const why = !best ? ""
    : best.inRange ? (best.inReach === false ? t("ThrowOnly") : "")
      : best.needs ? fill("Needs", { name: best.needs })
        : fill("Out", { distance: Math.round(best.distance), units: best.units });
  // Range Finder names a reach; a bare distance gets the word too, so the line reads on its own.
  const named = /^\d/.test(range.label) && t("Range") ? `${t("Range")} ${range.label}` : range.label;
  return { label: range.label, out, penalty, note: [named, penalty, why].filter(Boolean).join(" · ") };
}

/** The source under an element of the dock: a button, a strike row or a filled slot. */
function sourceAt(actor, element) {
  const slotElement = element.closest?.("[data-hotbar]");
  if (slotElement) {
    const slot = readSlots(actor)[Number(slotElement.dataset.hotbar)];
    const dataset = slot && !slot.macro ? resolveSlot(actor, slot) : null;
    return dataset ? rangeSource(actor, slot.action, dataset) : null;
  }
  const button = element.closest?.(RANGED);
  if (button) return rangeSource(actor, button.dataset.action, button.dataset);
  const index = element.closest?.(".docker-strike")?.querySelector("[data-strike-drag]")?.dataset.strikeDrag;
  return index === undefined ? null : rangeSource(actor, "strike", { index });
}

/** Calls `show(source)` once the pointer rests on a source and `end()` when it moves on. Returns a stop function. */
export function hoverPreview(root, sourceOf, { show, end }) {
  let timer = null;
  let key = null;
  let shown = false;
  const stop = () => {
    clearTimeout(timer);
    key = null;
    if (shown) end();
    shown = false;
  };
  root.addEventListener("pointerover", (event) => {
    const source = sourceOf(event.target);
    // After a redraw a new element for the same thing sits under the pointer; keep what is shown.
    if ((source?.key ?? null) === key) return;
    stop();
    if (!source) return;
    key = source.key;
    timer = setTimeout(() => {
      shown = true;
      show(source);
    }, PREVIEW_DELAY);
  });
  root.addEventListener("pointerleave", stop);
  root.addEventListener("dragstart", stop);
  return stop;
}

function decorate(root, actor, t) {
  const token = tokenFor(actor);
  const targets = token ? seenTargets(token) : [];
  const known = new Map();
  const statusOf = (source) => {
    if (!source) return null;
    if (!known.has(source.key)) {
      const range = rangeOf(actor, source);
      known.set(source.key, range ? rangeStatus(range, (source.around ? [] : targets).map((target) => rangeCheck(token, source, target)).filter(Boolean), t) : null);
    }
    return known.get(source.key);
  };
  for (const old of root.querySelectorAll(".docker-range")) old.remove();
  const tag = (status) => {
    const element = document.createElement("span");
    element.className = "docker-range";
    element.append(status.label);
    if (status.penalty) {
      const penalty = document.createElement("i");
      penalty.textContent = ` ${status.penalty}`;
      element.append(penalty);
    }
    return element;
  };

  for (const row of root.querySelectorAll(".docker-strike")) {
    const status = statusOf(sourceAt(actor, row));
    row.classList.toggle("docker-r-out", Boolean(status?.out));
    if (!status) continue;
    const label = tag(status);
    label.dataset.tooltip = tipHtml(status.note);
    row.querySelector(".docker-strike-name small")?.prepend(label);
  }
  for (const button of root.querySelectorAll(`.docker-pane :is(${RANGED})`)) {
    const status = statusOf(sourceAt(actor, button));
    button.classList.toggle("docker-r-out", Boolean(status?.out));
    // The hover card shows the note (details.js).
    if (status) button.dataset.rangeNote = status.note;
    else delete button.dataset.rangeNote;
    if (status && (button.dataset.action === "spell" || button.dataset.detail?.startsWith("cast:"))) button.querySelector(".docker-card-name")?.append(tag(status));
  }
  for (const slot of root.querySelectorAll("[data-hotbar]")) {
    const status = statusOf(sourceAt(actor, slot));
    const faded = slot.classList.contains("docker-dim");
    slot.classList.toggle("docker-r-out", Boolean(status?.out) && !faded);
    if (status) slot.dataset.rangeNote = status.note;
    else delete slot.dataset.rangeNote;
    const line = slot.querySelector(".docker-hb-sub");
    if (status?.out && !faded && line) {
      const far = document.createElement("span");
      far.className = "docker-range";
      far.textContent = t("TooFar");
      line.append(far);
    }
    // A range penalty makes the roll that much harder.
    const need = slot.querySelector("[data-need]");
    if (need) {
      const roll = Math.min(20, Number(need.dataset.need) + Math.abs(Number(status?.penalty.replace("−", "-")) || 0));
      need.textContent = `${roll}+`;
      need.dataset.odds = oddsOf(roll);
    }
  }
}

/** Keeps the ranges on the dock up to date through its render hook. */
export function registerRanges(dock) {
  const t = (key) => game.i18n.localize(`${I18N}.Dock.Range.${key}`);
  const wired = new WeakSet();
  let stop = null;
  let timer = null;
  let actor = null;

  const draw = () => {
    if (!dock.rendered || !dock.actor || !setting("rangesEnabled") || !setting("rangesShow")) return;
    try {
      decorate(dock.element, dock.actor, t);
    } catch (error) {
      console.warn("pf2e-docker | ranges failed", error);
    }
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(draw, REFRESH_DELAY);
  };

  Hooks.on("renderDock", (app) => {
    if (app !== dock) return;
    if (actor !== dock.actor) stop?.();
    actor = dock.actor;
    if (!wired.has(dock.element)) {
      wired.add(dock.element);
      stop = hoverPreview(dock.element, (element) => sourceAt(dock.actor, element), {
        show: (source) => previewRange(tokenFor(dock.actor), source),
        end: endRangePreview,
      });
    }
    // A redraw that changed nothing keeps the tags already drawn; targets and moves redraw them on their own.
    if (!dock.unchangedRender) draw();
  });
  Hooks.on("closeDock", (app) => {
    if (app === dock) stop?.();
  });
  Hooks.on("targetToken", (user) => {
    if (user === game.user) soon();
  });
  // Distances are right only once a moving token has arrived.
  Hooks.on("updateToken", (token, change) => {
    if (["x", "y", "elevation"].some((key) => key in change)) void Promise.resolve(token.object?.movementAnimationPromise).then(soon, soon);
  });
  Hooks.on("deleteToken", soon);
}