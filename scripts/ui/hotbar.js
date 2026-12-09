// The dock's own hotbar: ten slots per actor, filled by dragging anything from the dock (or a macro)
// onto a slot. Number keys 1–0 use them while the dock is showing.
import { I18N, MODULE_ID } from "../constants.js";

export const SLOT_COUNT = 10;
const FLAG = "hotbar";
const DRAG_TYPE = `${MODULE_ID}.slot`;

// Dock controls that make sense on a hotbar.
export const DRAGGABLE = [
  "strike", "damage", "itemAction", "basicAction", "spell", "consumable", "skill", "perception", "save",
  "exploration", "auxiliary", "reload", "shieldRaise",
].map((action) => `[data-action="${action}"]`).join(",");

const SKIP_KEYS = new Set(["action", "detail", "hint", "tooltip", "tooltipDirection"]);

export function readSlots(actor) {
  const stored = actor?.getFlag?.(MODULE_ID, FLAG) ?? {};
  return Array.from({ length: SLOT_COUNT }, (_, i) => stored[i] ?? null);
}

export async function writeSlot(actor, index, slot) {
  if (!actor?.isOwner) return;
  if (slot) await actor.setFlag(MODULE_ID, FLAG, { [index]: slot });
  else await actor.update({ [`flags.${MODULE_ID}.${FLAG}.-=${index}`]: null });
}

/** What a dock control does, in a form a slot can store and replay. */
export function slotFromElement(element) {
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

/** Runs a slot: a dock action replayed through the dock, or a macro. */
export async function runSlot(dock, slot, event) {
  if (!slot) return false;
  if (slot.macro) {
    const macro = await fromUuid(slot.macro);
    if (!macro) return false;
    await macro.execute({ actor: dock.actor, token: dock.actor?.getActiveTokens?.()[0] ?? null });
    return true;
  }
  return dock.runAction(slot.action, slot.dataset, event);
}

/** Drag from the dock to a slot, slot to slot, or a macro from the sidebar; click to use, right-click to clear. */
export function attachHotbar(dock) {
  const root = dock.element;
  root.addEventListener("dragstart", (event) => {
    const fromSlot = event.target.closest?.("[data-hotbar]");
    const source = fromSlot ?? event.target.closest?.(DRAGGABLE);
    if (!source) return;
    const payload = fromSlot ? { from: Number(fromSlot.dataset.hotbar) } : { slot: slotFromElement(source) };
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
      await writeSlot(dock.actor, index, slots[data.from]);
      await writeSlot(dock.actor, data.from, slots[index]);
    } else if (data.type === DRAG_TYPE && data.slot) {
      await writeSlot(dock.actor, index, data.slot);
    } else if (data.type === "Macro" && data.uuid) {
      const macro = await fromUuid(data.uuid);
      if (macro) await writeSlot(dock.actor, index, { macro: data.uuid, label: macro.name, img: macro.img });
    }
  });
  root.addEventListener("click", (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    void runSlot(dock, readSlots(dock.actor)[Number(target.dataset.hotbar)], event);
  });
  root.addEventListener("contextmenu", (event) => {
    const target = event.target.closest?.("[data-hotbar]");
    if (!target || !dock.actor) return;
    event.preventDefault();
    void writeSlot(dock.actor, Number(target.dataset.hotbar), null);
  });
}

/** Number keys 1–0 use the dock's slots; with no dock or an empty slot they fall through to Foundry's macros. */
export function registerHotbarKeys(getDock) {
  for (let i = 0; i < SLOT_COUNT; i++) {
    const digit = (i + 1) % 10;
    game.keybindings.register(MODULE_ID, `slot${digit}`, {
      name: `${I18N}.Keys.Slot${digit}`,
      editable: [{ key: `Digit${digit}` }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        const dock = getDock();
        if (!dock?.actor || !dock.rendered || context?.event?.repeat) return false;
        const slot = readSlots(dock.actor)[i];
        if (!slot) return false;
        void runSlot(dock, slot, context.event);
        return true;
      },
    });
  }
}
