// Hold a tab, then drag it along the strip to put it elsewhere. A quick click still opens it; the new order is saved.

const HOLD_MS = 300;
const SLOP = 6;
const TAB = ":scope > button[data-key]:not(.docker-tab-out)";

/** `onDrop(keys)`: the shown tabs' keys in their new order, called once a drag ends with the order changed. */
export function attachTabDrag(root, { onDrop, signal } = {}) {
  root.addEventListener("pointerdown", (event) => {
    const tab = event.button === 0 ? event.target.closest?.(".docker-tabs > button[data-key]") : null;
    const nav = tab?.parentElement;
    if (!tab || tab.classList.contains("docker-tab-out")) return;
    const start = { x: event.clientX, y: event.clientY };
    const before = [...nav.querySelectorAll(TAB)].map((button) => button.dataset.key).join();
    let held = false;
    const timer = setTimeout(() => {
      held = true;
      tab.setPointerCapture?.(event.pointerId);
      nav.classList.add("docker-tabs-sorting");
      tab.classList.add("docker-tab-held");
    }, HOLD_MS);
    const move = (moved) => {
      if (!held) {
        if (Math.hypot(moved.clientX - start.x, moved.clientY - start.y) > SLOP) end();
        return;
      }
      moved.preventDefault();
      const others = [...nav.querySelectorAll(TAB)].filter((button) => button !== tab);
      const next = others.find((button) => {
        const box = button.getBoundingClientRect();
        return moved.clientX < box.left + box.width / 2;
      });
      const anchor = next ?? others.at(-1)?.nextElementSibling ?? null;
      if (anchor !== tab && anchor !== tab.nextElementSibling) nav.insertBefore(tab, anchor);
    };
    const end = () => {
      clearTimeout(timer);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", end);
      nav.classList.remove("docker-tabs-sorting");
      tab.classList.remove("docker-tab-held");
    };
    const up = () => {
      const wasHeld = held;
      end();
      if (!wasHeld) return;
      // The click that ends a drag doesn't open the tab.
      tab.addEventListener("click", (click) => { click.stopImmediatePropagation(); click.preventDefault(); }, { capture: true, once: true });
      const after = [...nav.querySelectorAll(TAB)].map((button) => button.dataset.key);
      if (after.join() !== before) onDrop?.(after);
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", end);
  }, { signal });
}
