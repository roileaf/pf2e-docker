// What this user may see about a creature: exact HP for its owners and the GM, a health state for everyone else.
import { healthState, healthStates, healthTone, hpRatio } from "../domain/health.js";
import { setting } from "../settings.js";
import { systemFlags } from "./system.js";

/** Whether this user may read the creature's numbers: the GM, its owners, and whoever can open its sheet. */
export const mayRead = (actor, user = globalThis.game?.user) => Boolean(user?.isGM || actor?.isOwner || actor?.testUserPermission?.(user, "OBSERVER"));

/** What a health ring or bar may show: exact for those who know, otherwise one look per state. */
export function ringOf(health) {
  if (!health) return { ratio: 0, tone: "good", temp: 0 };
  if (health.reveal) return { ratio: health.ratio, tone: health.tone, temp: health.temp ? health.temp / Math.max(1, health.max) : 0 };
  return { ratio: health.state.ring, tone: health.state.tone, temp: 0, ...(health.state.color ? { color: health.state.color } : {}) };
}

export function creatureHealth(actor, { reveal = actor?.isOwner || globalThis.game?.user?.isGM } = {}) {
  const hp = actor?.system?.attributes?.hp;
  if (!hp?.max) return null;
  const value = Number(hp.value) || 0;
  const max = Number(hp.max) || 0;
  return {
    value, max, temp: Number(hp.temp) || 0,
    ratio: hpRatio({ value, max }), tone: healthTone({ value, max }), state: healthState({ value, max }, healthStates(setting("healthStates"))),
    reveal: Boolean(reveal),
  };
}

/** The system's "token sets name visibility" setting. While it is off, everyone sees every name. */
export function tokensSetNames() {
  return Boolean(globalThis.game?.pf2e?.settings?.tokens?.nameVisibility);
}

/** Whether players may not read this token's name. `playersCanSeeName` goes by the token alone, not by the setting. */
export const nameHidden = (token) => Boolean(token && tokensSetNames() && token.playersCanSeeName === false);

// What matters most first: out of the fight, then losing actions, then what makes it easier to hit or worse at hitting.
const WORST_FIRST = [
  "dying", "unconscious", "petrified", "paralyzed", "controlled", "confused", "stunned", "restrained", "grabbed", "slowed",
  "persistent-damage", "fleeing", "blinded", "off-guard", "frightened", "sickened", "immobilized", "prone", "clumsy", "enfeebled", "stupefied", "drained", "doomed", "wounded",
];
const severity = (slug) => (WORST_FIRST.indexOf(slug) + 1 || WORST_FIRST.length + 1);

/**
 * Leaves out conditions that only come with another one: dying brings unconscious, which brings blinded and prone.
 * The system marks the ones it stores in their flags and the ones it keeps in memory in their references.
 */
export function ownConditions(conditions) {
  const ids = new Set(conditions.map((condition) => condition.id).filter(Boolean));
  return conditions.filter((condition) => !condition.system?.references?.parent?.id && !ids.has(systemFlags(condition).grantedBy?.id));
}

/**
 * Numbers for combatants this user can't tell apart by name, by id, in the order they joined: those that share a
 * name, and all those whose name they may not know. Creatures they don't see aren't counted.
 */
export function namesakeNumbers(combat, user, { tokenNames = true } = {}) {
  const all = combat?.combatants?.contents ?? (Array.isArray(combat?.combatants) ? combat.combatants : combat?.turns ?? []);
  const groups = new Map();
  for (const c of all) {
    if (!user?.isGM && (c.hidden || c.visible === false)) continue;
    const name = user?.isGM || c.isOwner || !tokenNames || c.playersCanSeeName !== false ? c.name : null;
    groups.set(name, [...(groups.get(name) ?? []), c.id]);
  }
  return new Map([...groups.values()].filter((ids) => ids.length > 1).flatMap((ids) => ids.map((id, i) => [id, i + 1])));
}

/** Conditions as { slug, label, value, img }, the worst first, for frames and cards. */
export function creatureConditions(actor) {
  return ownConditions([...(actor?.conditions?.active ?? [])])
    .map((condition) => ({ slug: condition.slug, label: condition.name, value: condition.value ?? null, img: condition.img }))
    .sort((a, b) => severity(a.slug) - severity(b.slug));
}
