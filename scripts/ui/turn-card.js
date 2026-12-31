// What the cards of a creature's turn have in common (ui/escape.js, ui/held-actions.js): the head with a picture, a
// title and a tag, then what can be done. They stand with the others above the dock (ui/incoming.js).
import { I18N } from "../constants.js";
import { esc, stillImage, tipName } from "./dock-view.js";

export const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
export const act = (action, words, cls = "", attrs = "") => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${words}</button>`;
export const inCards = (key, data) => (data ? game.i18n.format(`${I18N}.Incoming.${key}`, data) : game.i18n.localize(`${I18N}.Incoming.${key}`));
const GOOD = new Set(["success", "criticalSuccess"]);

/** "24 success", in its color. */
export const result = ({ outcome, total }) => `<b class="${GOOD.has(outcome) ? "docker-in-good" : "docker-in-bad"}" data-degree="${outcome}">${esc(total ?? "")} ${esc(inCards(`Degree.${outcome}`))}</b>`;
export const undo = (action) => `<span class="docker-in-grow"></span>${act(action, `${icon("rotate-left")}${esc(inCards("Undo"))}`)}`;

/** `tone`: "good" or "bad" once it is settled. `side`: HTML beside the title. `rows`: HTML, a row each. */
export const turnCard = ({ kind, card, img, title, about, chip, mine, tone = "", side = "", rows }) => `<article class="docker-in-card${mine ? " docker-in-mine" : ""}${tone ? ` docker-in-tone-${tone}` : ""}" data-kind="${kind}" data-card="${esc(card.id)}" data-actor="${esc(card.actor)}"><div class="docker-in-row"><img src="${esc(stillImage(img))}" alt=""><div class="docker-in-name"><b>${esc(title)}</b><small>${esc(about)}</small></div>${chip ? `<span class="docker-in-chip">${esc(chip)}</span>` : ""}${side}${act("dismiss", icon("xmark"), "docker-in-x", tipName(inCards("Dismiss")))}</div>${rows.filter(Boolean).join("")}</article>`;
export const row = (html) => (html ? `<div class="docker-in-row">${html}</div>` : "");

const seen = new Map();
/** When a card that isn't in the chat was first there. */
export function since(id) {
  if (!seen.has(id)) seen.set(id, Date.now());
  return seen.get(id);
}
