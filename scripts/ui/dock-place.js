// Where the dock sits and how big it is: its handle moves it, the grip beside the handle zooms it, the edges and top
// corners of an open drawer resize that drawer. All are remembered. Double-click any of them to put it back.
import { MODULE_ID } from "../constants.js";
import { DOCK_SCALE } from "../settings.js";

const MOVE = `${MODULE_ID}.dockMove`;
const HEIGHT = `${MODULE_ID}.drawerHeight`;
const WIDTH = `${MODULE_ID}.drawerWidth`;
const FOLDED = `${MODULE_ID}.dockFolded`;
const MIN_DRAWER = 90;
const MIN_ABOVE = 120;
const MIN_DRAWER_W = 320;

/**
 * What each drawer handle drags: `x` widens (the drawer is centred, so both sides move), `y` grows it upward.
 * -1 is the left edge, where dragging out is dragging left.
 */
export const EDGES = Object.freeze({
  n: { x: 0, y: 1 }, e: { x: 1, y: 0 }, w: { x: -1, y: 0 }, ne: { x: 1, y: 1 }, nw: { x: -1, y: 1 },
});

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

export const clampDrawerHeight = (height, view) => Math.max(MIN_DRAWER, Math.min(view.height - MIN_ABOVE, height));
export const clampDrawerWidth = (width, available) => Math.round(Math.max(Math.min(MIN_DRAWER_W, available), Math.min(available, width)));

/**
 * The size after dragging `edge` by (dx, dy) screen pixels from `start`. Only the axes the edge controls come
 * back; the rest stay as they were. `scale` is the dock's zoom.
 */
export function resized(start, edge, dx, dy, scale = 1) {
  const e = EDGES[edge];
  return {
    ...(e.x ? { width: Math.round(start.width + (2 * dx * e.x) / scale) } : {}),
    ...(e.y ? { height: Math.round(start.height - (dy * e.y) / scale) } : {}),
  };
}

/**
 * The dock's zoom after dragging its grip `dx` pixels right from `scale`, when the dock was `width` pixels wide. It
 * grows from its bottom centre, so a side moves half as far as the width grows. Snaps to the setting's steps.
 */
export function rescaled(scale, dx, width) {
  const { min, max, step } = DOCK_SCALE;
  const next = Math.min(max, Math.max(min, scale * (1 + (2 * dx) / Math.max(1, width))));
  return Number((Math.round(next / step) * step).toFixed(2));
}

/**
 * Wire the handle, the zoom grip and the drawer's edges. Returns { apply }, to run after every redraw. `onScale`
 * keeps a zoom the user dragged to.
 */
export function attachPlace(root, { onScale } = {}) {
  let move = read(MOVE) ?? { x: 0, y: 0 };
  let height = Number(read(HEIGHT)) || null;
  let width = Number(read(WIDTH)) || null;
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
  const scaleOf = () => Number(root.querySelector(".docker-wrap")?.style.getPropertyValue("--docker-scale")) || 1;
  const zoom = (scale) => {
    root.style.setProperty("--docker-scale", String(scale));
    root.querySelector(".docker-wrap")?.style.setProperty("--docker-scale", String(scale));
  };
  const size = () => {
    const pane = root.querySelector(".docker-pane");
    if (!pane) return;
    if (height) pane.style.height = `${clampDrawerHeight(height, { height: window.innerHeight })}px`;
    else pane.style.removeProperty("height");
    if (width) root.style.setProperty("--docker-drawer-w", `${clampDrawerWidth(width, window.innerWidth / scaleOf())}px`);
    else root.style.removeProperty("--docker-drawer-w");
  };
  const apply = () => {
    // A redraw mid-drag brings back the saved zoom; the one being dragged to wins.
    if (drag?.kind === "scale") zoom(drag.current);
    size();
    put(move);
  };

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const grip = event.target.closest?.(".docker-grip");
    const edge = event.target.closest?.(".docker-resize");
    const zoomer = event.target.closest?.(".docker-zoom");
    if (!grip && !edge && !zoomer) return;
    event.preventDefault();
    if (zoomer) {
      const scale = scaleOf();
      drag = { kind: "scale", x: event.clientX, width: root.querySelector(".docker-wrap")?.getBoundingClientRect().width ?? 0, scale, current: scale };
      return;
    }
    const drawer = root.querySelector(".docker-drawer");
    drag = grip ? { kind: "move", x: event.clientX - applied.x, y: event.clientY - applied.y }
      : { kind: "resize", edge: edge.dataset.edge, x: event.clientX, y: event.clientY, start: { width: drawer?.offsetWidth ?? 0, height: root.querySelector(".docker-pane")?.offsetHeight ?? 0 }, scale: scaleOf() };
  });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (drag.kind === "move") {
      put({ x: event.clientX - drag.x, y: event.clientY - drag.y });
      move = applied;
    } else if (drag.kind === "scale") {
      drag.current = rescaled(drag.scale, event.clientX - drag.x, drag.width);
      zoom(drag.current);
      put(move);
    } else if (EDGES[drag.edge]) {
      const next = resized(drag.start, drag.edge, event.clientX - drag.x, event.clientY - drag.y, drag.scale);
      height = next.height ?? height;
      width = next.width ?? width;
      size();
      // What the stylesheet allows is what counts, so dragging back out of its limit starts at once.
      const shown = root.querySelector(".docker-drawer")?.offsetWidth;
      if (next.width !== undefined && shown) width = Math.min(clampDrawerWidth(width, window.innerWidth / drag.scale), shown);
    }
  });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    if (drag.kind === "move") save(MOVE, move);
    else if (drag.kind === "scale") {
      if (drag.current !== drag.scale) onScale?.(drag.current);
    } else {
      save(HEIGHT, height);
      save(WIDTH, width);
    }
    drag = null;
  });
  root.addEventListener("dblclick", (event) => {
    if (event.target.closest?.(".docker-grip")) {
      move = { x: 0, y: 0 };
      save(MOVE, null);
    } else if (event.target.closest?.(".docker-zoom")) {
      zoom(1);
      onScale?.(1);
    } else if (event.target.closest?.(".docker-resize")) {
      const edge = EDGES[event.target.closest(".docker-resize").dataset.edge];
      if (edge?.y) {
        height = null;
        save(HEIGHT, null);
      }
      if (edge?.x) {
        width = null;
        save(WIDTH, null);
      }
    } else return;
    apply();
  });
  window.addEventListener("resize", apply);
  return { apply };
}
