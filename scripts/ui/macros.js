// The dock's Macros tab: this user's macro bar, all its pages, so Foundry's own bar can stay hidden. It is the
// same bar: what changes here changes there.
import { I18N } from "../constants.js";
import { openMenu } from "./menu.js";

const PAGES = 5;
const t = (key) => game.i18n.localize(`${I18N}.Dock.Macros.${key}`);

const slotsOf = (user) => Array.from({ length: PAGES }, (_, i) => user.getHotbarMacros(i + 1)).flat();
const freeSlot = (user) => slotsOf(user).find((s) => !s.macro)?.slot ?? null;
const locked = () => Boolean(game.settings.get("core", "hotbarLock"));

/** Every page: its filled slots, [{ slot, uuid, name, img }], and its free ones to drop on: { page, macros, free }. */
export function macroPages(user) {
  return Array.from({ length: PAGES }, (_, i) => {
    const slots = user.getHotbarMacros(i + 1);
    return {
      page: i + 1,
      macros: slots.flatMap(({ slot, macro }) => (macro ? [{ slot, uuid: macro.uuid, name: macro.name, img: macro.img }] : [])),
      free: slots.filter(({ macro }) => !macro).map(({ slot }) => slot),
    };
  });
}

const warn = (key) => void ui.notifications.warn(t(key));

/** The macro in a drop's text; null, saying why, when there is none to use. */
export async function droppedMacro(text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // not something from Foundry
  }
  const macro = data?.type === "Macro" && data.uuid ? await fromUuid(data.uuid) : undefined;
  if (!macro) warn(macro === undefined ? "OnlyMacros" : "MacroGone");
  return macro ?? null;
}

/**
 * A macro dropped on the tab. `from`: its slot, when it came from the tab; `to`: the slot it landed on, if any.
 * As on Foundry's bar: two macros of the bar swap places, or one moves to a free slot; one from elsewhere takes the
 * slot it is dropped on, or the first free one when it lands beside the slots.
 */
export async function dropMacro(user, macro, { from = null, to = null } = {}) {
  if (from !== null) return to === null || to === from ? undefined : user.assignHotbarMacro(macro, to, { fromSlot: from });
  if (to !== null) return user.assignHotbarMacro(macro, to);
  const slot = freeSlot(user);
  return slot === null ? warn("BarFull") : user.assignHotbarMacro(macro, slot);
}

/** Opens a new macro to fill in; saving it puts it on the bar, as clicking an empty slot of Foundry's bar does. */
export function newMacro() {
  const hotbarSlot = freeSlot(game.user);
  if (hotbarSlot === null) return warn("BarFull");
  const Macro = CONFIG.Macro.documentClass;
  return new Macro({ name: Macro.defaultName({ type: "chat" }), type: "chat", scope: "global" }).sheet.render({ force: true, hotbarSlot });
}

/** Right-click a macro: edit it, or take it off the bar. */
async function macroMenu(target) {
  const macro = await fromUuid(target.dataset.uuid);
  if (!macro) return;
  openMenu(target, {
    title: macro.name,
    items: [
      { value: "edit", label: t("Edit"), icon: "fa-solid fa-pen-to-square", disabled: !macro.isOwner },
      { value: "remove", label: t("Remove"), icon: "fa-solid fa-xmark", disabled: locked() },
    ],
    onPick: (value) => void (value === "edit" ? macro.sheet.render({ force: true }) : game.user.assignHotbarMacro(null, Number(target.dataset.slot))),
  });
}

/** Wires dragging and right-click onto the dock's root element, and redraws it when the bar changes. */
const macroHooks = new WeakSet();

export function attachMacros(dock) {
  const root = dock.element;
  const tileOf = (event) => event.target.closest?.('[data-action="macro"]');
  // A macro's tile or a free slot: where a drop lands.
  const slotOf = (event) => event.target.closest?.(".docker-pane [data-slot]");
  const inTab = (event) => dock.ui.tab === "macros" && Boolean(event.target.closest?.(".docker-pane"));
  let from = null;
  // While something is dragged over the tab, its free slots and empty pages show, and the one under the pointer is lit.
  const mark = (slot) => {
    for (const lit of root.querySelectorAll(".docker-macro-target")) if (lit !== slot) lit.classList.remove("docker-macro-target");
    slot?.classList.add("docker-macro-target");
  };
  const dropping = (on) => {
    root.classList.toggle("docker-macro-dropping", on);
    if (!on) mark(null);
  };
  root.addEventListener("dragenter", (event) => { if (inTab(event)) dropping(true); });
  root.addEventListener("dragleave", (event) => { if (!root.contains(event.relatedTarget)) dropping(false); });
  // A drag from the sidebar ends outside the dock.
  document.addEventListener("dragend", () => dropping(false), { signal: dock.lifetime?.signal });
  document.addEventListener("drop", () => dropping(false), { signal: dock.lifetime?.signal });
  root.addEventListener("dragstart", (event) => {
    const tile = tileOf(event);
    from = tile ? Number(tile.dataset.slot) : null;
    if (!tile) return;
    // Foundry's own form for a dragged macro: the dock's slots take it too.
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Macro", uuid: tile.dataset.uuid }));
    root.classList.add("docker-dragging");
  });
  root.addEventListener("dragend", () => {
    from = null;
    root.classList.remove("docker-dragging");
  });
  root.addEventListener("dragover", (event) => {
    if (!inTab(event)) return;
    event.preventDefault();
    dropping(true);
    mark(slotOf(event));
  });
  root.addEventListener("drop", async (event) => {
    if (!inTab(event)) return;
    event.preventDefault();
    const places = { from, to: Number(slotOf(event)?.dataset.slot) || null };
    dropping(false);
    if (locked()) return void warn("BarLocked");
    let macro = await droppedMacro(event.dataTransfer.getData("text/plain"));
    // Only macros of this world fit on the bar.
    if (macro?.pack) macro = await macro.constructor.create(macro.toObject());
    if (macro) await dropMacro(game.user, macro, places);
  });
  root.addEventListener("contextmenu", (event) => {
    const tile = tileOf(event);
    if (!tile) return;
    event.preventDefault();
    void macroMenu(tile);
  });
  // Foundry redraws its bar, hidden or not, whenever this user's bar changes. Once: the dock reopens with new elements.
  if (macroHooks.has(dock)) return;
  macroHooks.add(dock);
  for (const hook of ["renderHotbar", "updateMacro", "deleteMacro"]) {
    Hooks.on(hook, () => {
      if (dock.ui.tab === "macros") dock.scheduleRefresh();
    });
  }
}
