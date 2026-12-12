// Art for strikes that come with only the system's stock picture, as most NPC attacks do: the matching weapon from the
// system's equipment compendium, else one of Foundry's own pictures for a natural attack. Pure.

const STOCK = /(?:^|\/)(?:icons\/svg\/(?:sword|mystery-man|item-bag)|icons\/sundries\/books\/book-red-exclamation|default-icons\/[^/]+|actions\/(?:OneAction|TwoActions|ThreeActions|FreeAction|Reaction|Passive))\.(?:svg|webp)$/;

/** Whether a picture is a stock one, which says nothing about the strike. */
export const isStockArt = (img) => !img || STOCK.test(img);

// Natural attacks by a word of their name, the first match winning. Foundry's own pictures.
const NATURAL = [
  [["jaws", "bite", "fangs", "fang", "teeth", "maw"], "icons/creatures/abilities/mouth-teeth-long-red.webp"],
  [["claw", "claws", "talon", "talons"], "icons/creatures/claws/claw-curved-jagged-gray.webp"],
  [["tail"], "icons/creatures/abilities/tail-swipe-green.webp"],
  [["beak"], "icons/commodities/bones/beak-hooked-red.webp"],
  [["tentacle", "tentacles"], "icons/creatures/tentacles/tentacles-octopus-black-pink.webp"],
  [["tendril", "tendrils", "vine", "vines"], "icons/creatures/tentacles/tentacle-earth-green.webp"],
  [["wing", "wings"], "icons/commodities/biological/wing-lizard-pink-purple.webp"],
  [["hoof", "hooves", "foot", "feet", "stomp"], "icons/commodities/biological/foot-black-grey.webp"],
  [["stinger", "sting"], "icons/creatures/abilities/stinger-poison-scorpion-brown.webp"],
  [["pincer", "pincers"], "icons/creatures/claws/pincer-crab-red.webp"],
  [["mandible", "mandibles"], "icons/commodities/biological/mouth-pincer-brown.webp"],
  [["tongue"], "icons/commodities/biological/tongue-pink.webp"],
  [["pseudopod"], "icons/commodities/biological/tongue-violet.webp"],
  [["horn", "horns", "gore"], "icons/creatures/mammals/beast-horned-scaled-glowing-orange.webp"],
  [["antler", "antlers"], "icons/creatures/mammals/deer-antlers-blue.webp"],
  [["fist", "fists", "unarmed", "slam"], "icons/skills/melee/unarmed-punch-fist.webp"],
  [["hand", "touch"], "icons/magic/death/hand-withered-gray.webp"],
  [["rock", "boulder", "stone"], "icons/commodities/stone/boulder-grey.webp"],
  [["spit", "spittle"], "icons/magic/acid/projectile-faceted-glob.webp"],
];

const slugify = (text) => String(text ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** A picture for a strike: `weapons` maps the compendium's weapon slugs to their pictures. Null when nothing fits. */
export function strikeArt({ slug, label }, weapons = new Map()) {
  for (const key of [slug, slugify(label)]) if (key && weapons.has(key)) return weapons.get(key);
  const words = slugify(label || slug).split("-");
  return NATURAL.find(([names]) => names.some((name) => words.includes(name)))?.[1] ?? null;
}

/** A picture for an ability: `abilities` maps the compendiums' feat, action and ability slugs to their pictures. Null when nothing fits. */
export function abilityArt({ slug, name }, abilities = new Map()) {
  for (const key of [slug, slugify(name)]) if (key && abilities.has(key)) return abilities.get(key);
  return null;
}

/** The hover card's row for a weapon's reload: the actions it takes, "—" when it isn't reloaded. Null without one. */
export function reloadRow(item, t) {
  const trait = item?.system?.traits?.value?.find?.((slug) => /^reload-\d+$/.test(slug));
  const value = item?.reload ?? item?.system?.reload?.value ?? (trait ? trait.slice(7) : null);
  if (value === null || value === undefined || value === "") return null;
  return [t("Reload"), value === "-" ? "—" : String(value)];
}

/** The hover card's row for how far a weapon reaches: its range for a ranged one, its reach for the rest. */
export function reachRow(item, reach, t) {
  const increment = Number(item?.range?.increment);
  if (item?.isRanged && increment) return [t("Range"), `${increment}/${Number(item.range.max) || increment * 6} ${t("Range.Unit")}`];
  return !item?.isRanged && Number(reach) ? [t("Reach"), `${reach} ${t("Range.Unit")}`] : null;
}
