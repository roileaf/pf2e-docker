// A small popup menu anchored to an element: the MAP picker, the condition picker, and the like.
import { esc, glyph } from "./dock-view.js";
import { focusKey, usingKeyboard } from "./keys.js";

/**
 * @param {HTMLElement} anchor   element the menu opens above
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.note]  a line of text under the title
 * @param {{ value: string, label: string, img?: string, glyph?: string }[]} options.items
 * @param {(value: string, event: Event) => void} options.onPick
 * @param {string} [options.cls]  extra class, e.g. a grid layout
 * @param {(value: string, event: Event, button: HTMLElement) => void} [options.onContext]  right-click on an item
 * @param {() => string} [options.body]  the items' HTML instead of `items`; drawn again after a pick that stays open
 * @param {(value: string) => boolean} [options.stays]  whether the menu stays open after this pick
 */
export function openMenu(anchor, { title, note = "", items = [], onPick, onContext = null, cls = "", body = null, stays = () => false }) {
  document.querySelector(".docker-menu")?.remove();
  const menu = document.createElement("div");
  menu.className = `docker-menu ${cls}`;
  menu.innerHTML = `<header>${esc(title)}</header>${note ? `<p class="docker-menu-note">${esc(note)}</p>` : ""}<div class="docker-menu-items">${body ? body() : items.map((item) => `<button type="button" data-value="${esc(item.value)}"${item.cls ? ` class="${esc(item.cls)}"` : ""} ${item.hint ? `title="${esc(item.hint)}"` : ""} ${item.disabled ? "disabled" : ""}>${item.img ? `<img src="${esc(item.img)}" alt="">` : ""}${item.icon ? `<i class="${esc(item.icon)}"></i>` : ""}${esc(item.label)}${glyph(item.glyph)}</button>`).join("")}</div>`;
  document.body.append(menu);
  const rect = anchor.getBoundingClientRect();
  const box = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - box.width - 8, rect.left))}px`;
  menu.style.top = `${rect.top - box.height - 6 > 8 ? rect.top - box.height - 6 : rect.bottom + 6}px`;

  const controller = new AbortController();
  const byKeyboard = usingKeyboard();
  const close = () => {
    menu.remove();
    controller.abort();
    // The dock may have been drawn again since, with a new button in the old one's place.
    if (byKeyboard) (anchor.isConnected ? anchor : document.querySelector(focusKey(anchor) ?? ".docker-none"))?.focus?.({ preventScroll: true });
  };
  const choices = () => [...menu.querySelectorAll("[data-value]:not(:disabled)")];
  menu.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    const { value } = button.dataset;
    if (!stays(value)) {
      close();
      onPick(value, event);
      return;
    }
    const focused = choices().indexOf(document.activeElement);
    await onPick(value, event);
    if (!menu.isConnected) return;
    menu.querySelector(".docker-menu-items").innerHTML = body();
    // The same button, or the one for the same thing when it is gone.
    if (focused >= 0) (choices().find((b) => b.dataset.value === value) ?? choices().find((b) => b.dataset.value.endsWith(value.slice(value.indexOf(":")))))?.focus({ preventScroll: true });
  }, { signal: controller.signal });
  menu.addEventListener("keydown", (event) => {
    if (["Enter", " ", "Tab"].includes(event.key)) event.stopPropagation();
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const all = choices();
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  }, { signal: controller.signal });
  if (byKeyboard) choices()[0]?.focus({ preventScroll: true });
  if (onContext) {
    menu.addEventListener("contextmenu", (event) => {
      const button = event.target.closest("[data-value]");
      if (!button) return;
      event.preventDefault();
      const value = button.dataset.value;
      close();
      onContext(value, event, button);
    }, { signal: controller.signal });
  }
  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  }, { signal: controller.signal });
  return close;
}

/**
 * A number and a unit (rounds, minutes, hours, days), e.g. for a custom condition duration.
 * Enter or the button applies; Escape or a click elsewhere closes.
 */
export function openDurationInput(anchor, { title, units, applyLabel, onApply }) {
  document.querySelector(".docker-menu")?.remove();
  const box = document.createElement("div");
  box.className = "docker-menu docker-duration";
  box.innerHTML = `<header>${esc(title)}</header><div class="docker-duration-row"><input type="number" min="1" max="999" value="1"><select>${units.map((u) => `<option value="${esc(u.value)}">${esc(u.label)}</option>`).join("")}</select><button type="button">${esc(applyLabel)}</button></div>`;
  document.body.append(box);
  const rect = anchor.getBoundingClientRect();
  const size = box.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(window.innerWidth - size.width - 8, rect.left))}px`;
  box.style.top = `${rect.top - size.height - 6 > 8 ? rect.top - size.height - 6 : rect.bottom + 6}px`;
  const input = box.querySelector("input");
  const select = box.querySelector("select");
  const controller = new AbortController();
  const close = () => {
    box.remove();
    controller.abort();
  };
  const apply = () => {
    const value = Math.max(1, Math.trunc(Number(input.value)) || 0);
    if (!value) return;
    close();
    onApply(value, select.value);
  };
  box.querySelector("button").addEventListener("click", apply, { signal: controller.signal });
  box.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") apply();
    else if (event.key === "Escape") close();
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  input.focus();
  input.select();
  return close;
}
