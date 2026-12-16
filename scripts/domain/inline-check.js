// What an inline check link (`@Check[...]`, PF2e's `data-pf2-check`) asks for, for rolling it for the whole party.

/**
 * The check and DC of an inline check link's dataset, or null when the party can't roll it this way: flat checks,
 * and links without a check. The DC is a number (its adjustment added) or null: a DC against a defense, or from each
 * roller's level, isn't one number for the party.
 */
export function inlineCheck(dataset = {}) {
  const slug = String(dataset.pf2Check ?? "").trim();
  if (!slug || slug === "flat") return null;
  const raw = dataset.pf2Dc;
  const base = raw === undefined || raw === null || String(raw).trim() === "" ? NaN : Number(raw);
  const dc = Number.isInteger(base) ? base + (Number(dataset.pf2Adjustment) || 0) : null;
  return { slug, dc };
}
