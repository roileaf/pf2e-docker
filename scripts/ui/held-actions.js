// Aid and Ready: the menus to get them ready on your turn, and the cards that offer them when their time comes.
import { I18N } from "../constants.js";
import { aidOdds } from "../domain/aid.js";
import { signed } from "../foundry/actor-data.js";
import { flyingRoll } from "../foundry/dice.js";
import { aidChecks, aids, allies, letReadiedGo, prepareAid, readied, readyAction, readyChoices, rollAid, setAidDc, useReadied } from "../foundry/held-actions.js";
import { reactionSpent } from "../foundry/incoming.js";
import { esc, stillImage, tip, tipName } from "./dock-view.js";
import { itemHtml, openMenu, pickRow } from "./menu.js";
import { act, icon, inCards, result, row, since, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Held.${key}`, data) : game.i18n.localize(`${I18N}.Held.${key}`));
const bonusText = (n) => (n ? signed(n).replace("-", "−") : say("NoHelp"));
const tone = (n) => (n > 0 ? "good" : n < 0 ? "bad" : "");

/* Aid */

/** Whom to help, for an action. `other`: Aid without preparing, as before. */
export function aidMenu(anchor, combatant, { other, done }) {
  const list = allies(combatant);
  if (!list.length) return false;
  openMenu(anchor, {
    title: say("AidTitle"),
    cls: "docker-ask-menu",
    body: () => `${list.map(({ actor, token, next }, i) => pickRow({ value: String(i), img: token.texture?.src || actor.img, name: token.name, tag: next ? `<i class="docker-ask-tag">${esc(say("ActsNext"))}</i>` : undefined })).join("")}${itemHtml({ value: "other", label: say("AidNow") })}`,
    onPick: (value) => (value === "other" ? other() : done(prepareAid(combatant, list[Number(value)]))),
  });
  return true;
}

/** Every check to Aid with, for "Other…" and the dock's own Aid button. */
export function aidCheckMenu(anchor, combatant, onRoll = () => {}) {
  const { skills, strikes } = aidChecks(combatant.actor);
  openMenu(anchor, {
    title: game.i18n.localize("PF2E.Actions.Aid.Title"),
    cls: "docker-menu-grid",
    items: [...skills, ...strikes].map(({ value, label, mod, strike }) => ({ value, label: `${label} ${signed(mod)}`, icon: strike ? "fa-solid fa-sword" : "", cls: strike ? "docker-aid-strike" : "" })),
    onPick: (value, event) => onRoll(rollAid(combatant, value, event)),
  });
}

const oddsHtml = (check, dc) => `<div class="docker-in-odds">${aidOdds({ ...check, dc }).map(({ low, high, bonus }) => `<span class="${tone(bonus) ? `docker-in-${tone(bonus)}` : ""}"><small>${low === high ? low : `${low}–${high}`}</small> ${esc(bonusText(bonus))}</span>`).join("")}</div>`;

/** `view`: { role: "helper" | "ally" | "gm", name, img, ally: { name, img }, checks, spent }. */
export function aidCard(card, record, view) {
  const { role, name, ally } = view;
  const done = record.step === "done";
  const chip = done ? bonusText(record.bonus) : say(role === "gm" ? "Aid" : "PreparedChip");
  const base = { kind: "aid", card, chip, mine: role !== "gm", tone: done ? tone(record.bonus) : "" };
  if (role === "ally") {
    return turnCard({ ...base, img: view.img, title: say(record.bonus > 0 ? "AidsYou" : "HindersYou", { name }), about: say("AddedByItself"), rows: [row(`<b class="docker-in-${tone(record.bonus)}">${esc(say("Circumstance", { bonus: bonusText(record.bonus) }))}</b><small>${esc(say("OnYourNext"))}</small>`)] });
  }
  if (done) {
    return turnCard({ ...base, img: role === "gm" ? view.img : ally.img, title: role === "gm" ? say("Aided", { name, ally: ally.name }) : say("AidAlly", { name: ally.name }), about: [record.how, say("DcIs", { dc: record.dc })].filter(Boolean).join(" · "), rows: [row(`${result(record)}<small>${esc(record.bonus ? say("Has", { name: ally.name, bonus: bonusText(record.bonus) }) : say("Nothing"))}</small>`)] });
  }
  if (role === "gm") {
    return turnCard({ ...base, img: view.img, title: say("ReadyToAid", { name, ally: ally.name }), about: say("UsuallyDc"), rows: [row(`<small>${esc(say("Dc"))}</small>${act("dcDown", "−", "", `aria-label="${esc(say("DcDown"))}"`)}<strong>${record.dc}</strong>${act("dcUp", "+", "", `aria-label="${esc(say("DcUp"))}"`)}<span class="docker-in-grow"></span>${act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(card.actor)}"`)}`)] });
  }
  const { skills, strikes } = view.checks;
  const offered = [...skills.slice(0, 2), ...strikes.slice(0, 1)];
  const buttons = offered.map(({ value, label, mod, strike }, i) => act("aid", `${i ? "" : icon("dice-d20")}${esc(strike ? say("Strike") : label)} ${signed(mod)}`, i ? "" : "docker-in-go", `data-way="${esc(value)}"`)).join("");
  return turnCard({ ...base, img: ally.img, title: say("AidAlly", { name: ally.name }), about: say("YourReaction", { dc: record.dc }), rows: [
    offered.length ? oddsHtml(offered[0], record.dc) : "",
    row(`${buttons}${act("aidOther", esc(say("Other")))}${view.spent ? `<em>${esc(inCards("ReactionSpent"))}</em>` : ""}`),
  ] });
}

/** For the cards above the dock (ui/incoming.js). */
export function aidEntries(shows, answers) {
  return aids().flatMap(({ combatant, record, ally }) => {
    const { actor, token } = combatant;
    const helper = answers(actor);
    const helped = !helper && record.step === "done" && record.bonus !== 0 && answers(ally) && !game.user.isGM;
    const role = helper ? "helper" : helped ? "ally" : game.user.isGM ? "gm" : null;
    if (!role) return [];
    const done = record.step === "done";
    const id = `aid-${combatant.id}-${record.round}`;
    const card = { id, actor: actor.uuid, time: record.at || since(id), name: say("Aid"), what: record.name, reminder: "Aid" };
    const key = `${id}:${actor.uuid}`;
    if (!shows(key, done, `${record.total}${record.outcome}`)) return [];
    const view = { role, name: token.name, img: actor.img, ally: { name: record.name, img: ally.img }, checks: helper && !done ? aidChecks(actor) : null, spent: reactionSpent(actor) };
    const does = (action, event, button) => {
      if (action === "aid") return rollAid(combatant, button.dataset.way, event);
      if (action === "aidOther") return aidCheckMenu(button, combatant);
      return ["dcUp", "dcDown"].includes(action) ? setAidDc(combatant, record, record.dc + (action === "dcUp" ? 1 : -1)) : null;
    };
    return [{ key, card, rows: [{ actor: actor.uuid, token }], does, tells: [record.total === null ? null : flyingRoll(actor, record.total)], settled: done, html: aidCard(card, record, view) }];
  });
}

/* Ready */

/** "Longbow Strike"; the plain unarmed attack is named well enough. */
const strikeName = ({ label, slug }) => (slug === "basic-unarmed" ? label : say("StrikeOf", { name: label }));

/** What to ready: a Strike, or another action. `done`: given what readying came to. */
export function readyMenu(anchor, combatant, { done }) {
  const { actor } = combatant;
  const { strikes, basics, items } = readyChoices(actor);
  const ready = (choice) => done(readyAction(combatant, choice));
  const others = () => openMenu(anchor, {
    title: say("ReadyTitle"),
    cls: "docker-menu-grid docker-ready-menu",
    items: [
      ...items.map(({ label, img }, i) => ({ value: `item:${i}`, label, img })),
      ...basics.map(({ label }, i) => ({ value: `basic:${i}`, label })),
      { value: "else", label: say("SomethingElse"), hint: say("SomethingElseHint") },
    ],
    onPick: (value) => {
      const [kind, i] = value.split(":");
      return ready(kind === "item" ? items[i] : kind === "basic" ? basics[i] : { kind: "else", key: "", label: say("AnAction") });
    },
  });
  if (!strikes.length) return void others();
  openMenu(anchor, {
    title: say("ReadyTitle"),
    cls: "docker-ask-menu",
    body: () => `${strikes.map((strike, i) => pickRow({ value: String(i), img: strike.img, name: strikeName(strike), end: strike.lost ? signed(-strike.lost).replace("-", "−") : "" })).join("")}${itemHtml({ value: "other", label: say("AnotherAction") })}`,
    onPick: (value) => (value === "other" ? others() : ready(strikes[Number(value)])),
  });
}

/** `view`: { own, name, img, spent }. */
export function readyCard(card, ready, view) {
  const label = ready.strike ? strikeName(ready) : ready.label;
  const base = { kind: "ready", card, chip: say("Readied"), mine: view.own };
  if (!view.own) return turnCard({ ...base, img: view.img, title: say("HasReadied", { name: view.name }), about: label, rows: [row(act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(card.actor)}"`))] });
  const about = [view.gm ? view.name : "", ready.lost ? say("FromYourTurn", { n: signed(-ready.lost).replace("-", "−") }) : ""].filter(Boolean).join(" · ") || view.name;
  return turnCard({ ...base, img: ready.img || view.img, title: label, about, rows: [row(`${act("useReadied", `${icon("bolt")}${esc(say(ready.strike ? "StrikeNow" : "UseNow"))}`, "docker-in-go")}${act("letReadiedGo", esc(say("LetGo")))}${view.spent ? `<em>${esc(inCards("ReactionSpent"))}</em>` : ""}`)] });
}

/** What this user may see readied: their own, and for the GM everyone's. [{ combatant, ready, own, key, card, rows }]. */
export function readyList(answers) {
  return readied().flatMap(({ combatant, ready }) => {
    const { actor, token } = combatant;
    const own = answers(actor);
    if (!own && !game.user.isGM) return [];
    const id = `ready-${combatant.id}-${ready.round}`;
    const card = { id, actor: actor.uuid, time: ready.at || since(id), name: say("Ready"), what: ready.label, reminder: "Ready" };
    return [{ combatant, ready, own, key: `${id}:${actor.uuid}`, card, rows: [{ actor: actor.uuid, token }] }];
  });
}

/** One line of the panel. `view`: { id, own, gm, name, img, spent }. */
export function readyRow(ready, { id, own, gm, name, img, spent }) {
  const label = ready.strike ? strikeName(ready) : ready.label;
  const title = own && !gm ? label : name;
  const about = [title === name ? label : "", ready.lost ? say("FromYourTurn", { n: signed(-ready.lost).replace("-", "−") }) : "", own && spent ? inCards("ReactionSpent") : ""].filter(Boolean).join(" · ");
  const press = (does, words, cls = "", attrs = "") => `<button type="button" class="${cls}" data-value="${does}:${esc(id)}" ${attrs}>${words}</button>`;
  const does = own ? `${press("use", `${icon("bolt")}${esc(say(ready.strike ? "StrikeNow" : "UseNow"))}`, "docker-ready-go")}${press("drop", icon("xmark"), "", tipName(say("LetGo")))}` : press("remind", `${icon("bell")}${esc(say("Remind"))}`);
  return `<div class="docker-ready-row"><img src="${esc(stillImage(own && !gm ? ready.img || img : img))}" alt=""><span><b>${esc(title)}</b>${about ? `<small>${esc(about)}</small>` : ""}</span>${does}</div>`;
}

/** The button on the dock's top edge: how many are readied, lit when one is this user's to use. */
export function readyButton(list) {
  if (!list.length) return "";
  const words = say("ReadiedCount", { n: list.length });
  return `<button type="button" class="docker-ready${list.some(({ own }) => own) ? " docker-on" : ""}" data-action="readied" aria-label="${esc(words)}" ${tip(words)}>${icon("bullseye")}<b>${list.length}</b></button>`;
}

/** The panel behind it. `list`: gives readyList() as it is now; `remind`: given one of its entries. */
export function readyPanel(anchor, { list, remind }) {
  const lines = () => list().map(({ combatant, ready, own }) => readyRow(ready, { id: combatant.id, own, gm: game.user.isGM, name: combatant.token.name, img: combatant.actor.img, spent: reactionSpent(combatant.actor) })).join("");
  let hooks = [];
  const close = openMenu(anchor, {
    title: say("Readied"),
    cls: "docker-ready-panel",
    body: lines,
    onClose: () => hooks.forEach(([name, id]) => Hooks.off(name, id)),
    stays: (value) => !value.startsWith("use:"),
    onPick: async (value, event) => {
      const [does, id] = value.split(":");
      const entry = list().find(({ combatant }) => combatant.id === id);
      if (entry && does === "use") await useReadied(entry.combatant, event);
      else if (entry && does === "drop") await letReadiedGo(entry.combatant);
      else if (entry) await remind(entry);
      if (!list().length) close?.();
    },
  });
  if (!close) return;
  // Used, let go or readied by someone else while it is open.
  const redraw = () => {
    const html = lines();
    if (!html) return close();
    const items = document.querySelector(".docker-ready-panel .docker-menu-items");
    if (items) items.innerHTML = html;
  };
  hooks = ["updateCombatant", "updateCombat", "deleteCombat"].map((name) => [name, Hooks.on(name, redraw)]);
}

/** Without a dock on screen, a card each. */
export function readyEntries(shows, answers) {
  return readyList(answers).flatMap(({ combatant, ready, own, key, card, rows }) => {
    const { actor, token } = combatant;
    if (!shows(key, false)) return [];
    const does = (action, event) => (action === "useReadied" ? useReadied(combatant, event) : action === "letReadiedGo" ? letReadiedGo(combatant) : null);
    return [{ key, card, rows, does, settled: !own, html: readyCard(card, ready, { own, gm: game.user.isGM, name: token.name, img: actor.img, spent: reactionSpent(actor) }) }];
  });
}
