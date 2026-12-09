// A small popup menu anchored to an element: the MAP picker, the condition picker, and the like.
import { esc } from "./dock-view.js";

/**
 * @param {HTMLElement} anchor   element the menu opens above
 * @param {object} options
 * @param {string} options.title
 * @param {{ value: string, label: string, img?: string }[]} options.items
 * @param {(value: string, event: Event) => void} options.onPick
 * @param {string} [options.cls]  extra class, e.g. a grid layout
 */
export function openMenu(anchor, { title, items, onPick, cls = "" }) {
  document.querySelector(".docker-menu")?.remove();
  const menu = document.createElement("div");
  menu.className = `docker-menu ${cls}`;
  menu.innerHTML = `<header>${esc(title)}</header><div class="docker-menu-items">${items.map((item) => `<button type="button" data-value="${esc(item.value)}" ${item.disabled ? "disabled" : ""}>${item.img ? `<img src="${esc(item.img)}" alt="">` : ""}${item.icon ? `<i class="${esc(item.icon)}"></i>` : ""}${esc(item.label)}</button>`).join("")}</div>`;
  document.body.append(menu);
  const rect = anchor.getBoundingClientRect();
  const box = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - box.width - 8, rect.left))}px`;
  menu.style.top = `${rect.top - box.height - 6 > 8 ? rect.top - box.height - 6 : rect.bottom + 6}px`;

  const controller = new AbortController();
  const close = () => {
    menu.remove();
    controller.abort();
  };
  menu.addEventListener("click", (event) => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    close();
    onPick(button.dataset.value, event);
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  }, { signal: controller.signal });
  return close;
}
