// Pictures from the system's compendiums, by slug, for what has only a stock picture (domain/strike-art.js): weapons
// for NPC attacks, and feats, actions and bestiary abilities for abilities. Read once, from the compendiums' indexes.
import { isStockArt } from "../domain/strike-art.js";
import { setAbilityArt, setWeaponArt } from "./actor-data.js";
import { systemId } from "./system.js";

const WEAPONS = { pf2e: ["pf2e.equipment-srd"], sf2e: ["sf2e.equipment"] };
// The first one that has a picture for a slug wins.
const ABILITIES = {
  pf2e: ["pf2e.feats-srd", "pf2e.actionspf2e", "pf2e.classfeatures", "pf2e.bestiary-ability-glossary-srd", "pf2e.bestiary-family-ability-glossary", "pf2e.familiar-abilities", "pf2e.adventure-specific-actions", "pf2e.kingmaker-features"],
  sf2e: ["sf2e.feats", "sf2e.actions", "sf2e.class-features", "sf2e.bestiary-ability-glossary-srd", "sf2e.familiar-abilities"],
};

const slugOf = (entry) => entry.system?.slug || globalThis.game?.pf2e?.system?.sluggify?.(entry.name) || "";

/** Slug → picture from these compendiums, for entries `wanted` keeps that have a picture of their own. */
async function readArt(ids, wanted) {
  const art = new Map();
  for (const id of ids) {
    const pack = globalThis.game?.packs?.get(id);
    if (!pack) continue;
    const index = await pack.getIndex({ fields: ["system.slug"] });
    for (const entry of index) {
      if (!wanted(entry) || isStockArt(entry.img)) continue;
      const slug = slugOf(entry);
      if (slug && !art.has(slug)) art.set(slug, entry.img);
    }
  }
  return art;
}

/** Reads the pictures and redraws `dock` once they are known. */
export async function loadWeaponArt(dock) {
  const system = systemId();
  try {
    setWeaponArt(await readArt(WEAPONS[system], (entry) => entry.type === "weapon"));
    setAbilityArt(await readArt(ABILITIES[system], (entry) => entry.type === "feat" || entry.type === "action"));
    if (dock?.actor) dock.render();
  } catch (error) {
    console.warn("PF2e Docker | compendium pictures could not be read", error);
  }
}
