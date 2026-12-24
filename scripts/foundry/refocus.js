// Refocus: 10 minutes for one Focus Point. The system has the pool, but nothing that gives a point back short of a rest.
import { I18N, MODULE_ID } from "../constants.js";
import { forgetChoice, noteChoice } from "./break.js";
import { momentOf } from "./moment.js";
import { setSpellUses } from "./use.js";

const say = (key, data) => game.i18n.format(`${I18N}.Refocus.${key}`, data ?? {});
const refocused = new Map();
const changed = () => Hooks.callAll(`${MODULE_ID}.cards`);

/** The Focus Points a creature has, or null without a pool: { value, max }. */
export function focusOf(actor) {
  const { value = 0, max = 0 } = actor?.system?.resources?.focus ?? {};
  return max > 0 ? { value, max } : null;
}

export const missesFocus = (actor) => {
  const focus = focusOf(actor);
  return Boolean(focus && focus.value < focus.max);
};

export const refocusedNow = () => [...refocused.values()].flatMap((record) => {
  const actor = fromUuidSync(record.actor, { strict: false });
  return actor && focusOf(actor) ? [{ record, actor }] : [];
});

export async function refocus(actor) {
  if (!actor?.isOwner || !missesFocus(actor)) return;
  if (momentOf(actor) !== "explore") return void ui.notifications.warn(say("NotInFight"));
  const { value, max } = focusOf(actor);
  await setSpellUses(actor, { kind: "focus", value: value + 1 });
  const message = await ChatMessage.implementation.create({ content: foundry.utils.escapeHTML(say("InChat", { name: actor.name, n: value + 1, max })), speaker: ChatMessage.implementation.getSpeaker({ actor }) });
  refocused.set(actor.uuid, { id: `refocus-${foundry.utils.randomID()}`, actor: actor.uuid, at: Date.now(), message: message?.id ?? null });
  await noteChoice(actor, "refocus", { gain: say("Gain") });
  changed();
}

export async function undoRefocus(record) {
  const actor = await fromUuid(record.actor);
  const focus = focusOf(actor);
  refocused.delete(record.actor);
  if (focus) await setSpellUses(actor, { kind: "focus", value: focus.value - 1 });
  await game.messages.get(record.message)?.delete();
  await forgetChoice(actor, "refocus");
  changed();
}
