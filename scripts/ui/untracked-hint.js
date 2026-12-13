// While Ctrl+Shift is held in a counted turn, the dock's uses show that a click now leaves them uncounted.

/** The dock actions that use something: Ctrl+Shift-click runs them untracked (see foundry/untracked.js). */
export const UNTRACKABLE = Object.freeze(["strike", "strikeAny", "blast", "blastAny", "auxiliary", "itemAction", "basicAction", "spell", "consumable", "shieldRaise", "reload", "targetRecall", "carry"]);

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
