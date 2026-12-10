// The dock's own hotbar: ten slots per actor, filled by dragging anything from the dock (or a macro)
// onto a slot. Number keys 1–0 use them while the dock is showing.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";

export const SLOT_COUNT = 10;
const FLAG = "hotbar";
const DRAG_TYPE = `${MODULE_ID}.slot`;

// Dock controls that make sense on a hotbar.
export const DRAGGABLE = [
  "strike", "damage", "itemAction", "basicAction", "spell", "consumable", "skill", "perception", "save",
  "exploration", "auxiliary", "reload", "shieldRaise",
].map((action) => `[data-action="${action}"]`).concat("[data-strike-drag]").join(",");

const SKIP_KEYS = new Set(["action", "detail", "hint", "tooltip", "tooltipDirection"]);

export function readSlots(actor) {
  const stored = actor?.getFlag?.(MODULE_ID, FLAG) ?? {};
  return Array.from({ length: SLOT_COUNT }, (_, i) => stored[i] ?? null);
}

/** Whether the dock draws its slots for this actor. Their number keys work only then. */
export function slotsShown(actor) {
  return Boolean(actor) && actor.type !== "npc" && setting("dockHotbar") && !(setting("dockHotbarYield") && !setting("dockHideHotbar"));
}

/** Fill or empty slots: { index: slot | null }. A slot is replaced whole; merging would leave the old one's parts in it. */
export async function writeSlots(actor, changes) {
  if (!actor?.isOwner) return;
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  const slots = Object.fromEntries(Object.entries(changes).map(([index, slot]) => [index, slot ? ForcedReplacement.create(slot) : new ForcedDeletion()]));
  await actor.update({ flags: { [MODULE_ID]: { [FLAG]: slots } } });
}

/** What a dock control does, in a form a slot can store and replay. */
export function slotFromElement(element) {
  // A whole strike: the attack number is picked when the slot is used.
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
  const dataset = {};
  for (const [key, value] of Object.entries(element.dataset)) if (!SKIP_KEYS.has(key)) dataset[key] = value;
  const row = element.closest(".docker-strike, .docker-skill-row, .docker-shield");
  const own = element.querySelector(".docker-card-name b")?.textContent ?? element.firstChild?.textContent ?? element.textContent;
  const rowName = row?.querySelector(".docker-strike-name b, .docker-skill span, .docker-shield-head b")?.textContent;
  const label = (row && rowName && rowName.trim() !== own?.trim() ? `${rowName.trim()} ${own.trim()}` : own ?? "").replace(/\s+/g, " ").trim();
  const img = element.querySelector("img")?.getAttribute("src") ?? row?.querySelector("img")?.getAttribute("src") ?? null;
  const icon = element.querySelector(".docker-card-icon")?.className.match(/fa-([\w-]+)$/)?.[1] ?? null;
  const glyph = element.querySelector(".action-glyph")?.textContent ?? (element.dataset.action === "strike" ? "1" : "");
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
    if (!macro) return false;
    await macro.execute({ actor: dock.actor, token: dock.actor?.getActiveTokens?.()[0] ?? null });
    return true;
  }
  const dataset = resolveSlot(dock.actor, slot);
  if (!dataset) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: slot.label }));
    return false;
  }
  return dock.runAction(slot.action, dataset, event, anchor);
}

/** Drag from the dock to a slot, slot to slot, or a macro from the sidebar; click to use, right-click to clear. */
export function attachHotbar(dock) {
  const root = dock.element;
  root.addEventListener("dragstart", (event) => {
    const fromSlot = event.target.closest?.("[data-hotbar]");
    const source = fromSlot ?? event.target.closest?.(DRAGGABLE);
    if (!source) return;
    const payload = fromSlot ? { from: Number(fromSlot.dataset.hotbar) } : { slot: rememberStrike(dock.actor, slotFromElement(source)) };
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: DRAG_TYPE, ...payload }));
    event.dataTransfer.effectAllowed = "copyMove";
    root.classList.add("docker-dragging");
  });
  root.addEventListener("dragend", () => root.classList.remove("docker-dragging"));
  root.addEventListener("dragover", (event) => {
    if (event.target.closest?.("[data-hotbar]")) event.preventDefault();
  });
  root.addEventListener("drop", async (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    event.preventDefault();
    root.classList.remove("docker-dragging");
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
      return;
    }
    const index = Number(target.dataset.hotbar);
    const slots = readSlots(dock.actor);
    if (data.type === DRAG_TYPE && Number.isInteger(data.from)) {
      if (data.from === index) return;
      await writeSlots(dock.actor, { [index]: slots[data.from], [data.from]: slots[index] });
    } else if (data.type === DRAG_TYPE && data.slot) {
      await writeSlots(dock.actor, { [index]: data.slot });
    } else if (data.type === "Macro" && data.uuid) {
      const macro = await fromUuid(data.uuid);
      if (macro) await writeSlots(dock.actor, { [index]: { macro: data.uuid, label: macro.name, img: macro.img } });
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
    void writeSlots(dock.actor, { [Number(target.dataset.hotbar)]: null });
  });
}

/** Number keys 1–0 use the dock's slots; with no slots on screen or an empty slot they fall through to Foundry's macros. */
export function registerHotbarKeys(getDock) {
  for (let i = 0; i < SLOT_COUNT; i++) {
    const digit = (i + 1) % 10;
    game.keybindings.register(MODULE_ID, `slot${digit}`, {
      name: `${I18N}.Keys.Slot${digit}`,
      editable: [{ key: `Digit${digit}` }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        const dock = getDock();
        if (!slotsShown(dock?.actor) || !dock.rendered || context?.event?.repeat) return false;
        const slot = readSlots(dock.actor)[i];
        if (!slot) return false;
        void runSlot(dock, slot, context.event, dock.element?.querySelector(`[data-hotbar="${i}"]`));
        return true;
      },
    });
  }
}
