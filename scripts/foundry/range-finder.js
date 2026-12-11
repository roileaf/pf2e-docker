// Ranges for what the dock offers. Range Finder works them out (feats, reach, throws, skill actions) and draws
// them on the map; without it, a spell's or ranged weapon's own range and the system's distance are used.
// A source is { item, actionIndex } or { slug } for a system action.
import { I18N } from "../constants.js";
import { setting } from "../settings.js";

function text(key, fallback) {
  const id = `${I18N}.Dock.Range.${key}`;
  const found = globalThis.game?.i18n?.localize?.(id);
  return found && found !== id ? found : fallback;
}

const unit = () => text("Unit", "ft");
/** The English words and the language's own: items may be translated or not. */
const words = (key, english) => [...english, ...text(key, "").split(",")].map((word) => word.trim().toLowerCase()).filter(Boolean);

function finder(call) {
  const module = globalThis.game?.modules?.get?.("range-finder");
  const fn = module?.active ? module.api?.[call] : null;
  return typeof fn === "function" ? fn : null;
}

/** The range as printed on the item: spells in feet or touch, and weapons with a range increment. */
function plainRange(actor, { item }) {
  if (item?.type === "spell") {
    const printed = String(item.system?.range?.value ?? "").trim().toLowerCase();
    const [, number, after] = printed.match(/^(\d+)[\s-]*(\p{L}+)/u) ?? [];
    const feet = words("FeetWords", ["feet", "foot", "ft"]).includes(after) ? Number(number) : 0;
    const max = words("TouchWords", ["touch"]).includes(printed) ? Number(actor?.system?.attributes?.reach?.base) || 5 : feet;
    return max ? { label: `${max} ${unit()}`, max } : null;
  }
  // A melee weapon may have a throw that isn't visible here, so nothing is claimed about it.
  const { increment } = item?.range ?? {};
  if (!increment || item.isMelee) return null;
  const max = item.range.max ?? increment * 6;
  return { label: max > increment ? `${increment}/${max} ${unit()}` : `${max} ${unit()}`, max, increment };
}

/** { label, max } of a source, or null when it has no range to speak of. */
export function rangeOf(actor, source) {
  const ask = finder("rangeFor");
  return ask ? ask({ actor, ...source }) : plainRange(actor, source);
}

/** { distance, inRange, penalty, needs, inReach, units } for one target, or null when it can't be measured. */
export function rangeCheck(token, source, target) {
  const ask = finder("check");
  if (ask) return ask({ token, target, ...source });
  const range = plainRange(token?.actor, source);
  const distance = range && target ? token.distanceTo?.(target) : null;
  if (!Number.isFinite(distance)) return null;
  const inRange = distance <= range.max;
  const penalty = inRange && range.increment ? -2 * Math.max(0, Math.ceil(distance / range.increment) - 1) : 0;
  return { distance, inRange, penalty: penalty || 0, needs: null, inReach: null, units: unit() };
}

/** Show a source's range on the map with Range Finder's overlay. */
export function previewRange(token, source) {
  if (!token || !setting("rangePreviewEnabled") || !setting("rangePreviewShow")) return false;
  return finder("preview")?.({ token, actor: token.actor, ...source }) ?? false;
}

export const endRangePreview = () => void finder("endPreview")?.();