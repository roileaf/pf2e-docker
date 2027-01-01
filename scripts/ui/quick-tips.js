/** How long the pointer rests on a Docker control before its tooltip opens. Foundry waits 500 ms. */
export const QUICK_TIP_MS = 80;
/** And on one that is there to be dragged (data-tip-slow): its tooltip is only for who wonders what it does. */
export const SLOW_TIP_MS = 900;

// Not the page's body: it carries Docker's theme, and would make every tooltip in Foundry one of Docker's.
const DOCKER = "[class*='docker-']:not(body)";
// The Recall Knowledge card gives its tooltips as plain text.
const TIPS = "[data-tooltip], [data-tooltip-text]";
export const isDockerTip = (element) => Boolean(element?.matches?.(TIPS) && element.closest(DOCKER));

const TITLE_MAX = 60;

/** How a tooltip of plain lines is shown: the first is its title, the others are smaller. Null for one line. */
export function tipCard(text) {
  const [first, ...rest] = String(text ?? "").split("<br>");
  if (!rest.length) return null;
  return `<div class="${first.length > TITLE_MAX ? "docker-tip-line" : "docker-tip-title"}">${first}</div>${rest.map((line) => `<div class="docker-tip-line">${line}</div>`).join("")}`;
}

/** Docker's look for a tooltip, unless it has one of its own (data-tooltip-class). */
function lookOf(element) {
  if (element.closest("[data-tooltip-class]")) return {};
  const html = tipCard(element.dataset?.tooltip);
  const high = element.dataset?.tipSlow !== undefined ? " docker-tip-high" : "";
  return { cssClass: `docker-tip${high}`, ...(html ? { html } : {}) };
}

/**
 * Where a tooltip that covers its own control goes instead: "UP", "DOWN", "RIGHT" or "LEFT", the first side with room.
 * Null when it covers nothing, or fits nowhere. `tip` and `control`: { left, top, right, bottom }.
 */
export function clearSide(tip, control, { width, height, pad = 5 }) {
  const covers = tip.left < control.right && tip.right > control.left && tip.top < control.bottom && tip.bottom > control.top;
  if (!covers) return null;
  const wide = tip.right - tip.left + 2 * pad;
  const tall = tip.bottom - tip.top + 2 * pad;
  if (control.top >= tall) return "UP";
  if (height - control.bottom >= tall) return "DOWN";
  if (width - control.right >= wide) return "RIGHT";
  return control.left >= wide ? "LEFT" : null;
}

/**
 * Moves the open tooltip off its control. Foundry opens it below when the tooltip alone would fit there, not counting
 * the control's own height, and then pushes it back up over the control to keep it on the screen.
 */
export function keepClear(tooltip) {
  const { element, tooltip: node } = tooltip;
  if (!node?.getBoundingClientRect || !element?.getBoundingClientRect) return;
  const { innerWidth: width, innerHeight: height } = element.ownerDocument.defaultView;
  const side = clearSide(node.getBoundingClientRect(), element.getBoundingClientRect(), { width, height, pad: tooltip.constructor.TOOLTIP_MARGIN_PX });
  if (side) tooltip._setAnchor?.(side);
}

/**
 * Opens tooltips on Docker's own controls after a short pause, in Docker's look. Foundry's tooltip manager still does
 * the showing, moving and hiding; this only shortens its first wait and dresses it. Listeners go on after Foundry's,
 * so its pending activation exists by the time it is dropped.
 */
export function quickTips(root, tooltip, { delay = QUICK_TIP_MS, timers = globalThis } = {}) {
  let pending = null;
  let timer = null;
  const cancel = () => {
    timers.clearTimeout(timer);
    timer = null;
    pending = null;
  };
  root.addEventListener("pointerenter", (event) => {
    const element = event.target;
    if (!isDockerTip(element)) return;
    cancel();
    const slow = element.dataset?.tipSlow !== undefined;
    if (slow) {
      // Foundry's own wait is shorter, and straight from another control there is none.
      tooltip.clearPending?.();
      if (tooltip.element === element) tooltip.deactivate();
    }
    // Moved here straight from another control: Foundry has it open already, in its own look.
    if (tooltip.element === element) {
      const look = lookOf(element);
      if (look.cssClass && tooltip.tooltip) tooltip.activate(element, look);
      return keepClear(tooltip);
    }
    pending = element;
    timer = timers.setTimeout(() => {
      const target = pending;
      timer = null;
      pending = null;
      if (!target?.isConnected || tooltip.element === target) return;
      tooltip.clearPending?.();
      tooltip.activate(target, lookOf(target));
      keepClear(tooltip);
    }, slow ? SLOW_TIP_MS : delay);
  }, { capture: true, passive: true });
  root.addEventListener("pointerleave", (event) => {
    if (event.target === pending) cancel();
  }, { capture: true, passive: true });
  // Pressed before it opened: it would cover the menu the press opens.
  root.addEventListener("pointerdown", cancel, { capture: true, passive: true });
}
