// The dock by keyboard. Foundry takes Tab (cycle tokens) and Space (pause) for itself, so the dock keeps them only
// while the focus came to it by keyboard. After a click with the mouse every key stays Foundry's.

// Clickable things that aren't buttons: slots, pips, conditions, the portrait.
const CONTROLS = '[data-action]:not(button, input, select, .docker-lost), [data-hotbar]';
// What tells one control from another; the rest of its data is text and state, which a redraw may change.
const IDENTITY = ["hotbar", "action", "tab", "id", "uuid", "slug", "statistic", "entry", "rank", "group", "slot", "kind", "index", "variant", "alt", "critical", "aux", "ammo", "step"];

let keyboard = false;
let pointer = false;

/** Whether the dock's focus came by keyboard. */
export const usingKeyboard = () => keyboard;

/** A selector that finds the same control after a redraw; null for something that isn't one. */
export function focusKey(element) {
  const data = element?.dataset ?? {};
  const key = IDENTITY.filter((name) => data[name] !== undefined && data[name] !== "")
    .map((name) => `[data-${name}="${String(data[name]).replace(/["\\]/g, "\\$&")}"]`).join("");
  return key || null;
}

/**
 * Wire the keys on the dock. `mark` makes everything clickable reachable, after each redraw; `held` and `restore`
 * carry the focus over one; `enter` brings the focus in.
 */
export function attachKeyboard(root) {
  root.addEventListener("pointerdown", () => {
    pointer = true;
    keyboard = false;
  });
  root.addEventListener("focusin", () => {
    keyboard = !pointer;
    pointer = false;
  });
  root.addEventListener("keydown", (event) => {
    if (!keyboard) return;
    if (event.key === "Tab") event.stopPropagation();
    else if (event.key === "Escape") {
      event.stopPropagation();
      event.target.blur();
    } else if (event.key === "Enter" || event.key === " ") {
      event.stopPropagation();
      const control = ["BUTTON", "INPUT", "SELECT"].includes(event.target.tagName) ? null : event.target.closest(CONTROLS);
      if (!control) return;
      event.preventDefault();
      if (event.repeat) return;
      const { shiftKey, ctrlKey, altKey, metaKey } = event;
      control.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, shiftKey, ctrlKey, altKey, metaKey }));
    }
  });
  return {
    mark() {
      for (const control of root.querySelectorAll(CONTROLS)) {
        control.tabIndex = 0;
        control.setAttribute("role", "button");
        const name = control.getAttribute("title")?.split("\n")[0] || control.querySelector("img")?.alt;
        if (name && !control.hasAttribute("aria-label")) control.setAttribute("aria-label", name);
      }
    },
    held: () => (keyboard && root.contains(document.activeElement) ? focusKey(document.activeElement) : null),
    restore(key) {
      if (key) root.querySelector(key)?.focus({ preventScroll: true });
    },
    enter() {
      pointer = false;
      const first = root.querySelector("[data-hotbar]") ?? root.querySelector("button:not(:disabled)");
      first?.focus({ preventScroll: true });
      return Boolean(first);
    },
  };
}
