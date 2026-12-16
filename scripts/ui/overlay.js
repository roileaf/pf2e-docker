// Base for the small frameless pieces around the canvas (initiative ribbon, party frames, clock, dice tray).
// A subclass sets DEFAULT_OPTIONS.id/classes/actions and implements build() returning HTML ("" hides it).
import { MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";

const REFRESH_DELAY = 50;
const HINT_DELAY = 150;

/**
 * After a redraw: close a hint whose button is gone. Foundry waits for the pointer to leave that very button, which
 * then never happens. Where the pointer is on its replacement, the browser says so first and the hint moves there.
 */
export function closeLostHints(ifGone = null) {
  setTimeout(() => {
    const tooltip = globalThis.game?.tooltip;
    if (tooltip?.element && !tooltip.element.isConnected) tooltip.deactivate();
    ifGone?.();
  }, HINT_DELAY);
}

export class Overlay extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID, "docker-overlay"],
    tag: "section",
    window: { frame: false, positioned: false },
  };

  refreshTimer = null;

  /** @returns {string|Promise<string>} */
  build() {
    return "";
  }

  /** Client setting that hides this piece for one player, if any. */
  static SHOW = null;

  /** Whether the overlay gets a corner grip that scales it (kept per browser). */
  static RESIZABLE = false;

  async _renderHTML() {
    const show = this.constructor.SHOW;
    if (show && !setting(show)) return "";
    return this.build();
  }

  /** Set by the overlays that list creatures: their keyboard (keys.js) and their rows (rows.js). */
  keys = null;
  rows = null;

  /** Most redraws change nothing: those leave the page alone. */
  _replaceHTML(result, content) {
    if (result !== this.shown?.html || content !== this.shown.content) {
      this.shown = { html: result, content };
      this.replace(result, content);
    }
    this.rows?.redrawn();
  }

  /** Puts new contents in. */
  replace(result, content) {
    const held = this.keys?.held();
    content.innerHTML = result;
    content.hidden = !result;
    closeLostHints();
    if (result && this.constructor.RESIZABLE) content.append(resizeGrip());
    this.keys?.mark();
    this.keys?.restore(held);
  }

  /** Bring the keyboard in; false when there is nothing to reach. */
  focusKeys() {
    return Boolean(this.rendered && !this.element.hidden && this.keys?.enter());
  }

  scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => void this.render({ force: true }), REFRESH_DELAY);
  }

  _onClose(options) {
    super._onClose(options);
    clearTimeout(this.refreshTimer);
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.spot = makeDraggable(this.element, this);
    if (this.constructor.RESIZABLE) this.size = makeScalable(this.element);
  }
}

const SCALE_MIN = 0.6;
const SCALE_MAX = 2.2;
const scaleKey = (id) => `${MODULE_ID}.scale.${id}`;

function resizeGrip() {
  const grip = document.createElement("i");
  grip.className = "docker-scale-grip fa-solid fa-up-right-and-down-left-from-center";
  return grip;
}

/**
 * Drag the corner grip to make an overlay bigger or smaller; double-click the grip to reset. The size is
 * kept per browser, like the position.
 */
export function makeScalable(element) {
  const key = scaleKey(element.id);
  // --docker-zoom lets a moved overlay keep its place: see makeDraggable.
  const apply = (scale) => {
    for (const property of ["zoom", "--docker-zoom"]) {
      if (!scale || scale === 1) element.style.removeProperty(property);
      else element.style.setProperty(property, String(scale));
    }
  };
  const read = () => {
    try {
      return Number(localStorage.getItem(key)) || 1;
    } catch {
      return 1;
    }
  };
  const save = (scale) => {
    try {
      if (scale === 1) localStorage.removeItem(key);
      else localStorage.setItem(key, String(scale));
    } catch {
      // storage unavailable; the size lasts until reload
    }
  };
  apply(read());
  let drag = null;
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.target.closest(".docker-scale-grip")) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = element.getBoundingClientRect();
    drag = { x: event.clientX, width: rect.width, scale: read() };
  }, { capture: true });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, drag.scale * (1 + (event.clientX - drag.x) / drag.width)));
    drag.current = Math.round(scale * 100) / 100;
    apply(drag.current);
  });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    if (drag.current) save(drag.current);
    drag = null;
  });
  element.addEventListener("dblclick", (event) => {
    if (!event.target.closest(".docker-scale-grip")) return;
    event.stopPropagation();
    save(1);
    apply(1);
  }, { capture: true });
  return { reapply: () => apply(read()) };
}

const DRAG_THRESHOLD = 5;
const INTERACTIVE = "button, input, a, li, [data-action]:not(.docker-clock), [data-combatant], [data-actor]";
const storeKey = (id) => `${MODULE_ID}.position.${id}`;

/**
 * Drag an overlay by any part that isn't a control (Alt-drag works anywhere, controls included). The spot is
 * kept per browser; double-click with Alt puts it back. `owner` may have onLift(), onDragOver(event) and
 * onDrop(event), which is true when the drop puts it somewhere that is no spot on the screen; `handle`, a selector:
 * then only that part moves it (Alt-drag too); and `locked()`, true while it must stay put. An owner that grows
 * (`grows`, or its class's GROWS) hangs from its bottom edge when put in the lower half of the screen, so it grows
 * upward, and has the class docker-from-bottom: `{ x, b }` is then stored, b being the room below it.
 */
export function makeDraggable(element, owner = {}) {
  const key = storeKey(element.id);
  const grows = Boolean(owner.grows ?? owner.constructor?.GROWS);
  const flip = (low) => element.classList?.toggle?.("docker-from-bottom", grows && low);
  // The spot it was put at; a small window only shows it nearer.
  let spot = null;
  const apply = (pos, moving = false) => {
    spot = pos;
    if (!pos) {
      flip(false);
      element.style.removeProperty("left");
      element.style.removeProperty("top");
      element.style.removeProperty("right");
      element.style.removeProperty("bottom");
      element.style.removeProperty("transform");
      return;
    }
    // All of it on screen; while it has nothing to show, at least a corner.
    const { width = 0, height = 0 } = element.getBoundingClientRect();
    const x = Math.max(0, Math.min(window.innerWidth - Math.max(40, width), pos.x));
    // The element's own zoom multiplies its left and top too.
    const at = (length) => `calc(${length}px / var(--docker-zoom, 1))`;
    if (grows && Number.isFinite(pos.b)) {
      const b = Math.max(0, Math.min(window.innerHeight - Math.max(30, height), pos.b));
      flip(true);
      Object.assign(element.style, { left: at(x), bottom: at(b), right: "auto", top: "auto", transform: "none" });
      return;
    }
    const y = Math.max(0, Math.min(window.innerHeight - Math.max(30, height), pos.y));
    // Being dragged, it shows how it will read where it is dropped.
    flip(moving && y + height / 2 > window.innerHeight / 2);
    Object.assign(element.style, { left: at(x), top: at(y), right: "auto", bottom: "auto", transform: "none" });
  };
  try {
    apply(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    // no stored spot
  }
  window.addEventListener("resize", () => spot && !owner.pinned && apply(spot));

  let drag = null;
  let moved = false;
  element.addEventListener("pointerdown", (event) => {
    if (owner.pinned || owner.locked?.() || event.button !== 0) return;
    const grabbed = owner.grabs ? owner.grabs(event.target) : owner.handle ? event.target.closest(owner.handle) : !event.target.closest(INTERACTIVE);
    if (!event.altKey && !grabbed) return;
    const rect = element.getBoundingClientRect();
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, x: event.clientX, y: event.clientY, width: rect.width };
    moved = false;
  });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (!moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_THRESHOLD) return;
    if (!moved && owner.onLift) {
      owner.onLift();
      // It may have another width now: hold it at the same part.
      drag.dx *= element.getBoundingClientRect().width / drag.width;
    }
    moved = true;
    owner.onDragOver?.(event);
    element.classList.add("docker-moving");
    apply({ x: event.clientX - drag.dx, y: event.clientY - drag.dy }, true);
  });
  const forget = () => {
    try {
      localStorage.removeItem(key);
    } catch {
      // nothing stored
    }
    apply(null);
  };
  window.addEventListener("pointerup", (event) => {
    if (!drag) return;
    drag = null;
    element.classList.remove("docker-moving");
    if (!moved) return;
    if (owner.onDrop?.(event)) {
      forget();
      return;
    }
    const rect = element.getBoundingClientRect();
    const low = grows && rect.top + rect.height / 2 > window.innerHeight / 2;
    spot = low ? { x: Math.round(rect.left), b: Math.round(window.innerHeight - (rect.bottom ?? rect.top + rect.height)) } : { x: Math.round(rect.left), y: Math.round(rect.top) };
    apply(spot);
    try {
      localStorage.setItem(key, JSON.stringify(spot));
    } catch {
      // storage unavailable; the spot lasts until reload
    }
  });
  // A picture in a row would start the browser's own drag and end the move.
  element.addEventListener("dragstart", (event) => {
    if (drag) event.preventDefault();
  });
  // A drag that ends on a control must not also click it.
  element.addEventListener("click", (event) => {
    if (!moved) return;
    moved = false;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, { capture: true });
  element.addEventListener("dblclick", (event) => {
    if (event.altKey && !owner.pinned) forget();
  });
  // Back to its own spot, after being pinned somewhere else.
  return { reapply: () => apply(spot) };
}

/**
 * Whether this user can see a token, or should: their own creature's token counts unless the GM hid it, even when
 * another module (vision, hiding) draws it hidden from them.
 */
export const seenBy = (token) => token.visible !== false || Boolean(token.actor?.isOwner && !token.document?.hidden);

/** The token on the current scene for an actor: a controlled one first, else any this user can see. */
export function tokenFor(actor) {
  if (!actor || !globalThis.canvas?.tokens) return null;
  return canvas.tokens.controlled.find((token) => token.actor === actor)
    ?? canvas.tokens.placeables.find((token) => token.actor === actor && seenBy(token))
    ?? null;
}

/** What this user targets and still sees, apart from `from`: the creature that is acting. */
export const seenTargets = (from) => [...(game.user?.targets ?? [])].filter((token) => token !== from && token.actor && token.visible !== false);

/** Pan to a token, and select it when this user owns it. */
export async function focusToken(token) {
  if (!token) return;
  if (token.actor?.isOwner) token.control({ releaseOthers: true });
  await panTo(token);
}

export const panTo = (token) => canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 250 });

const EFFECT_ICON = 48;

/**
 * How far from the window's right edge something clears PF2e's effect icons, which run down the column beside the
 * sidebar; null without that column. The room is kept even with no icons: they follow the selected token, and
 * the clock would jump with every selection. `height`: the column's own, before Foundry scales its interface (its width can be 0).
 */
export function clearOfEffects(column, height, windowWidth) {
  if (!column) return null;
  const scale = column.height && height ? column.height / height : 1;
  return Math.round(windowWidth - column.right + EFFECT_ICON * scale + 10);
}

const BESIDE_GAP = 6;

/** How much room some boxes take together: the GM's strip can be wider than the frames under it. */
export function spanOf(boxes) {
  if (!boxes.length) return { width: 0, height: 0 };
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  return { width: Math.max(...boxes.map((b) => b.right)) - left, height: Math.max(...boxes.map((b) => b.bottom)) - top };
}

/**
 * Where the party frames go pinned to the dock, as { x, b } (b: the room below): left of it, bottoms level; with no
 * room there (`minLeft`: the scene controls' edge), right of it (`maxRight`: the sidebar's edge); with room on neither
 * side, on top of it, left edges level. Null without a dock.
 */
export function besideDock(dock, frames, view, minLeft = 0, maxRight = view.width) {
  if (!dock) return null;
  const x = dock.left - BESIDE_GAP - frames.width;
  if (x >= minLeft) return { x: Math.round(x), b: Math.round(view.height - dock.bottom) };
  // In the corner: to its right, while that leaves the sidebar clear.
  const right = dock.right + BESIDE_GAP;
  if (right + frames.width <= maxRight) return { x: Math.round(right), b: Math.round(view.height - dock.bottom) };
  return { x: Math.round(dock.left), b: Math.round(view.height - dock.top + BESIDE_GAP) };
}

/** Something at the edges of the screen moved or changed its size: what makes room for it looks again. */
export const layoutChanged = () => Hooks.callAll(`${MODULE_ID}.layout`);

const EDGE = 8;

/**
 * How far the dice tray moves up to clear the dock, when both want the bottom right corner. `tray`: its size and
 * its place from the window's right edge.
 */
export function trayLift(dock, tray, view) {
  if (!dock) return 0;
  const right = view.width - tray.right;
  const beside = dock.right <= right - tray.width || dock.left >= right;
  const above = dock.bottom <= view.height - EDGE - tray.height;
  if (beside || above) return 0;
  return Math.max(0, Math.round(Math.min(view.height - dock.top, view.height - tray.height - 2 * EDGE)));
}

/**
 * Keeps the overlays clear of Foundry's own UI, wherever it is on this table: below a camera strip at the
 * top, right of the scene controls, left of the sidebar. Sets CSS variables on <body> that the overlays use.
 */
export function trackLayout() {
  const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
  const update = () => {
    const left = rect("#ui-left");
    const controls = rect("#scene-controls");
    const sidebar = rect("#sidebar");
    const style = document.body.style;
    style.setProperty("--docker-top", `${Math.round(left?.top ?? 0)}px`);
    style.setProperty("--docker-left", `${Math.round((controls?.right ?? 60) + 8)}px`);
    // The scene list hangs down beside the controls; the party frames go right of it.
    const nav = document.getElementById("scene-navigation");
    const navRight = nav && nav.offsetParent !== null ? nav.getBoundingClientRect().right : 0;
    style.setProperty("--docker-party-left", `${Math.round(Math.max(controls?.right ?? 60, navRight) + 8)}px`);
    style.setProperty("--docker-right", `${Math.round(window.innerWidth - (sidebar?.left ?? window.innerWidth) + 12)}px`);
    const column = document.querySelector("#ui-right-column-1");
    const clockRight = clearOfEffects(column?.getBoundingClientRect(), column?.offsetHeight, window.innerWidth);
    if (clockRight !== null) style.setProperty("--docker-clock-right", `${clockRight}px`);
    layoutChanged();
  };
  update();
  const observer = new ResizeObserver(update);
  for (const selector of ["#ui-left", "#scene-controls", "#scene-navigation", "#sidebar", "#camera-views", "#ui-right-column-1"]) {
    const element = document.querySelector(selector);
    if (element) observer.observe(element);
  }
  window.addEventListener("resize", update);
  Hooks.on("collapseSidebar", () => setTimeout(update, 250));
  return update;
}
