// The dock's Macros tab: this user's macro bar, all its pages, so Foundry's own bar can stay hidden. It is the
// same bar: what changes here changes there.
import { I18N } from "../constants.js";
import { openMenu } from "./menu.js";

const PAGES = 5;
const t = (key) => game.i18n.localize(`${I18N}.Dock.Macros.${key}`);

const slotsOf = (user) => Array.from({ length: PAGES }, (_, i) => user.getHotbarMacros(i + 1)).flat();
const freeSlot = (user) => slotsOf(user).find((s) => !s.macro)?.slot ?? null;
const locked = () => Boolean(game.settings.get("core", "hotbarLock"));

/** The filled slots by page: [{ page, macros: [{ slot, uuid, name, img }] }], empty pages left out. */
export function macroPages(user) {
  return Array.from({ length: PAGES }, (_, i) => ({
    page: i + 1,
    macros: user.getHotbarMacros(i + 1).flatMap(({ slot, macro }) => (macro ? [{ slot, uuid: macro.uuid, name: macro.name, img: macro.img }] : [])),
  })).filter((page) => page.macros.length);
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
 * Two macros of the bar swap places; one from elsewhere takes the first free slot, so it never pushes one out.
 */
export async function dropMacro(user, macro, { from = null, to = null } = {}) {
  if (from !== null) return to === null || to === from ? undefined : user.assignHotbarMacro(macro, to, { fromSlot: from });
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
export function attachMacros(dock) {
  const root = dock.element;
  const tileOf = (event) => event.target.closest?.('[data-action="macro"]');
  const inTab = (event) => dock.ui.tab === "macros" && Boolean(event.target.closest?.(".docker-pane"));
  let from = null;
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
    if (inTab(event)) event.preventDefault();
  });
  root.addEventListener("drop", async (event) => {
    if (!inTab(event)) return;
    event.preventDefault();
    const places = { from, to: Number(tileOf(event)?.dataset.slot) || null };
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
  // Foundry redraws its bar, hidden or not, whenever this user's bar changes.
  for (const hook of ["renderHotbar", "updateMacro", "deleteMacro"]) {
    Hooks.on(hook, () => {
      if (dock.ui.tab === "macros") dock.scheduleRefresh();
    });
  }
}
