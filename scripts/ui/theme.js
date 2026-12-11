import { setting } from "../settings.js";

/** Puts the chosen colours on the page: docker.css has both sets. */
export function applyTheme(body = document.body) {
  body.classList.toggle("docker-charcoal", setting("dockTheme") === "charcoal");
}
