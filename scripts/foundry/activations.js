// Spells to cast from scrolls, wands and spell gems: the system makes a spellcasting entry for each one this creature
// can cast from, that is identified and not stowed away. The PF2e sheet lists them under Activations.
import { actionGlyph, spellCost } from "../domain/glyphs.js";
import { carryCost } from "./gear.js";

const KINDS = ["scroll", "wand"];
const kindOrder = ({ kind }) => (KINDS.indexOf(kind) + 1 || KINDS.length + 1);

/**
 * [{ id (the item's), item (its name), kind, name, img, rank, held, used, uses, quantity, cost, glyph, prep, ... }], the
 * scrolls first, then by rank. `roll` reads a spell's save, DC and attack; `stats` an entry's DC and attack.
 */
export function activationList(actor, { roll, stats }) {
  const out = [];
  for (const spells of actor.spellcasting?.collections?.values?.() ?? []) {
    const { entry } = spells;
    if (entry?.category !== "items") continue;
    for (const spell of spells.values()) {
      const item = spell.parentItem;
      if (!item) continue;
      // To be drawn first, as the sheet says.
      const held = item.isEquipped !== false;
      const cost = held ? spellCost(spell) : carryCost(item, "held:1");
      const uses = item.uses?.max ? { value: Number(item.uses.value) || 0, max: Number(item.uses.max) } : null;
      const { dc, mod } = stats(entry);
      out.push({
        ...roll(spell, entry),
        id: item.id, item: item.name, kind: item.category, name: spell.name, img: spell.img, rank: spell.rank ?? null, held,
        used: (uses && uses.value <= 0) || item.quantity <= 0,
        uses: uses?.max > 1 ? uses : null,
        quantity: item.quantity ?? 1,
        cost, glyph: actionGlyph(cost) || (spell.system?.time?.value ?? ""),
        stats: { dc, mod },
      });
    }
  }
  return out.sort((a, b) => kindOrder(a) - kindOrder(b) || a.rank - b.rank || a.name.localeCompare(b.name));
}
