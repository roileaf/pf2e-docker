// The cards of a confused creature (foundry/confused.js): whom chance has it attack on its turn, and the flat check that
// can end it each time it is hurt.
import { I18N } from "../constants.js";
import { shookOff } from "../domain/confused.js";
import { signed } from "../foundry/actor-data.js";
import { cannotReach, confusedNow, pick, shakeOff, shakes, strikeAtRandom, strikeItself, undoShake } from "../foundry/confused.js";
import { contextOf } from "../foundry/roll-facts.js";
import { cardName } from "./dealt.js";
import { esc, stillImage, tip } from "./dock-view.js";
import { act, icon, result, row, since, turnCard, undo } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Confused.${key}`, data) : game.i18n.localize(`${I18N}.Confused.${key}`));
const face = () => `systems/${game.system.id}/icons/conditions/confused.webp`;
const MOST_WAYS = 3;
const MOST_FACES = 8;

/** Everyone chance could pick, whoever it got marked. A click is the GM's pick. */
const drawn = (from, target) => `<div class="docker-in-draw">${from.map(({ id, name, img }) => act("pickOne", `<img src="${esc(stillImage(img))}" alt=""><small>${esc(name)}</small>`, id === target ? "docker-on" : "", `data-pick="${esc(id)}" aria-pressed="${id === target}" ${tip(say("PickOne", { name }))}`)).join("")}</div>`;

/** `view`: { own, gm, name, target: { id, name } or null, from: [{ id, name, img }], moves, ways: [{ label, bonus }], stuck }. */
export function confusedCard(card, view) {
  const { own, gm, target } = view;
  const mine = own && !gm;
  const base = { kind: "confused", card, img: face(), mine, title: mine ? say("You") : say("Their", { name: view.name }), about: say(mine ? "YouRules" : "TheirRules") };
  const faces = gm && view.from.length > 1 ? drawn(view.from, target?.id) : "";
  const again = gm && view.from.length > 1 ? act("pickAgain", `${icon("shuffle")}${esc(say("PickAgain"))}`) : "";
  if (!own) return turnCard({ ...base, chip: say("Stuck"), rows: [row(`<em>${esc(say("StuckAt", { name: target?.name ?? "" }))}</em>`), faces, row(again)] });
  const strikes = view.ways.slice(0, MOST_WAYS).map(({ label, bonus }, at) => act(target ? "strike" : "strikeSelf", `${at ? "" : icon("dice-d20")}${esc(label)}${target && Number.isFinite(bonus) ? ` ${signed(bonus)}` : ""}`, at ? "" : "docker-in-go", `data-way="${at}"`)).join("");
  if (!target) return turnCard({ ...base, chip: say("Itself"), rows: [row(`<small>${esc(say("ItselfWhy"))}</small>`), row(strikes)] });
  const far = view.ways.length ? "" : `<em>${esc(say("TooFar", { name: target.name }))}</em>`;
  const asks = mine ? act("cannotReach", esc(say("CannotReach")), "", tip(say("CannotReachHint"))) : "";
  return turnCard({ ...base, chip: say("Attack", { name: target.name }), rows: [faces, row(view.stuck ? `<em>${esc(say("Asked"))}</em>` : `${far}${strikes}${asks}${again}`)] });
}

/** `view`: { own, name, by, outcome, total, undo }. */
export function shakeCard(card, { mine, name, by, outcome, total, undoable }) {
  const good = shookOff(outcome);
  const base = { kind: "shake", card, img: face(), mine, title: say("ShakeOff"), about: by ? say("HurtBy", { name, by }) : name };
  if (!outcome) return turnCard({ ...base, chip: say("Odds"), rows: [row(act("shake", `${icon("dice-d20")}${esc(say("Flat"))}`, "docker-in-go"))] });
  return turnCard({ ...base, chip: say(good ? "Ended" : "GoesOn"), tone: good ? "good" : "bad", rows: [row(`${result({ outcome, total })}${undoable ? undo("undoShake") : ""}`)] });
}

const tokenView = (token) => ({ id: token.id, name: cardName(token), img: token.texture?.src || token.actor.img });

function turnEntries(shows, answers) {
  const now = confusedNow(answers);
  if (!now) return [];
  const { combatant, actor, token, record, target, from, moves, ways } = now;
  const own = answers(actor);
  const gm = game.user.isGM;
  if (!own && !(gm && record.stuck)) return [];
  const id = `confused-${combatant.id}-${record.round}`;
  const key = `${id}:${actor.uuid}:${own ? "" : record.n}`;
  if (!shows(key, false)) return [];
  const card = { id, actor: actor.uuid, time: since(id) };
  // Whoever it got is among those shown.
  const faces = from.map((one) => one.token).filter((one, at) => at < MOST_FACES || one === target);
  if (target && !faces.includes(target)) faces.unshift(target);
  const view = { own, gm, name: cardName(token), target: target && tokenView(target), from: gm ? faces.map(tokenView) : [], moves, ways, stuck: record.stuck };
  const does = (action, event, button) => {
    if (action === "strike") return strikeAtRandom(now, ways[Number(button.dataset.way)], event);
    if (action === "strikeSelf") return strikeItself(now, ways[Number(button.dataset.way)], event);
    if (action === "pickAgain") return pick(combatant);
    if (action === "pickOne") return pick(combatant, button.dataset.pick);
    return action === "cannotReach" ? cannotReach(combatant) : null;
  };
  return [{ key, card, rows: [{ actor: actor.uuid, token }], does, stays: true, html: confusedCard(card, view) }];
}

/** For the cards above the dock (ui/incoming.js). */
export function confusedEntries(shows, answers) {
  return [...turnEntries(shows, answers), ...shakes().filter(({ actor }) => answers(actor)).flatMap((shake) => {
    const { message, actor, token, item, check, kept } = shake;
    const outcome = check ? contextOf(check).outcome : null;
    const id = `shake-${message.id}`;
    const key = `${id}:${actor.uuid}`;
    if (!shows(key, Boolean(outcome), `${outcome}`)) return [];
    const card = { id, actor: actor.uuid, time: check?.timestamp ?? message.timestamp };
    const undoable = Boolean(kept?.gone?.length && check.canUserModify(game.user, "update"));
    const does = (action) => (action === "shake" ? shakeOff(shake) : undoShake(shake));
    return [{ key, card, rows: [{ actor: actor.uuid, token }], does, tells: [check], settled: Boolean(outcome), html: shakeCard(card, { mine: !game.user.isGM, name: cardName(token), by: item?.name, outcome, total: check?.rolls[0]?.total, undoable }) }];
  })];
}
