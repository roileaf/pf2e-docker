// The creatures in the initiative tracker and the party frames. Both lists work alike: pointing at one lights its
// token on the map, a click shows it, Shift+click or right-click targets it, a double-click opens the sheet.
import { aimAt, pickCreature } from "./creature-card.js";
import { esc } from "./dock-view.js";
import { usingKeyboard } from "./keys.js";

const ROW = "[data-combatant-id], [data-actor]";
const CONTROL = "[data-action], button, a, input";
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** What the mouse does on a row, as its tooltip's last line. `own`: a click selects it for the dock. `move`: the GM can drag it. */
export const rowHint = ({ own = false, sheet = false, menu = false, move = false }, tr) => [tr(own ? "Hint.Select" : "Hint.Show"), tr("Hint.Target"), sheet && tr("Hint.Sheet"), menu && tr("Hint.Menu"), move && tr("Hint.Move")].filter(Boolean).join(" · ");

/** A row's tooltip and its name for a screen reader. Foundry reads tooltips as HTML, hence escaped twice. */
export const rowTitle = (title, hint, html = esc(title)) => `data-tooltip="${esc(`${html}<br><small>${esc(hint)}</small>`)}" aria-label="${esc(title)}"`;

/**
 * Wire the rows in `root`, after its keyboard. `creatureOf(row)`: { token, actor, combatant } or null. `menu(row)`
 * opens a menu for a right-click and says whether it did. Returns { redrawn }, to call after each redraw.
 */
export function attachRows(root, creatureOf, { menu = null } = {}) {
  let lit = null;
  const dim = (event) => {
    if (lit && !lit.destroyed) lit._onHoverOut(event);
    lit = null;
  };
  const light = (row, event) => {
    const token = row ? creatureOf(row)?.token ?? null : null;
    if (token === lit) return;
    dim(event);
    if (!token || token.visible === false || !canvas.ready) return;
    lit = token;
    token._onHoverIn(event, { hoverOutOthers: true });
  };
  const rowAt = (event) => event.target.closest(ROW);
  root.addEventListener("pointerover", (event) => light(rowAt(event), event));
  root.addEventListener("pointerleave", dim);
  root.addEventListener("focusin", (event) => {
    if (usingKeyboard()) light(rowAt(event), event);
  });
  root.addEventListener("focusout", dim);
  root.addEventListener("click", (event) => {
    const row = rowAt(event);
    if (!row || event.target.closest(CONTROL)) return;
    const creature = creatureOf(row);
    if (!creature?.actor) return;
    if (event.shiftKey) aimAt(creature.token, event);
    else pickCreature(creature, row);
  });
  root.addEventListener("dblclick", (event) => {
    const row = rowAt(event);
    if (!row || event.shiftKey || event.target.closest(CONTROL)) return;
    const actor = creatureOf(row)?.actor;
    if (actor?.isOwner) actor.sheet.render(true);
  });
  root.addEventListener("contextmenu", (event) => {
    const row = rowAt(event);
    if (!row) return;
    event.preventDefault();
    if (!menu?.(row)) aimAt(creatureOf(row)?.token, event);
  });
  // With the mouse the arrows stay Foundry's: they move the token.
  root.addEventListener("keydown", (event) => {
    const step = STEPS[event.key];
    const rows = step && usingKeyboard() ? [...root.querySelectorAll(ROW)] : [];
    const at = rows.indexOf(event.target);
    if (at < 0) return;
    event.preventDefault();
    event.stopPropagation();
    rows[at + step]?.focus();
  });
  return {
    redrawn() {
      if (lit && ![...root.querySelectorAll(ROW)].some((row) => creatureOf(row)?.token === lit)) dim(new PointerEvent("pointerout"));
    },
  };
}
