import { setting } from "../settings.js";

/** The colours there are besides slate, the usual one: docker.css has a set for each, under its class. */
export const THEMES = Object.freeze(["charcoal", "crimson", "verdant", "midnight", "ember", "arcane", "glacier", "starfield", "abyssal", "parchment", "contrast"]);

/** Puts the chosen colours on the page, and frosted glass when it is on (never with high contrast: that one is for reading). */
export function applyTheme(body = document.body) {
  const chosen = setting("dockTheme");
  for (const theme of THEMES) body.classList.toggle(`docker-${theme}`, theme === chosen);
  body.classList.toggle("docker-glass", Boolean(setting("dockGlass")) && chosen !== "contrast");
  body.style.setProperty("--docker-glass", `${setting("dockGlassSolid")}%`);
}
