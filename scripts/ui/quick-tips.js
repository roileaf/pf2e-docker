/** How long the pointer rests on a Docker control before its tooltip opens. Foundry waits 500 ms. */
export const QUICK_TIP_MS = 80;

const isDockerTip = (element) => Boolean(element?.matches?.("[data-tooltip]") && element.closest("[class*='docker-']"));

/**
 * Opens tooltips on Docker's own controls after a short pause. Foundry's tooltip manager still does
 * the showing, moving and hiding; this only shortens its first wait. Listeners go on after Foundry's,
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
      tooltip.activate(target);
    }, delay);
  }, { capture: true, passive: true });
  root.addEventListener("pointerleave", (event) => {
    if (event.target === pending) cancel();
  }, { capture: true, passive: true });
  // Pressed before it opened: it would cover the menu the press opens.
  root.addEventListener("pointerdown", cancel, { capture: true, passive: true });
}
