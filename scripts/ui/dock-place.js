// Where the dock sits: its handle moves it, the top edge of an open drawer resizes that drawer, and both are
// remembered in this browser. Double-click either to put it back.
import { MODULE_ID } from "../constants.js";

const MOVE = `${MODULE_ID}.dockMove`;
const HEIGHT = `${MODULE_ID}.drawerHeight`;
const FOLDED = `${MODULE_ID}.dockFolded`;
const MIN_DRAWER = 90;
const MIN_ABOVE = 120;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable; it lasts until reload
  }
}

export const readFolded = () => read(FOLDED) === true;
export const saveFolded = (folded) => save(FOLDED, folded ? true : null);

/**
 * Whether the dock is down to one line: folded by hand, or by itself while others act. Opening it then lasts
 * until the next turn. `now` is asked on every redraw; `toggle` says whether the change is one to remember.
 */
export function createFold(folded) {
  let waiting = false;
  let opened = false;
  return {
    get folded() { return folded; },
    now(moment, { auto = false, busy = false } = {}) {
      waiting = auto && moment === "wait" && !folded;
      if (moment !== "wait") opened = false;
      return folded || (waiting && !opened && !busy);
    },
    toggle() {
      if (waiting) {
        opened = !opened;
        return false;
      }
      folded = !folded;
      return true;
    },
  };
}

/** Keep a moved dock on screen. `home` is where it sits unmoved. A dock bigger than the screen stays put. */
export function clampMove({ x, y }, home, view) {
  const within = (value, low, high) => (low > high ? 0 : Math.max(low, Math.min(high, value)));
  return {
    x: Math.round(within(x, -home.left, view.width - home.left - home.width)) || 0,
    y: Math.round(within(y, -home.top, view.height - home.top - home.height)) || 0,
  };
}

/** Wire the handle and the drawer's edge. Returns { apply }, to run after every redraw. `onChange`: while dragging. */
export function attachPlace(root, onChange = () => {}) {
  let move = read(MOVE) ?? { x: 0, y: 0 };
  let height = Number(read(HEIGHT)) || null;
  let applied = { x: 0, y: 0 };
  let drag = null;

  const put = (wanted) => {
    const box = root.querySelector(".docker-wrap")?.getBoundingClientRect();
    if (!box?.width) return;
    const home = { left: box.left - applied.x, top: box.top - applied.y, width: box.width, height: box.height };
    applied = clampMove(wanted, home, { width: window.innerWidth, height: window.innerHeight });
    root.style.setProperty("--docker-move-x", `${applied.x}px`);
    root.style.setProperty("--docker-move-y", `${applied.y}px`);
  };
  const size = () => {
    const pane = root.querySelector(".docker-pane");
    if (!pane) return;
    // Only as tall as what is in it; the height you drag it to is the most it takes.
    if (height) pane.style.maxHeight = `${Math.max(MIN_DRAWER, Math.min(window.innerHeight - MIN_ABOVE, height))}px`;
    else pane.style.removeProperty("max-height");
  };
  const apply = () => {
    size();
    put(move);
  };

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const grip = event.target.closest?.(".docker-grip");
    const edge = event.target.closest?.(".docker-resize");
    if (!grip && !edge) return;
    event.preventDefault();
    drag = grip ? { kind: "move", x: event.clientX - applied.x, y: event.clientY - applied.y }
      : { kind: "height", y: event.clientY, height: root.querySelector(".docker-pane")?.offsetHeight ?? 0, scale: Number(root.querySelector(".docker-wrap")?.style.getPropertyValue("--docker-scale")) || 1 };
  });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (drag.kind === "move") {
      put({ x: event.clientX - drag.x, y: event.clientY - drag.y });
      move = applied;
    } else {
      height = Math.round(drag.height + (drag.y - event.clientY) / drag.scale);
      size();
    }
    onChange();
  });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    if (drag.kind === "move") save(MOVE, move);
    else save(HEIGHT, height);
    drag = null;
  });
  root.addEventListener("dblclick", (event) => {
    if (event.target.closest?.(".docker-grip")) {
      move = { x: 0, y: 0 };
      save(MOVE, null);
    } else if (event.target.closest?.(".docker-resize")) {
      height = null;
      save(HEIGHT, null);
    } else return;
    apply();
    onChange();
  });
  window.addEventListener("resize", apply);
  return { apply };
}
