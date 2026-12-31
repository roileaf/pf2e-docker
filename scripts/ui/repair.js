// The cards of Repair and Refocus, for whoever does them.
import { I18N } from "../constants.js";
import { repairOdds } from "../domain/repair.js";
import { signed } from "../foundry/actor-data.js";
import { breakNow } from "../foundry/break.js";
import { focusOf, refocus, refocusedNow, undoRefocus } from "../foundry/refocus.js";
import { againRepair, itemHp, mayRepair, mayRerollRepair, repairCheck, repairsNow, rerollRepair, rollRepair, undoRepair } from "../foundry/repair.js";
import { esc } from "./dock-view.js";
import { act, icon, inCards, result, row, turnCard, undo } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Repair.${key}`, data) : game.i18n.localize(`${I18N}.Repair.${key}`));
const focusSay = (key, data) => (data ? game.i18n.format(`${I18N}.Refocus.${key}`, data) : game.i18n.localize(`${I18N}.Refocus.${key}`));

export const itemBar = ({ value, max, bt }) => `<div class="docker-in-hp docker-in-item-hp"><i class="${value <= bt ? "docker-in-broken" : ""}" style="width:${Math.round((value / max) * 100)}%"></i></div><strong>${esc(say("HpOf", { n: value, max }))}</strong>`;

const oddsHtml = (check) => `<div class="docker-in-odds">${repairOdds(check).map(({ low, high, harm, heal }) => `<span class="${harm ? "docker-in-bad" : heal ? "docker-in-good" : ""}"><small>${low === high ? low : `${low}–${high}`}</small> ${esc(harm ? say("Harm") : heal ? say("Hp", { n: `+${heal}` }) : say("Nothing"))}</span>`).join("")}</div>`;
const stateOf = (hp) => say(hp.destroyed ? "Destroyed" : hp.value <= hp.bt ? "Broken" : "Damaged");

/** `view`: { name, img, hp: { value, max, bt, destroyed }, check, reroll, again }. */
export function repairCard(card, record, view) {
  const { name, img, hp, check } = view;
  const base = { kind: "repair", card, img, mine: true };
  if (record.step === "roll") {
    const about = [say(check.quick ? "Minute" : "TenMinutes"), say("Dc", { dc: check.dc })].join(" · ");
    return turnCard({ ...base, title: say("Title", { name }), about, chip: stateOf(hp), rows: [
      row(`${itemBar(hp)}<small>${esc(say("BrokenAt", { n: hp.bt }))}</small>`),
      oddsHtml(check),
      row(`${act("repair", `${icon("dice-d20")}${esc(say("Crafting"))} ${signed(check.mod)}`, "docker-in-go")}${check.kit ? "" : `<small>${esc(say("NoKit"))}</small>`}`),
    ] });
  }
  const { outcome, from, to, harm, hardness } = record;
  const now = { ...hp, value: to, destroyed: to <= 0 };
  const about = `${say("Crafting")} · ${say("Dc", { dc: check.dc })}`;
  const reroll = view.reroll ? act("rerollRepair", `${icon("hand-sparkles")}${esc(say("Reroll"))}`) : "";
  if (to > from) return turnCard({ ...base, tone: "good", title: say("Repaired", { name }), about, chip: to > hp.bt ? say("Fixed") : stateOf(now), rows: [row(`${result(record)}${itemBar(now)}<b class="docker-in-good">+${to - from}</b>${undo("undoRepair")}`)] });
  if (outcome === "criticalFailure") {
    const lost = Math.max(0, harm - hardness);
    return turnCard({ ...base, tone: "bad", title: say(now.destroyed ? "IsDestroyed" : lost ? "IsDamaged" : "Withstood", { name }), about, chip: stateOf(now), rows: [row(`${result(record)}${itemBar(now)}<b class="docker-in-bad" data-tooltip="${esc(say("LessHardness"))}">${harm} − ${hardness} = ${lost}</b>${reroll}${lost ? undo("undoRepair") : ""}`)] });
  }
  const again = view.again ? act("againRepair", `${icon("dice-d20")}${esc(say(check.quick ? "AgainQuick" : "Again"))}`, "docker-in-go") : "";
  return turnCard({ ...base, title: say(hp.value <= hp.bt ? "StillBroken" : "StillDamaged", { name }), about, chip: stateOf(hp), rows: [row(`${result(record)}<small>${esc(say("NothingHappens"))}</small>${again}${reroll}`)] });
}

/** For the cards above the dock (ui/incoming.js). */
export function repairEntries(shows, undoFor) {
  return repairsNow().flatMap(({ record, actor, item }) => {
    const done = record.step === "done";
    if (!done && !mayRepair(actor)) return [];
    const card = { id: record.id, actor: actor.uuid, time: record.at, name: item.name };
    const key = `${record.id}:${actor.uuid}`;
    const reroll = done && mayRerollRepair(actor, record);
    // A failure waits for what can still be done about it.
    if (!shows(key, done && !reroll, `${record.total}${record.outcome}`, undoFor)) return [];
    const view = { name: item.name, img: item.img, hp: itemHp(item), check: repairCheck(actor, item), reroll, again: mayRepair(actor) && !breakNow() };
    const does = (action, event) => ({ repair: () => rollRepair(record, event), rerollRepair: () => rerollRepair(record), againRepair: () => againRepair(record), undoRepair: () => undoRepair(record) })[action]?.();
    return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, tells: [record.message], settled: done, html: repairCard(card, record, view) }];
  });
}

export const focusPips = ({ value, max }) => `<span class="docker-spell-slots">${Array.from({ length: max }, (_, i) => `<i class="docker-slot${i < value ? " docker-full" : ""}"></i>`).join("")}</span>`;

/** `view`: { name, img, focus: { value, max }, again }. */
export function refocusCard(card, view) {
  const { name, img, focus } = view;
  const again = view.again && focus.value < focus.max ? act("refocusAgain", `${icon("spa")}${esc(focusSay("Again"))}`, "docker-in-go") : "";
  return turnCard({ kind: "refocus", card, img, mine: true, title: focusSay("Done", { name }), about: focusSay("TenMinutes"), chip: "+1", rows: [row(`${focusPips(focus)}<strong>${esc(focusSay("Points", { n: focus.value, max: focus.max }))}</strong><span class="docker-in-grow"></span>${again}${act("undoRefocus", `${icon("rotate-left")}${esc(inCards("Undo"))}`)}`)] });
}

export function refocusEntries(shows, undoFor) {
  return refocusedNow().flatMap(({ record, actor }) => {
    const card = { id: record.id, actor: actor.uuid, time: record.at, name: actor.name };
    const key = `${record.id}:${actor.uuid}`;
    if (!shows(key, true, "", undoFor)) return [];
    const does = (action) => (action === "refocusAgain" ? refocus(actor) : action === "undoRefocus" ? undoRefocus(record) : null);
    return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, settled: true, html: refocusCard(card, { name: actor.name, img: actor.img, focus: focusOf(actor), again: mayRepair(actor) && !breakNow() }) }];
  });
}
