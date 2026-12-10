// What this user may see about a creature: exact HP for its owners and the GM, a health band for everyone else.
import { healthBand, healthTone, hpRatio } from "../domain/health.js";

/** Whether this user may read the creature's numbers: the GM, its owners, and whoever can open its sheet. */
export const mayRead = (actor, user = globalThis.game?.user) => Boolean(user?.isGM || actor?.isOwner || actor?.testUserPermission?.(user, "OBSERVER"));

// How full the ring is for someone who only knows the band.
const BAND_RING = { unharmed: 1, scratched: 0.8, hurt: 0.6, bloodied: 0.35, nearDeath: 0.12, down: 0 };

/** What a health ring or bar may show: exact for those who know, otherwise one look per band. */
export function ringOf(health) {
  if (!health) return { ratio: 0, tone: "good", temp: 0 };
  if (health.reveal) return { ratio: health.ratio, tone: health.tone, temp: health.temp ? health.temp / Math.max(1, health.max) : 0 };
  const ratio = BAND_RING[health.band] ?? 0;
  return { ratio, tone: healthTone({ value: ratio, max: 1 }), temp: 0 };
}

export function creatureHealth(actor, { reveal = actor?.isOwner || globalThis.game?.user?.isGM } = {}) {
  const hp = actor?.system?.attributes?.hp;
  if (!hp?.max) return null;
  const value = Number(hp.value) || 0;
  const max = Number(hp.max) || 0;
  return {
    value, max, temp: Number(hp.temp) || 0,
    ratio: hpRatio({ value, max }), tone: healthTone({ value, max }), band: healthBand({ value, max }),
    reveal: Boolean(reveal),
  };
}

/** The system's "token sets name visibility" setting. While it is off, everyone sees every name. */
export function tokensSetNames() {
  return Boolean(globalThis.game?.pf2e?.settings?.tokens?.nameVisibility);
}

/** Conditions as { slug, label, value, img }, for frames and cards. */
export function creatureConditions(actor) {
  return (actor?.conditions?.active ?? [])
    .filter((condition) => !condition.system?.references?.parent?.id)
    .map((condition) => ({ slug: condition.slug, label: condition.name, value: condition.value ?? null, img: condition.img }));
}
