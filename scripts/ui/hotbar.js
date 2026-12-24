// The dock's bar: up to five pages of ten slots per actor. The first starts filled (domain/bar.js); dragging anything
// from the dock, a sheet, the sidebar or a compendium onto a slot changes it. Number keys 1–0 use the slots on show
// while the dock is showing, Alt+1–5 change the page, Shift+1–4 use the panel beside them.
import { I18N, MODULE_ID } from "../constants.js";
import { defaultBar } from "../domain/bar.js";
import { macrosInDock, setting } from "../settings.js";
import { rollBlast } from "../foundry/blasts.js";
import { escapeWith } from "../foundry/escape.js";
import { rollStrike, useBasicAction } from "../foundry/use.js";
import { rollChoices } from "../domain/skills.js";
import { openMenu } from "./menu.js";
import { droppedSlot, effectFrom, isItsMoment, runDocument, shortcutFrom, stepCondition } from "./shortcuts.js";

export const SLOT_COUNT = 10;
export const PAGE_COUNT = 5;
const PLACES = SLOT_COUNT * PAGE_COUNT;
const WHEEL_PAUSE = 150;
const PAGE_REST = 600;
export const RAIL_KEYS = 4;
// Each mode has a bar of its own: exploring keeps the first one, as bars were before there were modes.
export const BAR_MODES = ["explore", "combat", "downtime"];
const FLAGS = { explore: "hotbar", combat: "hotbarCombat", downtime: "hotbarDowntime" };
const DRAG_TYPE = `${MODULE_ID}.slot`;

// Every dock control that does something. Not what only moves around the dock (tabs, folding, the creatures on top),
// and not the pips, which count rather than act.
export const DRAGGABLE = [
  "strike", "damage", "itemAction", "basicAction", "spell", "consumable", "skill", "perception", "save",
  "exploration", "auxiliary", "reload", "shieldRaise", "blast", "blastDamage", "versatile", "selectAmmo",
  "carry", "invest", "condition", "effect", "addCondition", "togglesMenu", "movement", "quickHp", "openSheet", "search",
  "endTurn", "turnMenu", "autoFill", "nextPlan", "clearPlan", "rollInit", "recovery", "restNight", "dailies", "targetCard", "targetRecall",
  "rpJoin", "rpUrgent", "rpHold", "rpFinish", "rpDelay",
].map((action) => `[data-action="${action}"]`).concat("[data-strike-drag]", "[data-blast-drag]").join(",");

// Buttons that are an icon or a number: what to call them on the bar.
const NAMES = {
  endTurn: "EndTurn", turnMenu: "TurnMenu", autoFill: "Plan.AutoFill", nextPlan: "Plan.Next", clearPlan: "Plan.Clear", recovery: "Recovery",
  restNight: "Rest", dailies: "Dailies", targetCard: "Slot.TargetCard", targetRecall: "Slot.TargetRecall", addCondition: "AddCondition",
  togglesMenu: "Toggles", movement: "Slot.Movement", quickHp: "Slot.QuickHp", openSheet: "OpenSheet", search: "Find",
  rpJoin: "RP.JoinLeave", rpUrgent: "RP.Urgent", rpHold: "RP.HoldOn", rpFinish: "RP.Finish", rpDelay: "RP.Delay",
};

const SKIP_KEYS = new Set(["action", "detail", "hint", "tooltip", "tooltipDirection", "rail", "label", "rangeNote", "verdict", "draw"]);

// The bars of creatures nobody has arranged, worked out on each redraw. Nothing is saved until someone changes one.
const started = new WeakMap();
// The page each bar is on, per mode, until reload.
const shown = new WeakMap();
// The mode whose bar is on show, and the one the moment last called for: a bar picked by hand stays until that changes.
const viewing = new WeakMap();
const followed = new WeakMap();
// The bar as it was before its last change, for this session only.
const before = new WeakMap();

/** Monsters of one kind share a bar: it is kept on the actor their tokens come from. */
export function barOwner(actor) {
  return (actor?.isToken ? actor.token?.baseActor : null) ?? actor;
}

/** Fighting (also while dying or waiting for a turn), or exploring, which is downtime while the GM says so. */
export const barMode = (moment, downtime) => (moment === "explore" ? (downtime ? "downtime" : "explore") : "combat");

/**
 * How the bar changed between two drawings, for its animation: "mode", "next", "back" or null.
 * Going round from the last page to the first counts as next, and the other way as back.
 */
export function barTurn(before, now) {
  if (!before || !now) return null;
  if (before.mode !== now.mode) return "mode";
  if (before.page === now.page) return null;
  const count = Math.max(now.count ?? 1, 1);
  if (count > 2 && before.page === count - 1 && now.page === 0) return "next";
  if (count > 2 && before.page === 0 && now.page === count - 1) return "back";
  return now.page > before.page ? "next" : "back";
}

/** The mode whose bar is on show. */
export const viewedMode = (actor) => viewing.get(barOwner(actor)) ?? "explore";

/** The moment calls for a mode: its bar comes up when that changes, not on every redraw. */
export function followMode(actor, mode) {
  const owner = barOwner(actor);
  if (!owner || followed.get(owner) === mode) return;
  followed.set(owner, mode);
  viewing.set(owner, mode);
}

// Whether each bar's owner was in a fight at the last drawing.
const fighting = new Map();

/** A fight brings up the combat bar when it starts; any other may be looked at during it. */
export function intoFight(actor, now) {
  const owner = barOwner(actor);
  if (!owner) return;
  if (now && !fighting.get(owner)) viewing.set(owner, "combat");
  fighting.set(owner, Boolean(now));
}

/** Show another mode's bar, to see or arrange it ahead of time. */
export function viewMode(actor, mode) {
  const owner = barOwner(actor);
  if (owner && BAR_MODES.includes(mode)) viewing.set(owner, mode);
}

const storedBar = (actor, mode = viewedMode(actor)) => barOwner(actor)?.getFlag?.(MODULE_ID, FLAGS[mode]);

/** A slot is a whole strike; older bars saved one of its attacks. */
function wholeStrike(slot) {
  if (slot?.action !== "strike") return slot;
  const { index, alt } = slot.dataset;
  return { ...slot, action: "strikeAny", dataset: { index, ...(alt === undefined || alt === "" ? {} : { alt }) } };
}

export function readSlots(actor) {
  // A mode nobody has arranged yet shows the exploring bar; its first change copies that over.
  const stored = storedBar(actor) ?? storedBar(actor, "explore") ?? (actor && started.get(actor)) ?? {};
  return Array.from({ length: PLACES }, (_, i) => wholeStrike(stored[i] ?? null));
}

const pageOf = (actor) => shown.get(barOwner(actor))?.[viewedMode(actor)] ?? 0;

/** { page, count, more }: the page on show, how many there are, and whether another can be started. Pages after the last one in use are gone. */
export function barPages(actor) {
  const used = Math.ceil((readSlots(actor).findLastIndex(Boolean) + 1) / SLOT_COUNT);
  const page = pageOf(actor);
  const count = Math.max(1, used, page + 1);
  return { page, count, more: count < PAGE_COUNT && count === used && Boolean(barOwner(actor)?.isOwner), mode: viewedMode(actor) };
}

/** Show a page, or start the next one. False when there is no such page. */
export function showPage(actor, page) {
  const { count, more } = barPages(actor);
  if (!(page >= 0 && page < count + Number(more))) return false;
  const owner = barOwner(actor);
  shown.set(owner, { ...shown.get(owner), [viewedMode(actor)]: page });
  return true;
}

/** To the next or previous page, round and round. */
export function turnPage(actor, step) {
  const { page, count } = barPages(actor);
  return count > 1 && showPage(actor, (page + step + count) % count);
}

/** The first free place on a page, or -1. */
export function freePlace(slots, page) {
  const from = page * SLOT_COUNT;
  const free = slots.slice(from, from + SLOT_COUNT).findIndex((slot) => !slot);
  return free < 0 ? -1 : from + free;
}

/** The page to draw: each slot with `now`, its dataset brought up to date (null when its thing isn't there). */
export function barFor(actor, data) {
  if (!storedBar(actor, "explore")) started.set(actor, defaultBar(data).map((slot) => slot && rememberStrike(actor, slot)));
  const from = pageOf(actor) * SLOT_COUNT;
  const now = (slot) => (slot.macro ? {} : slot.doc ? { on: Boolean(effectFrom(actor, slot.doc)) } : resolveSlot(actor, slot));
  return readSlots(actor).slice(from, from + SLOT_COUNT).map((slot) => slot && { ...slot, now: now(slot) });
}

/** Whether the dock draws its slots for this actor. */
export function slotsShown(actor) {
  return Boolean(actor) && Boolean(setting("dockHotbar"));
}

/** Whether 1–0 use the slots: not while Foundry's macro bar shows and keeps those keys. */
export function slotKeysShown() {
  return !(setting("dockHotbarYield") && !macrosInDock());
}

async function saveSlots(actor, changes) {
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  const slots = Object.fromEntries(Object.entries(changes).map(([index, slot]) => [index, slot ? ForcedReplacement.create(slot) : new ForcedDeletion()]));
  const mode = viewedMode(actor);
  const flags = { [FLAGS[mode]]: slots };
  // The other modes show the exploring bar until arranged: a change to it would turn up there too, so they keep
  // what they showed before it.
  if (mode === "explore") {
    const shownBefore = storedBar(actor, "explore") ?? started.get(actor) ?? {};
    for (const other of BAR_MODES) {
      if (other !== "explore" && !storedBar(actor, other)) flags[FLAGS[other]] = Object.fromEntries(Object.entries(shownBefore).filter(([, slot]) => slot).map(([index, slot]) => [index, ForcedReplacement.create(slot)]));
    }
  }
  await barOwner(actor).update({ flags: { [MODULE_ID]: flags } });
}

/**
 * Fill or empty slots: { index: slot | null }. A slot is replaced whole; merging would leave the old one's parts
 * in it. The first change to a bar saves all of it, so the rest stays where it was.
 */
export async function writeSlots(actor, changes) {
  const owner = barOwner(actor);
  if (!owner?.isOwner) return;
  const old = readSlots(actor);
  const first = storedBar(actor) ? {} : Object.fromEntries(old.flatMap((slot, i) => (slot ? [[i, slot]] : [])));
  before.set(owner, { mode: viewedMode(actor), old });
  await saveSlots(actor, { ...first, ...changes });
}

export const canUndoBar = (actor) => Boolean(actor) && before.get(barOwner(actor))?.mode === viewedMode(actor);

/** Put the bar back as it was before its last change. */
export async function undoBar(actor) {
  const owner = barOwner(actor);
  if (!canUndoBar(actor)) return;
  const { old } = before.get(owner);
  before.delete(owner);
  const now = readSlots(actor);
  await saveSlots(actor, Object.fromEntries(old.flatMap((slot, i) => (slot || now[i] ? [[i, slot]] : []))));
}

/** What a dock control does, in a form a slot can store and replay. */
export function slotFromElement(element) {
  // A whole strike, also from one of its attack buttons: the attack is picked when the slot is used.
  if (element.dataset.strikeDrag !== undefined) {
    const row = element.closest(".docker-strike");
    return {
      action: "strikeAny",
      dataset: { index: element.dataset.strikeDrag },
      label: element.querySelector("b")?.textContent?.trim() ?? "",
      img: row?.querySelector("img")?.getAttribute("src") ?? null,
      icon: null,
      glyph: "1",
    };
  }
  if (element.dataset.action === "strike") {
    const row = element.closest(".docker-strike");
    const name = row?.querySelector(".docker-strike-name b")?.textContent?.trim() ?? "";
    const { alt } = element.dataset;
    const usage = alt ? element.closest(".docker-strike-tools > div")?.querySelector("span")?.textContent?.trim() : "";
    return wholeStrike({ action: "strike", dataset: { index: element.dataset.index, alt }, label: usage ? `${name} (${usage})` : name, img: row?.querySelector("img")?.getAttribute("src") ?? null, icon: null, glyph: "1" });
  }
  if (element.dataset.action === "blast" || element.dataset.blastDrag) {
    const row = element.closest(".docker-strike");
    return {
      action: "blastAny",
      dataset: { element: element.dataset.blastDrag ?? element.dataset.element, melee: element.dataset.melee ?? "" },
      label: row?.querySelector(".docker-strike-name b")?.textContent?.trim() ?? "",
      img: row?.querySelector("img")?.getAttribute("src") ?? null,
      icon: null,
      glyph: "1",
    };
  }
  const dataset = {};
  for (const [key, value] of Object.entries(element.dataset)) if (!SKIP_KEYS.has(key)) dataset[key] = value;
  const row = element.closest(".docker-strike");
  const { action } = element.dataset;
  const text = () => element.firstChild?.textContent?.trim() || element.textContent?.trim() || element.getAttribute?.("aria-label");
  const own = NAMES[action] ? game.i18n.localize(`${I18N}.Dock.${NAMES[action]}`) : element.dataset.label ?? element.querySelector(".docker-card-name b, .docker-hb-name")?.textContent ?? text();
  const rowName = row?.querySelector(".docker-strike-name b")?.textContent;
  const label = (row && rowName && own && rowName.trim() !== own.trim() ? `${rowName.trim()} ${own.trim()}` : own ?? "").replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  const picture = element.tagName === "IMG" ? element : element.querySelector("img") ?? (row ?? element.closest(".docker-item"))?.querySelector("img");
  const img = picture?.getAttribute("src") ?? null;
  const icon = element.querySelector(".docker-card-icon")?.className.match(/fa-([\w-]+)$/)?.[1] ?? null;
  const glyph = element.querySelector(".action-glyph")?.textContent ?? "";
  return { action, dataset, label, img, icon, glyph };
}

const auxKey = (aux) => [aux?.action, aux?.annotation ?? "", aux?.hands ?? ""].join("|");

/** Notes which weapon (and which of its buttons) a strike slot means: their places in the lists change. */
export function rememberStrike(actor, slot) {
  const strike = slot.dataset?.index === undefined ? null : actor?.system?.actions?.[slot.dataset.index];
  if (!strike) return slot;
  const aux = slot.action === "auxiliary" ? strike.auxiliaryActions?.[slot.dataset.aux] : null;
  return { ...slot, strike: { item: strike.item?.id ?? null, slug: strike.slug ?? null, ...(aux ? { aux: auxKey(aux) } : {}) } };
}

function strikeIndex(actor, slot) {
  const strikes = [...(actor.system?.actions ?? [])];
  const ref = slot.strike;
  if (ref) {
    const exact = strikes.findIndex((s) => s.item?.id === ref.item && (s.slug ?? null) === ref.slug);
    return exact >= 0 ? exact : strikes.findIndex((s) => s.item?.id === ref.item);
  }
  // Saved before slots remembered the weapon: the label starts with its name.
  const named = (s) => Boolean(s?.label) && String(slot.label ?? "").startsWith(s.label);
  return named(strikes[slot.dataset.index]) ? Number(slot.dataset.index) : strikes.findIndex(named);
}

/** Where a prepared spell is now: the saved slot if it still holds the spell, else another copy, unspent first. */
function preparedSlot(actor, { entry, id, group, slot }) {
  const prepared = [...(actor.spellcasting?.get?.(entry)?.system?.slots?.[`slot${group}`]?.prepared ?? [])];
  const ready = (p) => p?.id === id && !p.expended;
  if (ready(prepared[slot])) return Number(slot);
  const other = prepared.findIndex(ready);
  return other >= 0 ? other : prepared.findIndex((p) => p?.id === id);
}

/** The dataset to run a slot with, its places brought up to date; null when what it stands for isn't there now. */
export function resolveSlot(actor, slot) {
  const dataset = { ...slot.dataset };
  if (dataset.index !== undefined) {
    dataset.index = strikeIndex(actor, slot);
    if (dataset.index < 0) return null;
    if (slot.strike?.aux) {
      dataset.aux = [...(actor.system.actions[dataset.index].auxiliaryActions ?? [])].findIndex((aux) => auxKey(aux) === slot.strike.aux);
      if (dataset.aux < 0) return null;
    }
  }
  if (dataset.id && !actor.items?.has(dataset.id)) return null;
  if (slot.action === "spell" && dataset.prepared && !actor.spellcasting?.get?.(dataset.entry)?.isFlexible) {
    dataset.slot = preparedSlot(actor, dataset);
    if (dataset.slot < 0) return null;
  }
  return dataset;
}

/** Runs a slot: a dock action replayed through the dock, or a macro. `anchor` is where a menu it opens goes. */
export async function runSlot(dock, slot, event, anchor = null) {
  if (!slot) return false;
  if (slot.macro) {
    const macro = await fromUuid(slot.macro);
    if (!macro) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: slot.label }));
      return false;
    }
    await macro.execute({ actor: dock.actor, token: dock.actor?.getActiveTokens?.()[0] ?? null }, { promptApproval: true });
    return true;
  }
  if (slot.doc) return runDocument(dock.actor, slot);
  const dataset = isItsMoment(dock.actor, slot) ? resolveSlot(dock.actor, slot) : null;
  if (!dataset) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: slot.label }));
    return false;
  }
  return dock.runAction(slot.action, dataset, event, anchor);
}

/** What right-click on a slot offers: a strike's or a blast's attacks, or lowering a condition, then taking the slot off the bar. `pick` does all but the last. */
export function slotMenu(dock, slot) {
  const { actor } = dock;
  const now = slot.action === "strikeAny" ? resolveSlot(actor, slot) : null;
  const alt = now?.alt === undefined ? undefined : Number(now.alt);
  const blast = slot.action === "blastAny" ? slot.dataset : null;
  const condition = slot.action === "conditionSlot" ? slot.dataset.slug : null;
  // A skill action: each skill it can be rolled with (one the character gave it too), once, without changing the slot.
  const skilled = slot.action === "basicAction" && dock.data ? rollChoices(slot.dataset?.slug, dock.data, (key) => game.i18n.localize(`${I18N}.Dock.${key}`)) : [];
  const rollWith = (value, event) => {
    const [statistic, lost] = value.split("|");
    const map = lost === "" ? undefined : Number(lost);
    return slot.dataset.slug === "escape" ? escapeWith(actor, statistic, event, map) : useBasicAction(actor, slot.dataset.slug, event, statistic, map);
  };
  return {
    // For this creature, even if the dock shows another one by then.
    pick: (variant, event) => (skilled.length ? rollWith(variant, event) : condition ? stepCondition(actor, condition, true) : blast ? rollBlast(actor, blast, Number(variant), event) : rollStrike(actor, Number(now.index), Number(variant), event, alt)),
    title: slot.label,
    items: [
      ...skilled,
      ...(now ? dock.attackItems(now.index, alt) : blast ? dock.blastItems(blast) : []),
      ...(condition ? [{ value: "lower", label: game.i18n.localize(`${I18N}.Dock.ConditionLower`), icon: "fa-solid fa-minus" }] : []),
      { value: "remove", label: game.i18n.localize(`${I18N}.Dock.Slot.Remove`), icon: "fa-solid fa-xmark", cls: "docker-menu-danger" },
    ],
  };
}

/** Start dragging a shortcut, from the dock or from one of its menus. Without one nothing is dragged. */
export function dragShortcut(dock, event, slot) {
  if (!slot) {
    event.preventDefault();
    return;
  }
  event.dataTransfer.setData("text/plain", JSON.stringify({ type: DRAG_TYPE, slot }));
  event.dataTransfer.effectAllowed = "copyMove";
  const { element } = dock;
  element.classList.add("docker-dragging");
  event.target.addEventListener?.("dragend", () => element.classList.remove("docker-dragging"), { once: true });
}

/**
 * Drag from the dock to a slot, slot to slot, off the bar to clear, or anything from a sheet, the sidebar or a compendium;
 * onto a page's number to put it on that page. Click to use, right-click for its menu, the wheel to change pages.
 */
export function attachHotbar(dock) {
  const root = dock.element;
  // The slot being dragged, until it lands on another one.
  let moving = null;
  root.addEventListener("dragstart", (event) => {
    const fromSlot = event.target.closest?.("[data-hotbar]");
    const source = fromSlot ?? event.target.closest?.(DRAGGABLE);
    if (!source) return;
    moving = fromSlot ? Number(fromSlot.dataset.hotbar) : null;
    if (!fromSlot) {
      dragShortcut(dock, event, shortcutFrom(dock.actor, source));
      return;
    }
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: DRAG_TYPE, from: moving }));
    event.dataTransfer.effectAllowed = "copyMove";
    root.classList.add("docker-dragging");
  });
  root.addEventListener("dragend", (event) => {
    root.classList.remove("docker-dragging");
    const index = moving;
    moving = null;
    if (index === null || !dock.actor || document.elementFromPoint(event.clientX, event.clientY)?.closest?.(".docker-slots")) return;
    void writeSlots(dock.actor, { [index]: null });
  });
  const PLACE = "[data-hotbar], .docker-page:not(.docker-page-turn)";
  // Dragging something onto the page button and resting there turns to the next page, to drop it on.
  let resting = null;
  root.addEventListener("dragenter", (event) => {
    if (!event.target.closest?.(".docker-page-turn") || resting) return;
    resting = setTimeout(() => {
      resting = null;
      if (dock.actor && turnPage(dock.actor, 1)) void dock.render();
    }, PAGE_REST);
  });
  root.addEventListener("dragleave", (event) => {
    if (!event.target.closest?.(".docker-page-turn")) return;
    clearTimeout(resting);
    resting = null;
  });
  root.addEventListener("dragover", (event) => {
    if (event.target.closest?.(PLACE)) event.preventDefault();
  });
  let turned = 0;
  root.addEventListener("wheel", (event) => {
    if (!dock.actor || !event.deltaY || !event.target.closest?.(".docker-slots")) return;
    const now = Date.now();
    // A trackpad sends many of these for one move.
    if (now - turned < WHEEL_PAUSE || !turnPage(dock.actor, Math.sign(event.deltaY))) return;
    turned = now;
    void dock.render();
  }, { passive: true });
  root.addEventListener("drop", async (event) => {
    const target = event.target.closest?.(PLACE);
    if (!target || !dock.actor) return;
    event.preventDefault();
    root.classList.remove("docker-dragging");
    moving = null;
    const text = event.dataTransfer.getData("text/plain");
    let data = {};
    try {
      data = JSON.parse(text) ?? {};
    } catch {
      // not something from Foundry: droppedSlot says so
    }
    const { actor } = dock;
    const slots = readSlots(actor);
    const page = target.dataset.hotbar === undefined ? Number(target.dataset.page) : null;
    const index = page === null ? Number(target.dataset.hotbar) : freePlace(slots, page);
    if (index < 0) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.Warn.PageFull`));
      return;
    }
    if (data.type === DRAG_TYPE && Number.isInteger(data.from)) {
      if (data.from === index) return;
      await writeSlots(actor, { [index]: slots[data.from], [data.from]: slots[index] });
    } else if (data.type === DRAG_TYPE && data.slot) {
      await writeSlots(actor, { [index]: data.slot });
    } else {
      const slot = await droppedSlot(actor, text);
      if (!slot) return;
      await writeSlots(actor, { [index]: slot });
    }
    // Shown, so it's clear where it went.
    if (page !== null && showPage(actor, page)) void dock.render();
  });
  root.addEventListener("click", (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    void runSlot(dock, readSlots(dock.actor)[Number(target.dataset.hotbar)], event, target);
  });
  root.addEventListener("contextmenu", (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    event.preventDefault();
    const { actor } = dock;
    const index = Number(target.dataset.hotbar);
    const slot = readSlots(actor)[index];
    if (!slot) return;
    const { pick, title, items } = slotMenu(dock, slot);
    openMenu(target, {
      title, items,
      onPick: (value, pickEvent) => {
        if (value === "remove") void writeSlots(actor, { [index]: null });
        else void pick(value, pickEvent);
      },
    });
  });
}

/**
 * Number keys 1–0 use the dock's slots, Shift+1–4 the panel beside them. With no slots on screen, or nothing in
 * that place, they fall through to Foundry.
 */
export function registerHotbarKeys(getDock) {
  for (let i = 0; i < SLOT_COUNT; i++) {
    const digit = (i + 1) % 10;
    game.keybindings.register(MODULE_ID, `slot${digit}`, {
      name: `${I18N}.Keys.Slot${digit}`,
      editable: [{ key: `Digit${digit}` }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        const dock = getDock();
        if (!slotsShown(dock?.actor) || !slotKeysShown() || !dock.rendered || context?.event?.repeat) return false;
        // Folded to one line, the dock has no slots on screen.
        const place = pageOf(dock.actor) * SLOT_COUNT + i;
        const button = dock.element?.querySelector(`[data-hotbar="${place}"]`);
        const slot = button ? readSlots(dock.actor)[place] : null;
        if (!slot) return false;
        void runSlot(dock, slot, context.event, button);
        return true;
      },
    });
  }
  // The keys Foundry has for the pages of its own macro bar, which keeps them while it shows.
  for (let i = 0; i < PAGE_COUNT; i++) {
    game.keybindings.register(MODULE_ID, `page${i + 1}`, {
      name: `${I18N}.Keys.Page${i + 1}`,
      editable: [{ key: `Digit${i + 1}`, modifiers: ["Alt"] }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        const dock = getDock();
        if (!slotsShown(dock?.actor) || !slotKeysShown() || !dock.rendered || context?.event?.repeat) return false;
        if (!dock.element?.querySelector(".docker-slots") || !showPage(dock.actor, i)) return false;
        void dock.render();
        return true;
      },
    });
  }
  for (let i = 0; i < RAIL_KEYS; i++) {
    game.keybindings.register(MODULE_ID, `rail${i + 1}`, {
      name: `${I18N}.Keys.Rail${i + 1}`,
      editable: [{ key: `Digit${i + 1}`, modifiers: ["Shift"] }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        const dock = getDock();
        const button = dock?.rendered && !context?.event?.repeat ? dock.element?.querySelector(`[data-rail="${i}"]`) : null;
        if (!button) return false;
        button.click();
        return true;
      },
    });
  }
}
