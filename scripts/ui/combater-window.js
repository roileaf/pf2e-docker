// PF2e Combater opens its window by itself when a turn starts. While the dock shows the same turn, that window
// steps aside: hidden at once, then closed. One the user opened (key, scene control, the dock's menu) stays.
import { sharesWithCombater } from "../foundry/combater.js";
import { setting } from "../settings.js";

// What Combater's window names as the reason it opened when nobody asked for it.
const BY_ITSELF = new Set(["combat-turn", "ready"]);

/** `dockShows()`: whether the dock is on screen. `delay`: Combater's turn start (Auto-fill) settles first. */
export function registerCombaterWindow({ dockShows, delay = 1000 }) {
  const seen = new WeakSet();
  const uninvited = new WeakSet();
  let current = null;
  let timer = null;

  const stepAside = () => {
    clearTimeout(timer);
    timer = null;
    const hide = setting("combaterWindowAside") && sharesWithCombater() && dockShows();
    current.element?.classList.toggle("docker-aside", hide);
    if (!hide) return;
    timer = setTimeout(() => {
      timer = null;
      if (!current) return;
      // Closing would cancel a target or destination being picked on the map.
      if (current._destinationPicker || current._areaPicker) stepAside();
      else void current.close({ animate: false });
    }, delay);
  };

  Hooks.on("renderCombaterPanel", (panel) => {
    if (!seen.has(panel)) {
      seen.add(panel);
      if (BY_ITSELF.has(panel.refreshSource)) uninvited.add(panel);
    }
    current = uninvited.has(panel) ? panel : null;
    if (current) stepAside();
  });
  Hooks.on("closeCombaterPanel", (panel) => {
    if (panel === current) current = null;
  });
  // The dock can appear after the window did.
  Hooks.on("renderDock", () => {
    if (current && !timer) stepAside();
  });
}
