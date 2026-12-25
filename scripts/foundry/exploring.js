// The party's exploration activities, as PF2e keeps them on the characters, and what they do to initiative.
import { I18N } from "../constants.js";
import { ACTIVITIES, initiativeWith, scoutBonus } from "../domain/exploring.js";
import { moduleDoes } from "./end-turn.js";
import { partyMembers } from "./members.js";

const PACK = "pf2e.actionspf2e";
const slugOf = (item) => item.slug ?? game.pf2e.system.sluggify(item.name);
const isActivity = (item) => item.system?.traits?.value?.includes("exploration");

export const explorers = () => partyMembers().filter((actor) => actor.type === "character");

/** What a character is doing: its items for the activities ticked on the sheet. */
export const activitiesOf = (actor) => [...(actor.system?.exploration ?? [])].map((id) => actor.items.get(id)).filter(Boolean);
const slugsOf = (actor) => activitiesOf(actor).map(slugOf);

/** The skill its activity has it roll initiative with, or null for the one on its sheet. */
export const initiativeSlug = (actor) => (actor?.type === "character" ? initiativeWith(slugsOf(actor)) : null);

/** What the party's scouts add to a character's initiative: { value, by }, or null. */
export const scoutedBy = (actor) => scoutBonus(explorers().map((member) => ({
  id: member.uuid, name: member.name, scouts: slugsOf(member).includes("scout"), incredible: member.itemTypes.feat.some((feat) => slugOf(feat) === "incredible-scout"),
})), actor?.uuid);

/** That bonus as the system's own modifier. A circumstance bonus: next to the "Effect: Scout" of the system only the higher counts. */
export function scoutModifiers(actor) {
  const bonus = scoutedBy(actor);
  return bonus ? [new game.pf2e.Modifier({ slug: "scout", label: game.i18n.format(`${I18N}.Exploring.ScoutBonus`, { name: bonus.by }), modifier: bonus.value, type: "circumstance" })] : [];
}

/** Whether another module raises the shield of someone who defends as a fight starts. */
export const raisesShields = () => moduleDoes("pf2e-combater", "raisePcShieldsWhenDefending") || moduleDoes("pf2e-avoid-notice", "raiseShields");

/** What a character can be set to: its own activities, then the usual ones it lacks. [{ value, label, slug, on }] */
export async function activityChoices(actor) {
  const active = new Set(activitiesOf(actor).map(({ id }) => id));
  const own = actor.itemTypes.action.filter(isActivity);
  const has = new Set(own.map(slugOf));
  const index = await game.packs.get(PACK)?.getIndex({ fields: ["system.slug"] }) ?? [];
  return [
    ...own.map((item) => ({ value: item.id, label: item.name, slug: slugOf(item), on: active.has(item.id) })),
    ...[...index].filter(({ system }) => ACTIVITIES.includes(system?.slug) && !has.has(system.slug)).map(({ uuid, name, system }) => ({ value: uuid, label: name, slug: system.slug, on: false })),
  ].sort((a, b) => a.label.localeCompare(b.label));
}

/** Sets the one activity of a character. `value` as in activityChoices(), "" for none; one it lacks is added to its sheet. */
export async function setActivity(actor, value) {
  if (!actor?.isOwner) return;
  let id = value;
  if (value && !actor.items.has(value)) {
    const source = await fromUuid(value);
    if (!source) return;
    const [item] = await actor.createEmbeddedDocuments("Item", [{ ...source.toObject(), _id: null }]);
    id = item?.id;
  }
  await actor.update({ "system.exploration": id ? [id] : [] });
}
