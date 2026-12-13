// While Alt is held over a fight, the dock's uses show that a click now leaves them uncounted.

/** The dock actions that use something: Alt-click runs them untracked (see foundry/untracked.js). */
export const UNTRACKABLE = Object.freeze(["strike", "strikeAny", "blast", "blastAny", "auxiliary", "itemAction", "basicAction", "spell", "consumable", "shieldRaise", "reload", "targetRecall", "carry"]);

let watching = false;

/** Toggle `docker-alt` on the dock (styles/docker.css marks those actions and the bar slots replaying them) while Alt is held and `applies()` (its creature's turn is being counted). */
export function watchAlt(element, applies) {
  if (watching) return;
  watching = true;
  const set = (on) => element()?.classList.toggle("docker-alt", Boolean(on && applies()));
  window.addEventListener("keydown", (event) => { if (event.key === "Alt") set(true); });
  window.addEventListener("keyup", (event) => { if (event.key === "Alt") set(false); });
  window.addEventListener("blur", () => set(false));
}
