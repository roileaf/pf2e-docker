// The Inventory tab's filter: by name, and by kind. Pure.

/** The kinds to pick from. "unknown" is what nobody identified yet, whatever its kind. */
export const GEAR_KINDS = ["weapons", "armor", "consumables", "magic", "unknown"];
/** With fewer things than this, everything is in sight anyway. */
export const GEAR_FILTER_FROM = 8;

const KIND_OF = { weapon: "weapons", armor: "armor", shield: "armor", consumable: "consumables", ammo: "consumables" };

/** The kind of an item by its type and category: scrolls and wands are apart from what is drunk or thrown. */
export const gearKind = (type, category = "") => (type === "consumable" && ["scroll", "wand"].includes(category) ? "magic" : KIND_OF[type] ?? "other");

const plain = (text) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether something is to be shown: every word typed is in its name, and it is of the picked kind. */
export function matchesGear({ name, kind, unknown = false }, { find = "", pick = null } = {}) {
  if (pick && (pick === "unknown" ? !unknown : kind !== pick)) return false;
  const text = plain(name);
  return plain(find).split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

/** The kinds there are among these things, to have a button each. */
export const gearKinds = (items) => GEAR_KINDS.filter((pick) => items.some((item) => matchesGear(item, { pick })));
