// The GM's dock for a hazard: its defenses, Strikes and reactions, then its routine, how it is noticed and how it is
// disabled, with a button that asks a player for that check. The player's card and the GM's stand with the others above
// the dock (ui/incoming.js). With PF2e Hazarder its parts, counts and turn come from there.
import { I18N } from "../constants.js";
import { dotTo, enough, followUp, MOST, plainText, progressOf, succeeded, worth } from "../domain/hazard.js";
import { signed } from "../foundry/actor-data.js";
import { ringOf } from "../foundry/creature.js";
import { askFor, candidates, countAnswer, hazardAsks, hazardCounts, hazardToken, isDisabled, keepCount, markDisabled, rankName, rollAsk, setHidden, skillName, strikeAll } from "../foundry/hazard.js";
import { editPlan, runHazarder, spendTo } from "../foundry/hazarder.js";
import { rollersOf, seesDegree } from "../foundry/incoming.js";
import { partyMembers } from "../foundry/members.js";
import { showsSecretChecks } from "../foundry/secret-rolls.js";
import { esc, face, glyph, shellHtml, stillImage, tip, tipName } from "./dock-view.js";
import { openMenu, pickDivider, pickRow } from "./menu.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Hazard.${key}`, data) : game.i18n.localize(`${I18N}.Hazard.${key}`));
const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const DEGREE = `${I18N}.Incoming.Degree`;

/* ---------- the dock ---------- */

const button = (action, name, text, { attrs = "", hint = "", cls = "" } = {}) => `<button type="button" class="docker-crowd-do ${cls}" data-action="${action}" ${attrs} ${hint ? tip(hint) : ""}>${name ? icon(name) : ""}${esc(text)}</button>`;
const tool = (action, name, hint, attrs = "") => `<button type="button" class="docker-tool" data-action="${action}" ${attrs} ${tipName(hint)}>${icon(name)}</button>`;
const picture = (img) => `<img class="docker-art" src="${esc(stillImage(img))}" alt="">`;

/** "Thievery DC 21, expert". */
const checkText = ({ skill, dc, rank }) => [dc ? say("Dc", { skill: skillName(skill), dc }) : skillName(skill), rank ? rankName(rank).toLowerCase() : ""].filter(Boolean).join(", ");

function hero(data, t) {
  const stat = (label, value, { action = "", slug = "", hint = label } = {}) => (action
    ? `<button type="button" class="docker-def" data-action="${action}" data-slug="${slug}" ${tip(hint)}><span>${esc(label)}</span><b>${value}</b></button>`
    : `<div class="docker-def" ${tip(hint)}><span>${esc(label)}</span><b>${value}</b></div>`);
  const short = { fortitude: "SavesFortitudeShort", reflex: "SavesReflexShort", will: "SavesWillShort" };
  const defs = [
    data.ac ? stat(t("AC"), data.ac) : "",
    ...data.saves.map((save) => stat(game.i18n.localize(`PF2E.${short[save.slug]}`), signed(save.mod), { action: "save", slug: save.slug, hint: save.label })),
    data.hardness ? stat(say("HardnessShort"), data.hardness, { hint: say("Hardness") }) : "",
    data.hp?.broken ? stat(say("BrokenShort"), data.hp.broken, { hint: say("Broken") }) : "",
  ].filter(Boolean);
  // Stealth alone goes under the name instead of on a row of its own.
  const alone = !defs.length && data.stealth !== null ? `<small ${tip(say("Stealth"))}>${esc(say("StealthShort"))} <b>${data.stealth}</b></small>` : "";
  if (!alone && data.stealth !== null) defs.push(stat(say("StealthShort"), data.stealth, { hint: say("Stealth") }));
  const hp = data.hp ? `<div class="docker-hp"><button type="button" class="docker-hp-btn" data-action="quickHp" aria-label="${esc(t("QuickHpHint"))}">${data.hp.value}</button><small> / ${data.hp.max}</small></div>` : "";
  const kind = [data.level === null ? "" : game.i18n.format("PF2E.LevelN", { level: data.level }), say(data.complex ? "Complex" : "Simple")].filter(Boolean).join(" · ");
  const iwr = data.iwr.map(({ kind: key, labels }) => `${say(`Iwr.${key}`)}: ${labels.join(", ")}`).join("\n");
  return `<div class="docker-hero docker-h-${data.hp?.tone ?? "good"}${defs.length ? "" : " docker-hero-brief"}"><div class="docker-hero-top">
      ${face(stillImage(data.img), data.hp ? ringOf({ ...data.hp, reveal: true }) : undefined, `class="docker-sheet-link" data-action="openSheet" ${tip(t("OpenSheet"))}`)}
      <div class="docker-ident"><div class="docker-name" ${tip(data.name)}>${esc(data.name)}</div>${hp}<small>${esc(kind)}</small>${alone}</div>
      <div class="docker-corner"><div class="docker-tools">${data.onScene ? tool("hazardHide", data.hidden ? "eye-slash" : "eye", say(data.hidden ? "Reveal" : "Hide"), `aria-pressed="${data.hidden}"`) : ""}${iwr ? `<span class="docker-tool" ${tipName(iwr)}>${icon("shield-heart")}</span>` : ""}</div></div>
    </div>${defs.length ? `<div class="docker-defs">${defs.join("")}</div>` : ""}</div>`;
}

function strikeRow(strike, data, t) {
  const variants = strike.variants.map((v) => `<button type="button" class="docker-crowd-do" data-action="strike" data-index="${strike.index}" data-variant="${v.index}" ${tip(v.title ?? v.label)}>${esc(v.label)}</button>`).join("");
  const damage = strike.hasDamage ? `<button type="button" class="docker-crowd-do" data-hp="damage" data-action="damage" data-index="${strike.index}">${esc(t("Damage"))}</button><button type="button" class="docker-crowd-do" data-hp="damage" data-action="damage" data-index="${strike.index}" data-critical="1">${esc(t("Critical"))}</button>` : "";
  const all = data.targets > 1 && !strike.area ? button("hazardStrikeAll", "crosshairs", say("StrikeAll", { n: data.targets }), { attrs: `data-index="${strike.index}"` }) : "";
  return `<div class="docker-hazard-strike">${picture(strike.img)}<b data-detail="strike:${strike.index}">${esc(strike.label)}</b>${variants}${damage}${all}</div>`;
}

const ability = (item) => `<button type="button" class="docker-crowd-do" data-action="itemAction" data-id="${esc(item.id)}" data-detail="item:${esc(item.id)}">${glyph(item.glyph)}${esc(item.name)}</button>`;

const row = (label, body, cls = "") => `<div class="docker-crowd-row docker-hazard-row ${cls}"><span class="docker-crowd-label">${esc(label)}</span><div class="docker-hazard-body">${body}</div></div>`;
const line = (body) => `<div class="docker-hazard-body">${body}</div>`;
const text = (html) => `<div class="docker-hazard-text">${html}</div>`;

/** One check with its Ask button. `at`: where the check is found again. */
const askChip = (check, at, { label = "", more = "" } = {}) => `<span class="docker-hazard-check">${label ? `<span>${esc(label)}</span>` : ""}<b>${esc(checkText(check))}</b>${more}${button("hazardAsk", "bell", say("Ask"), { attrs: `data-what="${at.what}" data-at="${esc(at.key)}"`, hint: say("AskHint") })}</span>`;

function poolHtml(pool) {
  if (!pool) return "";
  return `<span class="docker-hazard-pool docker-actions" ${tip(say(pool.canSpend ? "PoolHint" : "PoolFixed", { n: pool.left }))}>${Array.from({ length: pool.total }, (_, i) => `<a class="docker-act${i < pool.spent ? " docker-spent" : ""}" data-action="hazardSpend" data-index="${i}">${glyph("1")}</a>`).join("")}</span>`;
}

/** Hazarder's options by part, with how many successes each has. */
function partsHtml({ options }, mayCount) {
  return options.map((option, i) => {
    const { have, need } = progressOf(option, options);
    const pips = need > 1 ? `<span class="docker-hazard-pips" ${tipName(say("Successes", { n: have, all: need }))}>${Array.from({ length: need }, (_, n) => `<i class="${n < have ? "docker-on" : ""}"></i>`).join("")}</span>` : "";
    const count = mayCount ? `<button type="button" class="docker-tool" data-action="hazardCount" data-at="${i}" ${tipName(say("CountHint"))}>${icon("plus")}</button>` : "";
    return askChip({ skill: option.skill, dc: option.dc, rank: option.minRank ?? 0 }, { what: "disable", key: i }, { label: option.instanceLabel ?? "", more: pips + count });
  }).join("");
}

/** Successes the GM counts here: dots to click, then how many it takes, which can be changed. */
function dotsHtml({ key, have, need }) {
  const dots = Array.from({ length: need }, (_, n) => `<button type="button" class="${n < have ? "docker-on" : ""}" data-action="hazardDot" data-key="${esc(key)}" data-index="${n}" ${tipName(say("DotHint", { n: n + 1, all: need }))}><i></i></button>`).join("");
  return `<span class="docker-hazard-pips docker-hazard-dots">${dots}</span><button type="button" class="docker-hazard-need" data-action="hazardNeed" data-key="${esc(key)}" ${tipName(say("NeedHint", { n: have, all: need }))}>${have}/${need}</button>`;
}

const markButton = (data) => (data.disabled || data.hazarder || !data.onScene ? "" : button("hazardMark", "check", say("Mark"), { attrs: 'data-on="1"', cls: enough(data.disable.counts) ? "docker-hazard-ready" : "" }));

function disableHtml(data, mark = "") {
  if (data.disabled) return `<b class="docker-good">${esc(say("IsDisabled"))}</b>${data.hazarder?.disabled ? "" : button("hazardMark", "rotate-left", say("NotDisabled"), { attrs: 'data-on=""' })}`;
  const parts = data.hazarder?.options?.length ? partsHtml(data.hazarder, data.mayRun) : "";
  const { checks: found, counts = [] } = data.disable;
  const shared = !parts && counts.find(({ key }) => key === "all");
  // A count of some checks stands with the last of them.
  const own = (check, i) => counts.find(({ key }) => key !== "all" && key === check.count && found.findLastIndex((other) => other.count === key) === i);
  const checks = parts || found.map((check, i) => askChip(check, { what: "disable", key: i }, { label: check.label, more: own(check, i) ? dotsHtml(own(check, i)) : "" })).join("");
  const total = shared ? `<span class="docker-hazard-check docker-hazard-total"><span>${esc(say("Count"))}</span>${dotsHtml(shared)}</span>` : "";
  return `${checks}${total}${mark}${data.disable.text ? text(data.disable.text) : ""}`;
}

/** What only Hazarder knows and does: where it stands, and the buttons of its card. */
function hazarderButtons(data, tight = false) {
  const { hazarder } = data;
  if (!hazarder) return "";
  const off = data.mayRun ? "" : "disabled";
  const hint = data.mayRun ? "" : say("OtherGm");
  const status = `<b class="docker-hazard-status" data-status="${esc(hazarder.status)}">${esc(say(`Status.${hazarder.status}`))}</b>`;
  const waits = ["armed", "reset"].includes(hazarder.status);
  // All five next to each other only fit as icons.
  const small = tight && waits && hazarder.started ? (action, name, label, { attrs = "", hint: more = "" } = {}) => tool(action, name, more ? `${label}: ${more}` : label, attrs) : button;
  const does = [
    waits ? button("hazardTrigger", "bolt", say("Trigger"), { attrs: off, hint: hint || say("TriggerHint") }) : "",
    hazarder.started ? small("hazardUndo", "rotate-left", say("Undo"), { attrs: off, hint: hint || say("UndoHint") }) + small("hazardReset", "arrows-rotate", say("Reset"), { attrs: off, hint }) : "",
    small("hazardPlan", "pen", say("Plan")),
  ].join("");
  return status + does;
}

/** The whole dock for a hazard. `data.hazard` is hazardData's; the rest is what the empty dock has too. */
export function hazardDockHtml(data, ui, t = (key) => key) {
  const { hazard } = data;
  const other = [...hazard.actions, ...hazard.passives.map((item) => ({ ...item, glyph: "" }))];
  const own = [
    hazard.strikes.map((strike) => strikeRow(strike, hazard, t)).join(""),
    other.length ? `<div class="docker-hazard-strike">${other.map(ability).join("")}</div>` : "",
  ].join("");
  const rail = hazard.reactions.length ? `<aside class="docker-rail docker-k-reactions"><h4>${esc(say("Reactions"))}</h4><div>${hazard.reactions.map((item) => `<button type="button" class="docker-rail-row" data-action="itemAction" data-id="${esc(item.id)}" data-detail="item:${esc(item.id)}">${picture(item.img)}<span class="docker-hb-name">${esc(item.name)}</span>${glyph(item.glyph)}</button>`).join("")}</div></aside>` : "";
  const end = hazard.endTurn ? `<button type="button" class="docker-end-turn" data-action="endTurn">${esc(t("EndTurn"))}</button>` : "";
  const routine = hazard.complex && (hazard.routine || hazard.pool);
  const mark = markButton(hazard);
  const state = hazarderButtons(hazard, !own);
  const notice = (label) => hazard.notice.map((check, i) => askChip(check, { what: "notice", key: i }, { label })).join("");
  // Without Strikes the middle takes what is short: the buttons and how it is noticed. The texts keep the whole width
  // below.
  const brief = own ? "" : (state && line(state)) + (hazard.notice.length ? line(notice(say("Notice"))) : "") + (mark && line(mark));
  const disable = disableHtml(hazard, own ? mark : "");
  const middle = own || brief || `<span class="docker-crowd-label">${esc(say("NoStrikes"))}</span>`;
  const first = own ? (state && row(say("State"), state)) + (hazard.notice.length ? row(say("Notice"), notice("") + (hazard.hidden ? button("hazardHide", "eye", say("Reveal")) : "")) : "") : "";
  const rows = [
    first && `<div class="docker-hazard-pair">${first}</div>`,
    routine ? row(say("Routine"), poolHtml(hazard.pool) + text(hazard.routine) + end) : end ? row("", end) : "",
    disable ? row(say("Disable"), disable) : "",
  ].join("");
  return shellHtml(data, ui, `<div class="docker-dock docker-m-explore docker-crowd docker-hazard${hazard.disabled ? " docker-hazard-off" : ""}"><div class="docker-main${rail ? "" : " docker-no-rail"}">${hero(hazard, t)}<div class="docker-hazard-does${own ? "" : " docker-hazard-brief"}">${middle}</div>${rail}</div>${rows && `<div class="docker-hazard-rows">${rows}</div>`}</div>`, t);
}

const PROF = ["U", "T", "E", "M", "L"];

/** The rows of the Ask menu: those who qualify, then the others under one line that says what they lack. */
export function askRows(heroes, needed) {
  const line = ({ actor, mod, rank, able, blocked }) => pickRow({ value: actor.uuid, img: stillImage(actor.img), name: actor.name, short: !able, disabled: blocked, tag: rank === null ? undefined : `<small class="docker-ask-rank docker-prof-${PROF[rank]}">${esc(rankName(rank))}</small>`, end: signed(mod) });
  const short = heroes.filter(({ able }) => !able);
  return heroes.filter(({ able }) => able).map(line).join("") + (short.length ? pickDivider(say("Needs", { rank: rankName(needed).toLowerCase() })) + short.map(line).join("") : "");
}

/** Whom to ask: the party, best first, with their proficiency when the check asks for one. */
function askMenu(anchor, dock, what, at) {
  const { hazard } = dock.data;
  const option = what === "disable" && hazard.hazarder?.options?.length ? hazard.hazarder.options[at] : null;
  const check = option ? { ...option, rank: option.minRank ?? 0 } : (what === "notice" ? hazard.notice : hazard.disable.checks)[at];
  if (!check) return;
  const { actor } = dock;
  const heroes = candidates(partyMembers(), check, option);
  if (!heroes.length) return void ui.notifications.info(say("NoOne"));
  openMenu(anchor, {
    title: checkText(check),
    cls: "docker-ask-menu",
    note: option && heroes.some(({ blocked }) => blocked) ? say("BlockedNote") : "",
    body: () => askRows(heroes, check.rank),
    onPick: (uuid) => {
      const hero = heroes.find((entry) => entry.actor.uuid === uuid);
      if (hero) void askFor(actor, hero.actor, { what, skill: check.skill, dc: check.dc, traits: check.traits ?? [], option, count: hazard.hazarder ? null : check.count ?? null });
    },
  });
}

async function confirmReset(token) {
  const plain = plainText(token.actor?.system?.details?.reset);
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: say("Reset") },
    content: `<p>${esc(say("ResetAsk", { name: token.name }))}</p>${plain ? `<p><em>${esc(plain)}</em></p>` : ""}`,
    rejectClose: false,
  });
  if (yes) await runHazarder("reset", token);
}

/** The dock's actions for a hazard; `this` is the dock. */
export const hazardActions = {
  hazardHide: function () {
    const token = hazardToken(this.actor);
    return token && setHidden(token, !token.hidden);
  },
  hazardStrikeAll: function (_event, target) {
    return strikeAll(this.actor, Number(target.dataset.index));
  },
  hazardAsk: function (_event, target) {
    askMenu(target, this, target.dataset.what, Number(target.dataset.at));
  },
  hazardCount: function (_event, target) {
    const option = this.data.hazard?.hazarder?.options?.[Number(target.dataset.at)];
    return option && runHazarder("overridePip", hazardToken(this.actor), option.instanceKey, option.disableId);
  },
  hazardDot: function (_event, target) {
    const token = hazardToken(this.actor);
    const count = hazardCounts(token).find(({ key }) => key === target.dataset.key);
    return count && keepCount(token, count.key, { have: dotTo(count.have, Number(target.dataset.index)) });
  },
  hazardNeed: function (_event, target) {
    const token = hazardToken(this.actor);
    const count = hazardCounts(token).find(({ key }) => key === target.dataset.key);
    if (!count) return;
    openMenu(target, {
      title: say("Need"),
      cls: "docker-hazard-need-menu",
      items: Array.from({ length: MOST }, (_, i) => ({ value: String(i + 1), label: String(i + 1), cls: i + 1 === count.need ? "docker-on" : "" })),
      onPick: (value) => void keepCount(token, count.key, { need: Number(value), have: Math.min(count.have, Number(value)) }),
    });
  },
  hazardMark: function (_event, target) {
    return markDisabled(hazardToken(this.actor), Boolean(target.dataset.on));
  },
  hazardSpend: function (_event, target) {
    return spendTo(hazardToken(this.actor), Number(target.dataset.index));
  },
  hazardTrigger: function () {
    return runHazarder("trigger", hazardToken(this.actor));
  },
  hazardUndo: function () {
    return runHazarder("undo", hazardToken(this.actor));
  },
  hazardReset: function () {
    return confirmReset(hazardToken(this.actor));
  },
  hazardPlan: function () {
    editPlan(hazardToken(this.actor));
  },
};

/* ---------- the cards above the dock ---------- */

const act = (action, words, cls = "", hint = "") => `<button type="button" class="${cls}" data-in="${action}" ${hint ? tip(hint) : ""}>${words}</button>`;
const degree = (answer, known) => `<b class="${known && answer.outcome ? (succeeded(answer) ? "docker-in-good" : "docker-in-bad") : ""}"${known && answer.outcome ? ` data-degree="${answer.outcome}"` : ""}>${esc(answer.total)}${known && answer.outcome ? ` ${esc(game.i18n.localize(`${DEGREE}.${answer.outcome}`))}` : ""}</b>`;

/** `view`: { gm, name, mod, known, secret, rolled, next, waiting, count }. */
export function askCard(ask, view) {
  const title = ask.what === "notice" ? say(view.gm ? "CardNotice" : "CardSeek") : say("CardDisable", { hazard: view.gm ? view.hazard : ask.name ?? say("TheHazard") });
  const about = view.gm && ask.what === "notice" ? `${view.name} · ${view.hazard}` : view.name;
  const asked = view.gm && ask.dc ? say("Dc", { skill: skillName(ask.skill), dc: ask.dc }) : skillName(ask.skill);
  const { answer } = ask;
  let does;
  if (view.secret && !view.gm && (answer || view.rolled)) does = `<small>${esc(say("GmSees"))}</small>`;
  else if (answer) does = degree(answer, view.gm || view.known);
  else if (view.rolled) does = `<small>${esc(say("Rolled"))}</small>`;
  else if (view.gm) does = `<em>${esc(say(view.waiting ? "Waiting" : "NoPlayer", { name: view.name }))}</em>${act("rollFor", `${icon("dice-d20")}${esc(say("RollFor"))}`, view.waiting ? "" : "docker-in-go")}`;
  else does = act("rollAsk", `${icon("dice-d20")}${esc(say("Roll", { skill: skillName(ask.skill) }))} ${esc(view.mod)}`, "docker-in-go");
  if (view.next === "reveal") does += act("reveal", `${icon("eye")}${esc(say("Reveal"))}`, "docker-in-go");
  if (view.next === "count") does += act("count", `${icon("plus")}${esc(say(worth(answer) > 1 ? "CountTwo" : "CountOne"))}`, "docker-in-go", say("Successes", { n: view.count.have, all: view.count.need }));
  if (view.next === "disable") does += act("mark", `${icon("check")}${esc(say("Mark"))}`, "docker-in-go");
  if (view.gm && ask.option && answer) does += `<small>${esc(say("Counted"))}</small>`;
  const close = view.gm && !answer ? say("Withdraw") : game.i18n.localize(`${I18N}.Incoming.DismissHint`);
  return `<article class="docker-in-card ${view.gm ? "" : "docker-in-mine"}" data-kind="hazard" data-card="${esc(ask.message.id)}"><div class="docker-in-row">${icon(ask.what === "notice" ? "eye" : "screwdriver-wrench")}<div class="docker-in-name"><b>${esc(title)}</b><small>${esc(about)}</small></div><span class="docker-in-chip">${esc(asked)}</span><button type="button" class="docker-in-x" data-in="dismiss" ${tipName(close)}>${icon("xmark")}</button></div><div class="docker-in-row">${does}</div></article>`;
}

/** Rolled on this computer: a player's own secret roll may not come back to them. */
const rolledHere = new Set();

/** For the cards above the dock. `shows(key, done, mark)`: whether a card is still up. */
export function hazardEntries(shows) {
  const gm = Boolean(game.user.isGM);
  return hazardAsks().flatMap((ask) => {
    const players = rollersOf(ask.actor);
    if (!gm && !players.includes(game.user)) return [];
    const count = gm && ask.count && ask.token ? hazardCounts(ask.token).find(({ key }) => key === ask.count) ?? null : null;
    const next = gm ? followUp(ask, ask.answer, { hidden: Boolean(ask.token?.hidden), disabled: !ask.token || isDisabled(ask.token), counted: Boolean(ask.option), count }) : null;
    const rolled = rolledHere.has(ask.id);
    const key = `hazard:${ask.id}`;
    if (!shows(key, Boolean((ask.answer || rolled) && !next), `${ask.answer?.total}${ask.answer?.outcome}`)) return [];
    const stat = ask.actor.getStatistic?.(ask.skill);
    const mod = stat?.check?.mod ?? stat?.mod;
    const view = {
      gm, next, count, rolled, name: ask.actor.name, hazard: ask.token?.name ?? say("TheHazard"), waiting: players.length > 0, mod: Number.isFinite(mod) ? signed(mod) : "",
      known: seesDegree(), secret: ask.what === "notice" && !showsSecretChecks(),
    };
    return [{ key, card: { id: ask.message.id, message: ask.message }, rows: [], ask, tells: [ask.answer?.message], html: askCard(ask, view) }];
  });
}

export async function hazardClick({ ask }, action, event) {
  if (action === "reveal") return setHidden(ask.token, false);
  if (action === "count") return countAnswer(ask);
  if (action === "mark") return markDisabled(ask.token);
  if ((action === "rollAsk" || action === "rollFor") && (await rollAsk(ask, event)) !== null) rolledHere.add(ask.id);
}

/** Closed by the GM before anyone rolled, the ask is taken back: the player's card goes too. True when it was. */
export async function withdraw({ ask }) {
  if (!game.user.isGM || ask.answer) return false;
  await ask.message.delete();
  return true;
}
