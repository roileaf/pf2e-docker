// The card of a Strike that hit, with its damage roll, and of one that missed, while a Hero Point can still change it. It
// stands with the others above the dock (ui/incoming.js).
import { I18N } from "../constants.js";
import { attackOffer, isHit, missedBy } from "../domain/attacks.js";
import { attacks, rollAttackDamage, rollsDamageItself } from "../foundry/attacks.js";
import { nameHidden } from "../foundry/creature.js";
import { countAnyway, flatOf, rollFlat } from "../foundry/flat-check.js";
import { rerollsOf, seesDc, seesDegree } from "../foundry/incoming.js";
import { isPaired } from "../foundry/paired.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";
import { countButton, flatLine, flatSay } from "./flat-check.js";
import { reactionUsedBy } from "./reactions.js";
import { act, icon, inCards, row, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Attack.${key}`, data) : game.i18n.localize(`${I18N}.Attack.${key}`));
/** Hit or Miss, as the system's own card says it. */
const degreeName = (outcome) => game.i18n.localize(`PF2E.Check.Result.Degree.Attack.${outcome}`);
const REROLL_ICONS = { "hero-points": "hand-sparkles", "mythic-points": "star" };

/** `view`: { offer, known, by, from, to, rerolls, mine, flat, gm }: `by` is how much it missed by, where that may be known; `flat`: as flatOf() has it, or null. */
export function attackCard(card, attack, { offer, known, by, from, to, rerolls, mine, flat = null, gm = false }) {
  const failed = offer.flat === "failed";
  const hit = isHit(attack.outcome);
  const mark = attack.rerolled ? `<i class="fa-solid fa-${REROLL_ICONS[attack.rerolledWith] ?? "dice"} docker-in-rerolled" inert></i>` : "";
  // Its color would tell what they may not know.
  const total = failed ? `<b class="docker-in-void">${mark}${esc(attack.total)}${known ? ` ${esc(degreeName(attack.outcome))}` : ""}</b>` : known ? `<b class="docker-in-${hit ? "good" : "bad"}" data-degree="${attack.outcome}">${mark}${esc(attack.total)} ${esc(degreeName(attack.outcome))}</b>` : `<b>${mark}${esc(attack.total)}</b>`;
  const left = ({ resource, left: n }) => inCards(`Left.${resource}.${n === 1 ? "One" : "Many"}`, { n });
  const does = [
    total,
    failed ? `<small>${esc(flatSay("Misses"))}</small>${gm ? countButton() : ""}` : "",
    offer.flat === "roll" && known ? `<small>${esc(flatSay("Then"))}</small>` : "",
    offer.damage ? act("rollDamage", `${icon("dice-d20")}${esc(inCards("RollDamage"))}`, "docker-in-go") : "",
    ...(offer.reroll ? [
      ...rerolls.map((entry) => act("reroll", `${icon(REROLL_ICONS[entry.resource])}${esc(inCards(`Reroll.${entry.resource}`))}`, "docker-in-go", `data-resource="${esc(entry.resource)}"`)),
      act("dismiss", esc(inCards("Keep"))), `<small>${esc(rerolls.map(left).join(" · "))}</small>`,
    ] : []),
  ].join("");
  return turnCard({ kind: known ? "attack" : "attack-hidden", card, img: attack.img, title: attack.reactionName || attack.name || inCards("AHit"), about: to ? inCards("At", { who: from, target: to }) : from, chip: known && by ? say("MissedBy", { n: by }) : attack.reaction ? say("AsReaction") : inCards("AHit"), mine, tone: failed ? "bad" : known && hit && !offer.flat ? "good" : "", rows: [flat && (flat.state !== "open" || offer.flat) ? flatLine(flat) : "", row(does)] });
}

/** `linger`: how long one that a flat check stopped stays. */
export function attackEntries(shows, answers, linger) {
  const mode = setting("strikeRerolls");
  const known = seesDegree();
  const everyHit = Boolean(setting("hitDamage")) && !rollsDamageItself();
  return attacks().flatMap((found) => {
    const { actor, token, target, message } = found;
    // Part of a Flurry of Blows or the like: it is on that card.
    if (isPaired(message)) return [];
    const flat = flatOf(message);
    const gm = game.user.isGM;
    // The GM has the last word on a flat check that failed, a player's too.
    if (!answers(actor) && !(gm && flat?.state === "failed")) return [];
    const attack = { ...found, reaction: found.reaction && Boolean(setting("reactionCards")) };
    const rerolls = mode === "off" || !message.isRerollable ? [] : rerollsOf({ token: { actor }, save: { message, rerolled: attack.rerolled } });
    const offer = attackOffer({ ...attack, rerolled: attack.rerolled && mode !== "off", flat: flat?.state ?? null, counts: Boolean(flat?.counts) }, { known, rerolls: rerolls.length, always: mode === "always", everyHit });
    if (!offer) return [];
    const card = { id: `attack-${attack.id}`, actor: actor.uuid, message };
    const key = `${card.id}:${actor.uuid}`;
    const settled = !offer.reroll && !offer.damage && offer.flat !== "roll";
    if (!shows(key, settled, `${attack.outcome}${flat?.state ?? ""}`, offer.flat ? linger : undefined)) return [];
    const nameOf = (side) => (!side ? "" : game.user.isGM || !nameHidden(side.token) ? side.token.name : "");
    if (attack.reaction) attack.reactionName = reactionUsedBy(actor);
    const does = (action, event, button) => {
      if (action === "rollFlat") return rollFlat(message);
      if (action === "countAnyway") return countAnyway(flat.check);
      if (action === "rollDamage") return rollAttackDamage(attack, event);
      return action === "reroll" ? game.pf2e.Check.rerollFromMessage(message, { resource: button.dataset.resource }) : undefined;
    };
    const by = seesDc({ caster: target?.actor }) ? missedBy(attack) : null;
    return [{ key, card, rows: [{ actor: actor.uuid, token }], also: target ? [{ actor: target.actor.uuid, token: target.token }] : [], does, tells: [flat?.check], settled, html: attackCard(card, attack, { flat, gm, offer, known, by, from: nameOf({ token }) || token.name, to: nameOf(target), rerolls, mine: !game.user.isGM }) }];
  });
}
