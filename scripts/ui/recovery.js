// The card of a dying character's turn: what the recovery check can do, the roll, and Hero Points. It stands with the
// others above the dock (ui/incoming.js); the GM's says who it waits for.
import { I18N } from "../constants.js";
import { odds, resultOf, waits, worsens } from "../domain/recovery.js";
import { acceptRecovery, canReroll, recoveries, rerollRecovery, rollRecoveryAndApply, stabilize, undoRecovery } from "../foundry/recovery.js";
import { esc, stillImage, tip, tipName } from "./dock-view.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Recovery.${key}`, data) : game.i18n.localize(`${I18N}.Recovery.${key}`));
const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const act = (action, words, cls = "", attrs = "") => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${words}</button>`;
const DEGREE = `${I18N}.Incoming.Degree`;

const stateName = ({ to, ended }) => (ended ? say(ended === "dead" ? "Dead" : "Stable") : say("Dying", { n: to }));
const oddsHtml = (life) => `<div class="docker-in-odds">${odds(life).map((span) => `<span class="${span.to > life.dying ? "docker-in-bad" : "docker-in-good"}"><small>${span.low === span.high ? span.low : `${span.low}–${span.high}`}</small> ${esc(stateName(span))}</span>`).join("")}</div>`;
const pips = (n, max) => `<span class="docker-dying">${Array.from({ length: max }, (_, i) => `<i class="docker-dying-pip${i < n ? " docker-on" : ""}"></i>`).join("")}</span>`;
const result = ({ outcome, total }) => `<b class="${worsens(outcome) ? "docker-in-bad" : "docker-in-good"}" data-degree="${outcome}">${esc(total)} ${esc(game.i18n.localize(`${DEGREE}.${outcome}`))}</b>`;
const points = (n) => say(n === 1 ? "OnePoint" : "AllPoints", { n });

/** What became of it, in words. */
function endText({ from, to, ended }, { wounded }) {
  if (ended === "stable") return say(wounded ? "OutWounded" : "Out", { n: wounded });
  return say(ended || to > from ? "Went" : "GoesOn", { from, to });
}

/** `view`: { own, name, img, reroll, waiting }. `own`: the one who rolls; the GM's card otherwise. */
export function recoveryCard({ card, record, life }, view) {
  const { step } = record;
  const dead = record.ended === "dead";
  const stable = record.ended === "stable";
  let does;
  if (step === "done") {
    does = `${record.hero ? `<b class="docker-in-good">${esc(say("Stabilized"))}</b>` : result(record)}<small>${esc(endText(record, life))}</small>`;
    if (dead && view.gm) does += `<span class="docker-in-grow"></span>${act("undoRecovery", `${icon("rotate-left")}${esc(game.i18n.localize(`${I18N}.Incoming.Undo`))}`)}`;
  } else if (step === "held") {
    const next = resultOf(record.outcome, life);
    const accept = act("accept", esc(next.ended ? say(next.ended === "dead" ? "AcceptDeath" : "AcceptStable") : say("Accept", { state: stateName(next) })), worsens(record.outcome) ? "" : "docker-in-go");
    does = result(record);
    if (view.own && waits(record.outcome, life.heroPoints)) {
      if (view.reroll) does += act("rerollRecovery", `${icon("hand-sparkles")}${esc(say("Reroll"))}`, "docker-in-go");
      does += act("stabilize", `${icon("hand-sparkles")}${esc(say("Stabilize", { points: points(life.heroPoints) }))}`, "", tip(say("StabilizeHint")));
    } else if (!view.own && waits(record.outcome, life.heroPoints)) does += `<em>${esc(say("MayUse", { name: view.name }))}</em>`;
    does += accept;
  } else if (view.own) {
    does = act("recover", `${icon("dice-d20")}${esc(say("Roll", { dc: life.dc }))}`, "docker-in-go");
    if (life.heroPoints) does += act("stabilize", `${icon("hand-sparkles")}${esc(say("Stabilize", { points: points(life.heroPoints) }))}`, "", tip(say("StabilizeHint")));
  } else {
    does = `<em>${esc(say("Waiting", { name: view.name }))}</em>${act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(card.actor)}"`)}${act("recover", `${icon("dice-d20")}${esc(say("RollFor"))}`)}`;
  }
  const title = view.own && !dead ? say("Title") : say(dead ? "HasDied" : stable ? "IsStable" : "IsDying", { name: view.name });
  const about = (view.own
    ? [view.name, life.wounded && !stable ? say("Wounded", { n: life.wounded }) : ""]
    : [step === "roll" ? say("Check", { dc: life.dc }) : say("Title"), !record.ended && life.heroPoints ? say(life.heroPoints === 1 ? "OnePoint" : "Points", { n: life.heroPoints }) : ""]).filter(Boolean).join(" · ");
  const shown = step === "done" ? record.to : life.dying;
  const chip = stable ? `<span class="docker-in-chip">${esc(say("Stable"))}</span>` : `<span class="docker-in-chip docker-in-dying">${esc(say("Dying", { n: shown }))}${pips(shown, life.max)}</span>`;
  return `<article class="docker-in-card ${view.own ? "docker-in-mine" : ""}${stable ? " docker-in-stable" : ""}" data-kind="dying" data-card="${esc(card.id)}" data-actor="${esc(card.actor)}"><div class="docker-in-row"><img src="${esc(stillImage(view.img))}" alt=""><div class="docker-in-name"><b>${esc(title)}</b><small>${esc(about)}</small></div>${chip}<button type="button" class="docker-in-x" data-in="dismiss" ${tipName(say("Dismiss"))}>${icon("xmark")}</button></div>${step === "roll" && view.own ? oddsHtml(life) : ""}<div class="docker-in-row">${does}</div></article>`;
}

/** For the cards above the dock. `shows(key, done, mark, linger)`: whether one is still up; `answers(actor)`: whether this user rolls. */
export function recoveryEntries(shows, answers, undoFor) {
  return recoveries().flatMap(({ actor, token, record, life }) => {
    const own = answers(actor);
    if (!own && !game.user.isGM) return [];
    const card = { id: `dying-${record.turn}`, actor: actor.uuid, time: record.at, name: say("Title"), reminder: "Recovery" };
    const key = `${card.id}:${actor.uuid}`;
    if (!shows(key, record.step === "done", `${record.total}${record.outcome}`, record.ended === "dead" ? undoFor : undefined)) return [];
    const view = { own, gm: game.user.isGM, name: token.name, img: actor.img, reroll: canReroll(actor, record) };
    return [{ key, card, rows: [{ actor: actor.uuid, token }], recovers: actor, tells: [record.message], settled: record.step === "done", html: recoveryCard({ card, record, life }, view) }];
  });
}

export async function recoveryClick({ recovers: actor }, action, event) {
  if (action === "recover") await rollRecoveryAndApply(actor, event);
  else if (action === "rerollRecovery") await rerollRecovery(actor);
  else if (action === "accept") await acceptRecovery(actor);
  else if (action === "stabilize") await stabilize(actor);
  else if (action === "undoRecovery") await undoRecovery(actor);
}
