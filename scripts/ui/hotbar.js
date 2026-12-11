// The dock's bar: ten slots per actor. It starts filled (domain/bar.js); dragging anything from the dock, or a
// macro, onto a slot changes it. Number keys 1–0 use the slots while the dock is showing, Shift+1–4 the panel
// beside them.
import { I18N, MODULE_ID } from "../constants.js";
import { defaultBar } from "../domain/bar.js";
import { setting } from "../settings.js";
import { rollBlast } from "../foundry/blasts.js";
import { rollStrike } from "../foundry/use.js";
import { droppedMacro } from "./macros.js";
import { openMenu } from "./menu.js";

export const SLOT_COUNT = 10;
export const RAIL_KEYS = 4;
const FLAG = "hotbar";
const DRAG_TYPE = `${MODULE_ID}.slot`;

// Dock controls that make sense on a hotbar.
export const DRAGGABLE = [
  "strike", "damage", "itemAction", "basicAction", "spell", "consumable", "skill", "perception", "save",
  "exploration", "auxiliary", "reload", "shieldRaise", "blast",
].map((action) => `[data-action="${action}"]`).concat("[data-strike-drag]", "[data-blast-drag]").join(",");

const SKIP_KEYS = new Set(["action", "detail", "hint", "tooltip", "tooltipDirection", "rail", "label", "rangeNote", "verdict"]);

// The bars of creatures nobody has arranged, worked out on each redraw. Nothing is saved until someone changes one.
const started = new WeakMap();
// The bar as it was before its last change, for this session only.
const before = new WeakMap();

/** Monsters of one kind share a bar: it is kept on the actor their tokens come from. */
function barOwner(actor) {
  return (actor?.isToken ? actor.token?.baseActor : null) ?? actor;
}

const storedBar = (actor) => barOwner(actor)?.getFlag?.(MODULE_ID, FLAG);

/** A slot is a whole strike; older bars saved one of its attacks. */
function wholeStrike(slot) {
  if (slot?.action !== "strike") return slot;
  const { index, alt } = slot.dataset;
  return { ...slot, action: "strikeAny", dataset: { index, ...(alt === undefined || alt === "" ? {} : { alt }) } };
}

export function readSlots(actor) {
  const stored = storedBar(actor) ?? (actor && started.get(actor)) ?? {};
  return Array.from({ length: SLOT_COUNT }, (_, i) => wholeStrike(stored[i] ?? null));
}

/** The bar to draw: each slot with `now`, its dataset brought up to date (null when its thing isn't there). */
export function barFor(actor, data) {
  if (!storedBar(actor)) started.set(actor, defaultBar(data).map((slot) => slot && rememberStrike(actor, slot)));
  return readSlots(actor).map((slot) => slot && { ...slot, now: slot.macro ? {} : resolveSlot(actor, slot) });
}

/** Whether the dock draws its slots for this actor. */
export function slotsShown(actor) {
  return Boolean(actor) && Boolean(setting("dockHotbar"));
}

/** Whether 1–0 use the slots: not while Foundry's macro bar shows and keeps those keys. */
export function slotKeysShown() {
  return !(setting("dockHotbarYield") && !setting("dockMacros"));
}

async function saveSlots(actor, changes) {
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  const slots = Object.fromEntries(Object.entries(changes).map(([index, slot]) => [index, slot ? ForcedReplacement.create(slot) : new ForcedDeletion()]));
  await barOwner(actor).update({ flags: { [MODULE_ID]: { [FLAG]: slots } } });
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
  before.set(owner, old);
  await saveSlots(actor, { ...first, ...changes });
}

export const canUndoBar = (actor) => Boolean(actor) && before.has(barOwner(actor));

/** Put the bar back as it was before its last change. */
export async function undoBar(actor) {
  const owner = barOwner(actor);
  const old = owner && before.get(owner);
  if (!old) return;
  before.delete(owner);
  await saveSlots(actor, Object.fromEntries(old.map((slot, i) => [i, slot])));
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
  const row = element.closest(".docker-strike, .docker-skill-row");
  const own = element.dataset.label ?? element.querySelector(".docker-card-name b, .docker-hb-name")?.textContent ?? element.firstChild?.textContent ?? element.textContent;
  const rowName = row?.querySelector(".docker-strike-name b, .docker-skill span")?.textContent;
  const label = (row && rowName && rowName.trim() !== own?.trim() ? `${rowName.trim()} ${own.trim()}` : own ?? "").replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  const img = element.querySelector("img")?.getAttribute("src") ?? row?.querySelector("img")?.getAttribute("src") ?? null;
  const icon = element.querySelector(".docker-card-icon")?.className.match(/fa-([\w-]+)$/)?.[1] ?? null;
  const glyph = element.querySelector(".action-glyph")?.textContent ?? "";
  return { action: element.dataset.action, dataset, label, img, icon, glyph };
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
  const dataset = resolveSlot(dock.actor, slot);
  if (!dataset) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: slot.label }));
    return false;
  }
  return dock.runAction(slot.action, dataset, event, anchor);
}

/** What right-click on a slot offers: a strike's or a blast's attacks, then taking the slot off the bar. `pick` rolls an attack. */
export function slotMenu(dock, slot) {
  const { actor } = dock;
  const now = slot.action === "strikeAny" ? resolveSlot(actor, slot) : null;
  const alt = now?.alt === undefined ? undefined : Number(now.alt);
  const blast = slot.action === "blastAny" ? slot.dataset : null;
  return {
    // For this creature, even if the dock shows another one by then.
    pick: (variant, event) => (blast ? rollBlast(actor, blast, Number(variant), event) : rollStrike(actor, Number(now.index), Number(variant), event, alt)),
    title: slot.label,
    items: [
      ...(now ? dock.attackItems(now.index, alt) : blast ? dock.blastItems(blast) : []),
      { value: "remove", label: game.i18n.localize(`${I18N}.Dock.Slot.Remove`), icon: "fa-solid fa-xmark", cls: "docker-menu-danger" },
    ],
  };
}

/**
 * Drag from the dock to a slot, slot to slot, off the bar to clear, or a macro from the sidebar; click to use,
 * right-click for its menu.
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
    const payload = fromSlot ? { from: Number(fromSlot.dataset.hotbar) } : { slot: rememberStrike(dock.actor, slotFromElement(source)) };
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: DRAG_TYPE, ...payload }));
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
  root.addEventListener("dragover", (event) => {
    if (event.target.closest?.("[data-hotbar]")) event.preventDefault();
  });
  root.addEventListener("drop", async (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    event.preventDefault();
    root.classList.remove("docker-dragging");
    moving = null;
    const text = event.dataTransfer.getData("text/plain");
    let data = {};
    try {
      data = JSON.parse(text) ?? {};
    } catch {
      // not something from Foundry: droppedMacro says so
    }
    const { actor } = dock;
    const index = Number(target.dataset.hotbar);
    const slots = readSlots(actor);
    if (data.type === DRAG_TYPE && Number.isInteger(data.from)) {
      if (data.from === index) return;
      await writeSlots(actor, { [index]: slots[data.from], [data.from]: slots[index] });
    } else if (data.type === DRAG_TYPE && data.slot) {
      await writeSlots(actor, { [index]: data.slot });
    } else {
      const macro = await droppedMacro(text);
      if (macro) await writeSlots(actor, { [index]: { macro: macro.uuid, label: macro.name, img: macro.img } });
    }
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
        const button = dock.element?.querySelector(`[data-hotbar="${i}"]`);
        const slot = button ? readSlots(dock.actor)[i] : null;
        if (!slot) return false;
        void runSlot(dock, slot, context.event, button);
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
