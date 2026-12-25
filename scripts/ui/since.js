// The card at the start of a character's turn: what happened to it since the last one (foundry/since.js).
import { I18N } from "../constants.js";
import { sinceNow } from "../foundry/since.js";
import { esc, stillImage } from "./dock-view.js";
import { icon, since, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Since.${key}`, data) : game.i18n.localize(`${I18N}.Since.${key}`));

function line({ kind, amount, by, what, name, img, times, other, more }) {
  const hurt = amount > 0;
  const plain = kind === "hp" ? say(other ? "Other" : hurt ? "Damage" : "Healing") : name;
  const title = by || what || plain;
  const about = kind === "hp" ? [by ? what : "", times > 1 ? say("Times", { n: times }) : ""].filter(Boolean).join(" · ") : "";
  const side = kind === "hp" ? `<b class="docker-in-${hurt ? "bad" : "good"}">${hurt ? "−" : "+"}${Math.abs(amount)} ${esc(say("Hp"))}</b>`
    : kind === "gained" ? `<b class="docker-in-bad">${esc(say(more ? "Worse" : "New"))}</b>`
      : `<b class="${kind === "over" ? "docker-in-good" : "docker-in-plain"}">${esc(say("Ended"))}</b>`;
  const face = img ? `<img src="${esc(stillImage(img))}" alt="">` : icon(kind === "hp" && !hurt ? "heart" : "burst");
  return `<div class="docker-in-row docker-in-who">${face}<span>${esc(title)}${about ? `<small>${esc(about)}</small>` : ""}</span>${side}</div>`;
}

/** `view`: { name, img, hp: { value, max }, first, round, rows }. */
export const sinceCard = (card, { name, img, hp, first, round, rows }) => turnCard({
  kind: "since", card, img, mine: true, title: say(first ? "First" : "Title"), about: say("Who", { name, n: hp.value, max: hp.max }), chip: say("Round", { n: round }),
  rows: [`<div class="docker-in-list">${rows.map(line).join("")}</div>`],
});

/** For the cards above the dock (ui/incoming.js). */
export function sinceEntries(shows, mine) {
  return sinceNow(mine).flatMap(({ actor, turn, first, round, rows }) => {
    const key = `since:${turn}`;
    if (!shows(key, false)) return [];
    const card = { id: key, actor: actor.uuid, time: since(key), name: say("Title") };
    const { value, max } = actor.system.attributes.hp;
    return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], html: sinceCard(card, { name: actor.name, img: actor.img, hp: { value, max }, first, round, rows }) }];
  });
}
