// What the party carries that nobody has identified yet, and the GM's window to do it: Toolbelt's tracker when its
// Identify is on, else PF2e's own popup. The check is secret, so nothing here rolls it or tells how it went.
import { MODULE_ID } from "../constants.js";

const TOOLBELT = "pf2e-toolbelt";

/** What someone carries that isn't identified, by the names players see. */
export const mysteriesOf = (actor) => (actor?.inventory?.contents ?? []).filter((item) => item.isIdentified === false).sort((a, b) => a.name.localeCompare(b.name));

function toolbeltTracker() {
  const toolbelt = globalThis.game?.toolbelt;
  if (!globalThis.game?.modules?.get(TOOLBELT)?.active || !toolbelt?.api?.identify?.openTracker) return null;
  try {
    return toolbelt.getToolSetting?.("identify", "enabled") ? toolbelt.api.identify.openTracker : null;
  } catch {
    return null;
  }
}

/** PF2e only opens its popup from the button on a sheet, so this presses one, off screen. */
async function openPopup(item) {
  const spot = document.createElement("div");
  spot.dataset.itemId = item.id;
  const press = item.actor.sheet?.activateClickListener?.(document.createElement("div"))?.["toggle-identified"];
  if (!press) throw Error("no identify button on the sheet");
  await press({ target: spot });
}

/** Opens the GM's window on this item. */
export async function openIdentify(item) {
  if (!game.user.isGM || !item?.actor || item.isIdentified !== false) return;
  try {
    const open = toolbeltTracker();
    await (open ? open(item) : openPopup(item));
  } catch (error) {
    console.warn(`${MODULE_ID} | identify`, error);
    // The sheet still has the button.
    item.actor.sheet?.render(true, { tab: "inventory" });
  }
}
