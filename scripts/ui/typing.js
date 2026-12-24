// The dock's fields (shield hit points, quantities, the inventory's search) while something else redraws the dock.
const FIELDS = ".docker-shield-hp, .docker-qty-input, .docker-gear-find";

/** The field in `root` that has the focus, or null. */
export const typedField = (root, active = document.activeElement) => (active && root.contains(active) && active.matches(FIELDS) ? active : null);

/** Something is typed in it that isn't entered yet. */
export const halfTyped = (field) => Boolean(field) && field.value !== field.defaultValue;

/** The same field gets the focus back after a redraw, so the next digit doesn't reach Foundry's number keys. `caret`: where typing was. */
export function refocus(root, field, caret = null) {
  if (!field) return;
  if (field.matches(".docker-gear-find")) {
    const find = root.querySelector(".docker-gear-find");
    find?.focus({ preventScroll: true });
    if (caret !== null) find?.setSelectionRange(caret, caret);
    return;
  }
  const fresh = root.querySelector(field.matches(".docker-shield-hp") ? ".docker-shield-hp" : `.docker-qty-input[data-id="${field.dataset.id}"]`);
  fresh?.focus({ preventScroll: true });
  fresh?.select();
}
