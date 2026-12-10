// What this user may see about a creature: exact HP for its owners and the GM, a health band for everyone else.
import { healthBand, healthTone, hpRatio } from "../domain/health.js";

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
