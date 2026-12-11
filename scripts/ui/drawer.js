// A drawer closes once something in it was used: the scene is what matters next. A roll that was called off (a use
// that returns exactly null, see use.js) leaves it open, and so does anything that only gets ready or chooses.
import { setting } from "../settings.js";

export const CLOSES = Object.freeze(["strike", "blast", "damage", "blastDamage", "spell", "itemAction", "basicAction", "consumable", "skill", "macro"]);

/** The drawer a button stands in, or null for one on the bar, in a menu or in the search. */
export const drawerOf = (dock, target) => (target?.closest?.(".docker-pane") ? dock.ui.tab : null);

/** Close the drawer `tab` when `use` is done, unless another one was opened meanwhile. */
export async function closeAfter(dock, use, tab) {
  if (!tab || !setting("dockCloseDrawer")) return;
  try {
    if ((await use) === null || dock.ui.tab !== tab) return;
  } catch {
    // whoever asked for the use hears about it
    return;
  }
  dock.ui.tab = null;
  void dock.render();
}

/** A dock action that closes the drawer it is used from. */
export const closing = (handler) => function (event, target) {
  const tab = drawerOf(this, target);
  const use = handler.call(this, event, target);
  void closeAfter(this, use, tab);
  return use;
};
