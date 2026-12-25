// The cards of an item a player asks the GM to identify, outside a 10-minute break.
import { I18N } from "../constants.js";
import { asksOf, forgetAsk, turnDown } from "../foundry/identify-ask.js";
import { openIdentify } from "../foundry/identify.js";
import { esc } from "./dock-view.js";
import { act, icon, row, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Identify.${key}`, data) : game.i18n.localize(`${I18N}.Identify.${key}`));

/** A player's card. The name is the one players see, until the item is identified. */
export function askCard(card, { actor, item, was, no }) {
  const base = { kind: "identify", card, img: item.img, mine: true, title: item.name, rows: [] };
  if (item.isIdentified) return turnCard({ ...base, tone: "good", about: say("ItWas", { name: was }), chip: say("Identified") });
  return turnCard({ ...base, about: say("Does", { name: actor.name }), chip: say(no ? "NotIdentified" : "Waiting") });
}

/** The GM's card. */
export const askGmCard = (card, { actor, item }) => turnCard({ kind: "identify", card, img: item.img, title: say("Title", { name: item.name }), about: say("Asks", { name: actor.name }), chip: say("Minutes"), rows: [
  row(`${act("identify", `${icon("magnifying-glass")}${esc(say("Identify"))}`, "docker-in-go")}${act("turnDown", esc(say("NotIdentified")))}`),
] });

/** For the cards above the dock (ui/incoming.js). */
export function askEntries(shows, answers, linger) {
  const { isGM } = game.user;
  return game.actors.filter((actor) => actor.flags?.["pf2e-docker"]?.identify && (isGM || answers(actor))).flatMap(asksOf).flatMap((ask) => {
    const { actor, item, at, no } = ask;
    const done = Boolean(no || item.isIdentified);
    if (isGM && done) return [];
    const card = { id: `ask-${item.id}-${at}`, actor: actor.uuid, time: at, name: item.name };
    const key = `${card.id}:${done}`;
    if (!shows(key, done, "", linger)) return [];
    const does = (action) => ({ identify: () => openIdentify(item), turnDown: () => turnDown(ask) })[action]?.();
    // A player who closes it no longer asks.
    return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, settled: done, ...(isGM ? {} : { close: () => forgetAsk(ask) }), html: isGM ? askGmCard(card, ask) : askCard(card, ask) }];
  });
}
