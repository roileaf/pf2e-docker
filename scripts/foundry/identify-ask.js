// A player asks the GM to identify something they carry. The request is kept on the character, so both sides see the same;
// the check stays with the GM, who answers from PF2e's own window or Toolbelt's.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { breakNow, choiceOf, noteChoice } from "./break.js";
import { openIdentify } from "./identify.js";
import { momentOf } from "./moment.js";

const FLAG = "identify";
const MAX_AGE = 24 * 60 * 60 * 1000;

/** It takes 10 minutes: not in a fight. */
export const mayIdentify = (actor) => momentOf(actor) === "explore";

/** What a character asked about: [{ actor, item, at, was, no }]. */
export const asksOf = (actor) => Object.entries(actor?.flags?.[MODULE_ID]?.[FLAG] ?? {}).flatMap(([id, ask]) => {
  const item = actor.items.get(id);
  return item && ask && Date.now() - ask.at < MAX_AGE ? [{ actor, item, ...ask }] : [];
});

export const forgetAsk = ({ actor, item }) => actor.unsetFlag(MODULE_ID, `${FLAG}.${item.id}`);
/** The GM's "not identified": the player's card says so. */
export const turnDown = ({ actor, item }) => actor.setFlag(MODULE_ID, `${FLAG}.${item.id}.no`, true);

/** The magnifying glass on an item. */
export async function askIdentify(actor, item) {
  if (!actor?.isOwner || item?.isIdentified !== false) return undefined;
  const warn = (key) => void ui.notifications.warn(game.i18n.localize(`${I18N}.Identify.${key}`));
  if (!mayIdentify(actor)) return warn("NotInFight");
  // In a break it is what the character does with it.
  const now = breakNow();
  if (now?.step === "open" && now.members.includes(actor.uuid) && !choiceOf(actor, now)) await noteChoice(actor, "identify", { detail: item.name, item: item.uuid });
  else if (!game.user.isGM) {
    if (!setting("incomingEnabled") || !setting("incomingShow")) return warn("CardsOff");
    if (!game.users.activeGM) return warn("NoGm");
    await actor.setFlag(MODULE_ID, `${FLAG}.${item.id}`, { at: Date.now(), was: item.name, no: false });
  }
  if (game.user.isGM) await openIdentify(item);
  return undefined;
}
