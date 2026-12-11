// The dock's number boxes (shield hit points, quantities) while something else redraws the dock.
const FIELDS = ".docker-shield-hp, .docker-qty-input";

/** The number box in `root` that has the focus, or null. */
export const typedField = (root, active = document.activeElement) => (active && root.contains(active) && active.matches(FIELDS) ? active : null);

/** Something is typed in it that isn't entered yet. */
export const halfTyped = (field) => Boolean(field) && field.value !== field.defaultValue;

/** The same box gets the focus back after a redraw, so the next digit doesn't reach Foundry's number keys. */
export function refocus(root, field) {
  if (!field) return;
  const fresh = root.querySelector(field.matches(".docker-shield-hp") ? ".docker-shield-hp" : `.docker-qty-input[data-id="${field.dataset.id}"]`);
  fresh?.focus({ preventScroll: true });
  fresh?.select();
}
