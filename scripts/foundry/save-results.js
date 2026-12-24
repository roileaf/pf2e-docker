// The conditions a save's result gives, read from the item's own text (domain/save-effects.js): giving them with a click
// and taking them back. What was given is kept on the creature, so the GM and its player see the same.
import { MODULE_ID } from "../constants.js";
import { DEGREES } from "../domain/incoming.js";
import { saveEffects } from "../domain/save-effects.js";
import { addTimedCondition } from "./use.js";

const FLAG = "given";
const ENGLISH = { "critical success": "criticalSuccess", success: "success", failure: "failure", "critical failure": "criticalFailure" };

let system = null;
/** The system's conditions and its words for the degrees, for the reader. */
function vocabulary() {
  if (system) return system;
  const all = [...(game.pf2e?.ConditionManager?.conditions?.values?.() ?? [])];
  if (!all.length) return { known: [], words: ENGLISH };
  const known = [...new Map(all.map((c) => [c.slug, { slug: c.slug, name: c.name, id: c.id, img: c.img }])).values()];
  const words = { ...ENGLISH, ...Object.fromEntries(DEGREES.map((degree) => [game.i18n.localize(`PF2E.Check.Result.Degree.Check.${degree}`).toLowerCase(), degree])) };
  return (system = { known, words });
}

const texts = new Map();
function effectsOf(card) {
  const { item } = card.message ?? {};
  const html = item?.system?.description?.value;
  if (!html || card.affliction) return {};
  if (texts.get(card.id)?.html !== html) texts.set(card.id, { html, effects: saveEffects(html, { ...vocabulary(), own: Boolean(item.system.defense?.save) }) });
  return texts.get(card.id).effects;
}

const recordsOf = (actor) => (Array.isArray(actor?.flags?.[MODULE_ID]?.[FLAG]) ? actor.flags[MODULE_ID][FLAG] : []);
const onIt = (actor, slug) => (actor?.itemTypes?.condition ?? []).filter((condition) => condition.slug === slug);
const valueOf = (condition) => condition?.system?.value?.value ?? null;

/** Those it already had: once seen, the card doesn't ask again when they run out. */
const had = new Set();

/**
 * What a row's result gives its creature: [{ slug, name, img, value, lasts, state }]. `state`: "open", "given" from the
 * card, "has" when it is on it anyway, or "immune".
 */
export function conditionsFor(card, row) {
  const { actor } = row.token;
  const outcome = row.save?.outcome;
  if (!outcome || !actor) return [];
  const { known } = vocabulary();
  const shown = (slug) => known.find((c) => c.slug === slug) ?? { slug, name: slug, img: "" };
  const records = recordsOf(actor).filter(({ card: id }) => id === card.id);
  const given = records.map(({ slug, value, lasts }) => ({ ...shown(slug), value, lasts, state: "given" }));
  if (actor.isDead) return given;
  const wanted = (effectsOf(card)[outcome] ?? []).filter(({ slug }) => !records.some((record) => record.slug === slug)).map(({ slug, value, lasts }) => {
    const key = `${card.id}:${row.actor}:${slug}`;
    if (onIt(actor, slug).some((condition) => value === null || valueOf(condition) >= value)) had.add(key);
    return { ...shown(slug), value, lasts, state: had.has(key) ? "has" : actor.isImmuneTo?.(slug) ? "immune" : "open" };
  });
  return [...given, ...wanted];
}

export const openConditions = (card, row) => conditionsFor(card, row).filter(({ state }) => state === "open");

/** Gives a creature one of its conditions, never lowering what it has. `label`: how long, in words. */
export async function giveCondition(card, row, { slug, value, lasts }, label) {
  const { actor } = row.token;
  if (!actor?.isOwner || recordsOf(actor).some((record) => record.card === card.id && record.slug === slug)) return;
  const loose = onIt(actor, slug).find((condition) => !condition.isLocked);
  const from = loose ? valueOf(loose) ?? 1 : 0;
  // Noted first: who sees the condition land then knows it came from here.
  await actor.setFlag(MODULE_ID, FLAG, [...recordsOf(actor).filter(({ card: id }) => game.messages.has(id)), { card: card.id, slug, value, lasts, from }]);
  if (lasts) await addTimedCondition(actor, slug, `${lasts.value}:${lasts.unit}`, label, { value, expiry: lasts.expiry, flags: { [MODULE_ID]: { from: card.id, slug } } });
  else if (!loose) await actor.increaseCondition(slug, value ? { value } : {});
  else if (value > from) await actor.increaseCondition(slug, { value: value - from });
}

/** Takes back everything given to a creature from this card. */
export async function takeBackConditions(card, row) {
  const { actor } = row.token;
  if (!actor?.isOwner) return;
  const records = recordsOf(actor);
  for (const { slug, lasts, from } of records.filter(({ card: id }) => id === card.id)) {
    if (lasts) {
      const ids = actor.itemTypes.effect.filter((effect) => effect.flags?.[MODULE_ID]?.from === card.id && effect.flags[MODULE_ID].slug === slug).map(({ id }) => id);
      if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
      continue;
    }
    const loose = onIt(actor, slug).find((condition) => !condition.isLocked);
    if (!loose) continue;
    if (!from) await actor.decreaseCondition(loose, { forceRemove: true });
    else for (let now = valueOf(loose) ?? 0; now > from; now--) await actor.decreaseCondition(loose);
  }
  had.forEach((key) => key.startsWith(`${card.id}:${row.actor}:`) && had.delete(key));
  await actor.setFlag(MODULE_ID, FLAG, records.filter(({ card: id }) => id !== card.id));
}
