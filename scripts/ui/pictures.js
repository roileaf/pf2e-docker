import { NO_FACE, pictureFailed } from "./dock-view.js";

/** Swap a picture that can't be loaded for its icon, wherever Docker draws one. */
export function watchPictures(root = document) {
  // "error" doesn't bubble, so it is caught on the way down.
  root.addEventListener("error", ({ target }) => {
    if (target.tagName !== "IMG") return;
    // A portrait that won't load (moved, or blocked by the host) gets the stock silhouette, once.
    if (target.matches(".docker-face img, .docker-rb-art img, .docker-pick-portrait img") && !target.getAttribute("src")?.endsWith(NO_FACE)) {
      target.src = NO_FACE;
      return;
    }
    if (!target.matches(".docker-art[data-icon]")) return;
    const holder = document.createElement("template");
    holder.innerHTML = pictureFailed(target.getAttribute("src"), target.dataset.icon);
    const icon = holder.content.firstElementChild;
    if (target.dataset.detail) icon.dataset.detail = target.dataset.detail;
    target.replaceWith(icon);
  }, { capture: true });
}
