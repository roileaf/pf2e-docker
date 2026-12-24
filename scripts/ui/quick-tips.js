/** How long the pointer rests on a Docker control before its tooltip opens. Foundry waits 500 ms. */
export const QUICK_TIP_MS = 80;

// Not the page's body: it carries Docker's theme, and would make every tooltip in Foundry one of Docker's.
const DOCKER = "[class*='docker-']:not(body)";
export const isDockerTip = (element) => Boolean(element?.matches?.("[data-tooltip]") && element.closest(DOCKER));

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
  return { cssClass: "docker-tip", ...(html ? { html } : {}) };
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
    pending = element;
    timer = timers.setTimeout(() => {
      const target = pending;
      timer = null;
      pending = null;
      if (!target?.isConnected || tooltip.element === target) return;
      tooltip.clearPending?.();
      tooltip.activate(target, lookOf(target));
    }, delay);
  }, { capture: true, passive: true });
  root.addEventListener("pointerleave", (event) => {
    if (event.target === pending) cancel();
  }, { capture: true, passive: true });
  // Pressed before it opened: it would cover the menu the press opens.
  root.addEventListener("pointerdown", cancel, { capture: true, passive: true });
}
