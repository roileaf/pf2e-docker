// The line for a flat check on an attack's card, and the card of what one disrupted: a spell lost while grabbed. They stand
// with the others above the dock (ui/incoming.js).
import { I18N } from "../constants.js";
import { countAnyway, disruptions, doAnyway } from "../foundry/flat-check.js";
import { esc } from "./dock-view.js";
import { act, icon, inCards, row, turnCard } from "./turn-card.js";

export const flatSay = (key, data) => (data ? game.i18n.format(`${I18N}.Flat.${key}`, data) : game.i18n.localize(`${I18N}.Flat.${key}`));
const conditionName = (slug) => game.i18n.localize(CONFIG.PF2E.conditionTypes[slug]);

/** "Concealed: flat check DC 5", with its result or the button that rolls it. `flat`: as flatOf() has it. */
export function flatLine({ why, dc, state, total, counts }) {
  const good = state === "passed" && !counts;
  const result = state === "open" ? act("rollFlat", `${icon("dice-d20")}${esc(inCards("RollFlat"))}`, "docker-in-go")
    : `<b class="docker-in-${good ? "good" : "bad"}" data-degree="${good ? "success" : "failure"}">${esc(total ?? "")} ${esc(inCards(`Degree.${good ? "success" : "failure"}`))}</b>${counts ? `<small>${esc(flatSay("Counts"))}</small>` : ""}`;
  return `<div class="docker-in-row docker-in-line docker-in-flat"><img src="systems/${game.system.id}/icons/conditions/${esc(why)}.webp" alt=""><span>${esc(flatSay("Line", { why: conditionName(why), dc }))}</span>${result}</div>`;
}

export const countButton = () => `<span class="docker-in-grow"></span>${act("countAnyway", esc(flatSay("Count")))}`;

/** `view`: { gm, mine, name }. */
export function disruptedCard(card, { about, total, counts }, { gm, mine, name }) {
  const does = counts ? act("doAnyway", esc(flatSay(about.kind === "spell" ? "Cast" : "Do")), "docker-in-go")
    : `<small>${esc(flatSay(about.kind === "spell" ? "SpellLost" : "ActionLost"))}</small>${gm ? countButton() : ""}`;
  return turnCard({
    kind: "flat", card, img: about.img, title: about.name, about: about.by ? flatSay("HeldBy", { name, by: about.by }) : name,
    chip: about.why === "grabbed" ? game.i18n.localize("PF2E.TraitManipulate") : conditionName(about.why), mine, tone: counts ? "" : "bad",
    rows: [flatLine({ ...about, total, counts, state: "failed" }), row(does)],
  });
}

export function disruptedEntries(shows, answers, linger) {
  const gm = game.user.isGM;
  return disruptions().flatMap((lost) => {
    const { message, actor, token, about, counts, run } = lost;
    // Counted, and done or for its player to do: nothing left to say here.
    if ((!gm && !answers(actor)) || (counts && !run)) return [];
    const card = { id: `flat-${about.id}`, actor: actor.uuid, message };
    const key = `${card.id}:${actor.uuid}`;
    const settled = !counts;
    if (!shows(key, settled, String(counts), linger)) return [];
    const does = (action) => (action === "countAnyway" ? countAnyway(message) : action === "doAnyway" ? doAnyway(lost) : undefined);
    return [{ key, card, rows: [{ actor: actor.uuid, token }], does, settled, html: disruptedCard(card, lost, { gm, mine: !gm, name: token.name }) }];
  });
}
