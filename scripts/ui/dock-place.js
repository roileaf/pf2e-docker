// Where the dock sits and how big it is: its handle moves it, or with Shift makes it bigger or smaller, and the edges of
// an open drawer resize that drawer. Double-click does the same as a drag would, but puts it back. Right-click the handle
// to lock all of it, and once more to unlock.
import { MODULE_ID } from "../constants.js";
import { DOCK_SCALE } from "../settings.js";

const SPOT = `${MODULE_ID}.dockSpot`;
// What older versions saved: how far the dock was from its home, which moves with the window and the sidebar.
const OLD_MOVE = `${MODULE_ID}.dockMove`;
const CARDS = `${MODULE_ID}.cardsSpot`;
const CARDS_SCALE = `${MODULE_ID}.cardsScale`;
const HEIGHT = `${MODULE_ID}.drawerHeight`;
const WIDTH = `${MODULE_ID}.drawerWidth`;
const FOLDED = `${MODULE_ID}.dockFolded`;
const UNTRAINED = `${MODULE_ID}.showUntrained`;
const SKILL_PICK = `${MODULE_ID}.skillFilter`;
const SKILL_STRIP = `${MODULE_ID}.hideSkillStrip`;
const MIN_DRAWER = 90;
const MIN_ABOVE = 120;
const MIN_WIDE = 360;
const MIGRATE_DELAY = 1500;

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
export const readShowUntrained = () => read(UNTRAINED) === true;
export const saveShowUntrained = (show) => save(UNTRAINED, show ? true : null);
export const readSkillPick = () => read(SKILL_PICK);
export const saveSkillPick = (pick) => save(SKILL_PICK, pick);
export const readHideSkillStrip = () => read(SKILL_STRIP) === true;
export const saveHideSkillStrip = (hide) => save(SKILL_STRIP, hide ? true : null);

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
    /** Unfolds it, also while it folds by itself between turns. True when the user's own choice changed. */
    open() {
      const was = folded;
      opened = true;
      folded = false;
      return was;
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

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * Where a moved dock is, to find it again in another window: how far it is from the side and from the top or bottom
 * of the window nearest it. Its home, the middle of the map, moves with the window and the sidebar; this doesn't.
 */
export function spotOf(box, view) {
  const left = box.left;
  const right = view.width - box.right;
  const top = box.top;
  const bottom = view.height - box.bottom;
  const gap = (value) => Math.max(0, Math.round(value));
  return {
    ...(left <= right ? { h: "left", x: gap(left) } : { h: "right", x: gap(right) }),
    ...(top < bottom ? { v: "top", y: gap(top) } : { v: "bottom", y: gap(bottom) }),
  };
}

/** How far to move the dock from its home to put it back at `spot`, as near as this screen allows. */
export function moveFor(spot, home, view) {
  const left = spot.h === "right" ? view.width - spot.x - home.width : spot.x;
  const top = spot.v === "top" ? spot.y : view.height - spot.y - home.height;
  return clampMove({ x: left - home.left, y: top - home.top }, home, view);
}

const isSpot = (spot) => ["left", "right"].includes(spot?.h) && ["top", "bottom"].includes(spot?.v) && Number.isFinite(spot.x) && Number.isFinite(spot.y);

/** Where the cards were dragged to (ui/cards-place.js), or null. */
export function readCardsSpot() {
  const spot = read(CARDS);
  return isSpot(spot) ? spot : null;
}
export const saveCardsSpot = (spot) => save(CARDS, spot);
/** Their size, 1 being the normal one. */
export const readCardsScale = () => clamp(Number(read(CARDS_SCALE)) || 1, DOCK_SCALE.min, DOCK_SCALE.max);
export const saveCardsScale = (scale) => save(CARDS_SCALE, scale === 1 ? null : scale);

/** The dock's size once its handle was dragged `dx` pixels. It grows from its middle, so each side gets half. */
export function zoomed(scale, dx, width) {
  const { min, max, step } = DOCK_SCALE;
  return Number(clamp(Math.round((scale * (1 + (2 * dx) / width)) / step) * step, min, max).toFixed(2));
}

/** What dragging an edge ("n", "e", "w") or a corner ("ne", "nw") makes of a drawer, in the dock's own pixels. */
export function stretch(start, edge, dx, dy, scale) {
  const out = edge.endsWith("e") ? dx : edge.endsWith("w") ? -dx : null;
  return {
    // It stays over the middle of the dock: the other side moves too.
    ...(out === null ? {} : { width: Math.round(start.width + (2 * out) / scale) }),
    ...(edge.startsWith("n") ? { height: Math.round(start.height - dy / scale) } : {}),
  };
}

/**
 * A drawer's width and how far it stands from the dock's left side, in the dock's own pixels. Over the middle of the
 * dock where it can, within `room`: what Foundry's controls and sidebar leave free, and wherever the dock itself is.
 */
export function panelSpan(wanted, dock, room, scale) {
  const low = Math.min(room.left, dock.left);
  const high = Math.max(room.right, dock.right);
  const width = Math.min(Math.max(MIN_WIDE, wanted) * scale, high - low);
  const left = clamp((dock.left + dock.right - width) / 2, low, high - width);
  return { width: Math.round(width / scale), shift: Math.round((left - dock.left) / scale) };
}

/** The part of the screen the dock covers, with its open drawer; null while it shows nothing. */
export function dockArea(root) {
  const boxes = [...root.querySelectorAll(".docker-wrap, .docker-drawer")].map((element) => element.getBoundingClientRect()).filter((box) => box.width);
  if (!boxes.length) return null;
  const [left, top] = ["left", "top"].map((side) => Math.min(...boxes.map((box) => box[side])));
  const [right, bottom] = ["right", "bottom"].map((side) => Math.max(...boxes.map((box) => box[side])));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/**
 * Wire the dock's handles. Returns { apply }, to run after every redraw. `onChange`: while dragging. `onScale`: keeps
 * the size that was dragged to. `locked()`: whether all of it has to stay as it is; `onLock`: changes that.
 */
export function attachPlace(root, { onChange = () => {}, onScale = () => {}, locked = () => false, onLock = () => {}, signal } = {}) {
  let spot = isSpot(read(SPOT)) ? read(SPOT) : null;
  let oldMove = spot ? null : read(OLD_MOVE);
  let migrating = null;
  let height = Number(read(HEIGHT)) || null;
  let width = Number(read(WIDTH)) || null;
  let applied = { x: 0, y: 0 };
  let drag = null;

  const part = (name) => root.querySelector(`.docker-${name}`);
  const scaleNow = () => Number(part("wrap")?.style.getPropertyValue("--docker-scale")) || 1;
  const zoom = (scale) => {
    for (const element of [root, part("wrap")]) element?.style.setProperty("--docker-scale", String(scale));
  };
  const view = () => ({ width: window.innerWidth, height: window.innerHeight });
  /** Where the dock would sit unmoved, on this screen and with what is in it now; null while it shows nothing. */
  const home = () => {
    const box = part("wrap")?.getBoundingClientRect();
    if (!box?.width) return null;
    return { left: box.left - applied.x, top: box.top - applied.y, width: box.width, height: box.height };
  };
  const put = (wanted, from = home()) => {
    if (!from) return;
    applied = clampMove(wanted, from, view());
    root.style.setProperty("--docker-move-x", `${applied.x}px`);
    root.style.setProperty("--docker-move-y", `${applied.y}px`);
  };
  /** Back where it was left. Clamped to this screen only: the spot that was saved stays for a bigger one. */
  const settle = () => {
    const from = home();
    if (!from) return;
    if (oldMove) {
      // Saved by an older version: shown as it was, then kept where it shows by the window's edges. Once Foundry's
      // controls and sidebar have their size: until then its home, and so where it shows, isn't final.
      put({ x: Number(oldMove.x) || 0, y: Number(oldMove.y) || 0 }, from);
      migrating ??= setTimeout(() => {
        migrating = null;
        const now = home();
        if (!oldMove || !now || drag) return;
        put(oldMove, now);
        oldMove = null;
        save(OLD_MOVE, null);
        if (applied.x || applied.y) save(SPOT, spot = spotOf(shifted(now), view()));
      }, MIGRATE_DELAY);
      return;
    }
    put(spot ? moveFor(spot, from, view()) : { x: 0, y: 0 }, from);
  };
  const shifted = (from) => ({ left: from.left + applied.x, top: from.top + applied.y, right: from.left + applied.x + from.width, bottom: from.top + applied.y + from.height });
  const tall = () => {
    const pane = part("pane");
    if (!pane) return;
    // Only as tall as what is in it; the height you drag it to is the most it takes.
    if (height) pane.style.maxHeight = `${Math.max(MIN_DRAWER, Math.min(window.innerHeight - MIN_ABOVE, height))}px`;
    else pane.style.removeProperty("max-height");
  };
  /** Returns the width it got. */
  const wide = () => {
    const drawer = part("drawer");
    if (!drawer) return null;
    if (!width) {
      for (const property of ["width", "margin-left"]) drawer.style.removeProperty(property);
      return null;
    }
    const taken = (side, fallback) => Number.parseFloat(document.body.style.getPropertyValue(`--docker-${side}`)) || fallback;
    const room = { left: taken("left", 72), right: window.innerWidth - taken("right", 320) };
    const span = panelSpan(width, part("wrap").getBoundingClientRect(), room, scaleNow());
    drawer.style.width = `${span.width}px`;
    drawer.style.marginLeft = `${span.shift}px`;
    return span.width;
  };
  const apply = () => {
    // A redraw while the grip is held brings back the size from before.
    if (drag?.kind === "scale") zoom(drag.now);
    tall();
    // While dragged, it stays under the pointer.
    if (drag?.kind !== "move") settle();
    wide();
  };

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || locked()) return;
    const at = (name) => event.target.closest?.(`.docker-${name}`);
    const edge = at("resize");
    const from = { x: event.clientX, y: event.clientY, scale: scaleNow() };
    if (at("grip")) game.tooltip?.deactivate();
    if (at("grip") && !event.shiftKey) drag = { kind: "move", x: event.clientX - applied.x, y: event.clientY - applied.y };
    else if (at("grip")) drag = { kind: "scale", ...from, now: from.scale, width: part("wrap").getBoundingClientRect().width };
    else if (edge) drag = { kind: "size", ...from, edge: edge.dataset.edge, start: { width: part("drawer")?.offsetWidth ?? 0, height: part("pane")?.offsetHeight ?? 0 } };
    else return;
    event.preventDefault();
  });
  // Window listeners end with the dock (signal): a closed and reopened dock attaches again.
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (drag.kind === "move") {
      drag.moved = true;
      put({ x: event.clientX - drag.x, y: event.clientY - drag.y });
      wide();
    } else if (drag.kind === "scale") {
      drag.now = zoomed(drag.scale, event.clientX - drag.x, drag.width);
      apply();
    } else {
      const next = stretch(drag.start, drag.edge, event.clientX - drag.x, event.clientY - drag.y, drag.scale);
      if (next.height) height = next.height;
      if (next.width !== undefined) {
        width = Math.max(1, next.width);
        width = wide() ?? width;
      }
      tall();
    }
    onChange();
  }, { signal });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    const done = drag;
    drag = null;
    if (done.kind === "move") {
      if (done.moved) oldMove = null;
      // A click on the handle saves nothing: a dock kept on a small screen keeps its spot for a bigger one.
      const from = done.moved ? home() : null;
      // Where it was let go, on this screen; its spot comes back in any other.
      if (from) save(SPOT, spot = applied.x || applied.y ? spotOf(shifted(from), view()) : null);
    } else if (done.kind === "scale") {
      if (done.now !== done.scale) onScale(done.now);
    } else {
      save(HEIGHT, height);
      save(WIDTH, width);
    }
  }, { signal });
  root.addEventListener("contextmenu", (event) => {
    if (!event.target.closest?.(".docker-grip")) return;
    game.tooltip?.deactivate();
    event.preventDefault();
    event.stopPropagation();
    drag = null;
    onLock(!locked());
  });
  root.addEventListener("dblclick", (event) => {
    if (locked()) return;
    const at = (name) => event.target.closest?.(`.docker-${name}`);
    const edge = at("resize")?.dataset.edge;
    if (at("grip") && !event.shiftKey) {
      spot = null;
      save(SPOT, null);
      oldMove = null;
      save(OLD_MOVE, null);
    } else if (at("grip")) {
      zoom(1);
      onScale(1);
    } else if (edge) {
      if (edge.startsWith("n")) save(HEIGHT, height = null);
      if (edge !== "n") save(WIDTH, width = null);
    } else return;
    apply();
    onChange();
  });
  window.addEventListener("resize", apply, { signal });
  return { apply };
}
