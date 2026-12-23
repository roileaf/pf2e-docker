// While Ctrl+Shift is held in a counted turn, the dock's uses show that a click now leaves them uncounted.
import { untrackedClick } from "../foundry/untracked.js";

/** The dock actions that use something: Ctrl+Shift-click runs them untracked (see foundry/untracked.js). */
export const UNTRACKABLE = Object.freeze(["strike", "strikeAny", "blast", "blastAny", "auxiliary", "itemAction", "basicAction", "spell", "consumable", "shieldRaise", "reload", "targetRecall", "carry", "brew", "brewVial"]);

/** Whether a click on something with this action opens its sheet: with Shift, unless Ctrl makes it an uncounted use. */
export const opensSheet = (event, action) => Boolean(event.shiftKey) && !(untrackedClick(event) && UNTRACKABLE.includes(action));

let watching = false;

/** Toggle `docker-untracked-keys` on the dock while Ctrl+Shift are held and `applies()` (its creature's turn is being counted); styles/docker.css marks those actions and the bar slots replaying them. */
export function watchUntrackedKeys(element, applies) {
  if (watching) return;
  watching = true;
  const set = (on) => element()?.classList.toggle("docker-untracked-keys", Boolean(on && applies()));
  const follow = (event) => set((event.ctrlKey || event.metaKey) && event.shiftKey);
  window.addEventListener("keydown", follow);
  window.addEventListener("keyup", follow);
  window.addEventListener("blur", () => set(false));
}
