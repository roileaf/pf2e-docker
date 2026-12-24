// The cards of a 10-minute break: what each character could do with it, who did what for the GM, and what is still
// missing afterwards.
import { I18N } from "../constants.js";
import { breakNow, choiceOf, endBreak, membersOf, noteChoice, passBreak, startBreak } from "../foundry/break.js";
import { healerOf, patientsOf } from "../foundry/medicine.js";
import { focusOf, missesFocus, refocus } from "../foundry/refocus.js";
import { damagedItems, itemHp, startRepair } from "../foundry/repair.js";
import { setting } from "../settings.js";
import { treatWaits } from "./clock.js";
import { esc, tipName } from "./dock-view.js";
import { openMedicine } from "./medicine-window.js";
import { openMenu, pickRow } from "./menu.js";
import { act, icon, result, row, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Break.${key}`, data) : game.i18n.localize(`${I18N}.Break.${key}`));
const ICONS = { treat: "kit-medical", repair: "hammer", refocus: "spa", else: "ellipsis" };
const hpOf = (actor) => actor.system?.attributes?.hp ?? {};

/** The time of day, as the system's clock shows it. */
function clockTime() {
  const clock = game.pf2e?.worldClock;
  return clock?.worldTime?.toFormat?.(clock.timeConvention === 12 ? "h:mm a" : "HH:mm") ?? say("Chip");
}

/** The most hurt of the party this character can treat right now, or null. */
function patientFor(actor, members) {
  const healer = healerOf(actor);
  if (!healer?.token) return null;
  return patientsOf(healer).filter(({ token, hp, max, immune }) => members.includes(token.actor) && hp < max && !immune.treat).sort((a, b) => a.hp / a.max - b.hp / b.max)[0] ?? null;
}

/** What the party carries that is damaged, one's own first: [{ actor, item }]. */
const damagedOf = (actor, members) => [actor, ...members.filter((other) => other !== actor)].flatMap((owner) => damagedItems(owner).map((item) => ({ owner, item })));

/** What would help: [{ what, detail }]. */
export function helpful(actor, members) {
  const patient = patientFor(actor, members);
  const [first, ...more] = damagedOf(actor, members);
  const hp = first && itemHp(first.item);
  const focus = focusOf(actor);
  return [
    patient && { what: "treat", detail: say("HurtOne", { name: patient.name, n: patient.hp, max: patient.max }) },
    missesFocus(actor) && { what: "refocus", detail: say("FocusLeft", { n: focus.value, max: focus.max }) },
    first && { what: "repair", detail: more.length ? say("DamagedMany", { n: more.length + 1 }) : say("DamagedOne", { name: first.item.name, n: hp.value, max: hp.max }) },
  ].filter(Boolean);
}

/** A player's card. `view`: { name, img, options }. */
export function breakCard(card, { name, img, options }) {
  const picks = options.map(({ what, detail }) => act("breakPick", `${icon(ICONS[what])}<b>${esc(say(`Do.${what}`))}</b><small>${esc(detail)}</small>`, "docker-in-pick", `data-what="${what}"`)).join("");
  return turnCard({ kind: "break", card, img, mine: true, title: say("Title"), about: say("What", { name }), chip: say("Chip"), rows: [
    picks ? `<div class="docker-in-picks">${picks}</div>` : "",
    row(`${picks ? "" : `<small>${esc(say("NothingNeeded"))}</small>`}${act("breakPick", esc(say("Do.else")), "", `data-what="else"`)}`),
  ] });
}

function choiceHtml({ total, outcome, gain }) {
  const good = !gain.startsWith("−");
  return `${total === null || !outcome ? "" : result({ total, outcome })}${gain ? `<b class="docker-in-${good ? "good" : "bad"}">${esc(gain)}</b>` : ""}`;
}

/** The GM's card. `rows`: [{ actor, name, img, choice, options }]; `options` for those the GM answers for. */
export function breakGmCard(card, { rows, time }) {
  const lines = rows.map(({ actor, name, img, choice, options }) => {
    const about = choice ? [say(`Do.${choice.what}`), choice.detail].filter(Boolean).join(" · ") : say(options ? "YoursToChoose" : "Choosing");
    const side = choice ? choiceHtml(choice)
      : options ? [...options, { what: "else", detail: "" }].map(({ what, detail }) => act("breakPick", icon(ICONS[what]), "docker-in-small", `data-what="${what}" data-for="${esc(actor)}" ${tipName([say(`Do.${what}`), detail].filter(Boolean).join(" · "))}`)).join("")
        : act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(actor)}"`);
    return `<div class="docker-in-row docker-in-who"><img src="${esc(img)}" alt=""><span>${esc(name)}<small>${esc(about)}</small></span>${side}</div>`;
  });
  const chosen = rows.filter(({ choice }) => choice).length;
  return turnCard({ kind: "break", card, img: rows[0]?.img ?? "", title: say("Title"), about: say("Chosen", { n: chosen, all: rows.length }), chip: time, rows: [
    ...lines, row(`${act("breakPass", `${icon("clock")}${esc(say("Pass"))}`, "docker-in-go")}${act("breakEnd", esc(say("Cancel")))}`),
  ] });
}

/** What a character still lacks: "22/30 HP", when it can be treated again, its damaged items and Focus Points. */
export function stillMissing(actor) {
  const { value, max } = hpOf(actor);
  const [wait] = treatWaits([actor]);
  const focus = focusOf(actor);
  return [
    value < max ? say("Hp", { n: value, max }) : "",
    wait ? say("TreatAgain", { n: Math.ceil(wait.seconds / 60) }) : "",
    ...damagedItems(actor).map((item) => say("DamagedOne", { name: item.name, n: itemHp(item).value, max: itemHp(item).max })),
    missesFocus(actor) ? say("FocusLeft", { n: focus.value, max: focus.max }) : "",
  ].filter(Boolean).join(" · ");
}

/** The GM's card once the time has passed. `rows`: [{ name, img, missing }]. */
export function breakOverCard(card, { rows, time, img }) {
  const lines = rows.filter(({ missing }) => missing).map(({ name, img: face, missing }) => `<div class="docker-in-row docker-in-who"><img src="${esc(face)}" alt=""><span>${esc(name)}<small>${esc(missing)}</small></span></div>`);
  return turnCard({ kind: "break", card, img, title: say("Over"), about: say("Passed"), chip: time, rows: [
    ...(lines.length ? lines : [row(`<b class="docker-in-good">${esc(say("AllReady"))}</b>`)]),
    row(`${act("breakAgain", `${icon("rotate-right")}${esc(say("Another"))}`, lines.length ? "docker-in-go" : "")}${act("breakEnd", esc(say("Finish")), lines.length ? "" : "docker-in-go")}`),
  ] });
}

function pick(actor, members, what, anchor) {
  if (what === "treat") return void openMedicine(actor, { battle: false });
  if (what === "refocus") return refocus(actor);
  if (what === "else") return noteChoice(actor, "else");
  const damaged = damagedOf(actor, members);
  if (damaged.length < 2) return damaged.length ? startRepair(actor, damaged[0].item) : undefined;
  return void openMenu(anchor, {
    title: say("RepairWhat"),
    cls: "docker-ask-menu",
    body: () => damaged.map(({ owner, item }, i) => pickRow({ value: String(i), img: item.img, name: item.name, tag: owner === actor ? undefined : `<i class="docker-ask-tag">${esc(owner.name)}</i>`, end: `${itemHp(item).value}/${itemHp(item).max}` })).join(""),
    onPick: (value) => void startRepair(actor, damaged[Number(value)].item),
  });
}

/** For the cards above the dock (ui/incoming.js). */
export function breakEntries(shows, answers) {
  const now = breakNow();
  if (!now) return [];
  const members = membersOf(now);
  const id = `break-${now.id}`;
  const base = { id, time: now.at, name: say("Title"), what: say("Title"), reminder: "Break" };
  if (!game.user.isGM) {
    if (now.step !== "open") return [];
    return members.filter((actor) => answers(actor) && !choiceOf(actor, now)).flatMap((actor) => {
      const card = { ...base, actor: actor.uuid };
      const key = `${id}:${actor.uuid}`;
      if (!shows(key, false)) return [];
      const does = (action, _event, button) => (action === "breakPick" ? pick(actor, members, button.dataset.what, button) : null);
      return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, html: breakCard(card, { name: actor.name, img: actor.img, options: helpful(actor, members) }) }];
    });
  }
  const card = { ...base, actor: "" };
  const over = now.step === "over";
  const html = over ? breakOverCard(card, { time: clockTime(), img: members[0]?.img ?? "", rows: members.map((actor) => ({ name: actor.name, img: actor.img, missing: stillMissing(actor) })) })
    : breakGmCard(card, { time: clockTime(), rows: members.map((actor) => {
      const choice = choiceOf(actor, now);
      return { actor: actor.uuid, name: actor.name, img: actor.img, choice, options: !choice && answers(actor) ? helpful(actor, members) : null };
    }) });
  const does = (action, _event, button) => {
    if (action === "breakPick") {
      const actor = members.find(({ uuid }) => uuid === button.dataset.for);
      return actor && pick(actor, members, button.dataset.what, button);
    }
    return { breakPass: () => passBreak(now), breakAgain: startBreak, breakEnd: endBreak }[action]?.();
  };
  // Closing the GM's card ends the break: the players' cards go too.
  return [{ key: id, card, rows: members.map((actor) => ({ actor: actor.uuid, token: { actor, name: actor.name } })), does, close: endBreak, html }];
}

/** The GM's button beside Rest for the Night. */
export function callBreak() {
  if (game.combat?.started) return void ui.notifications.warn(say("NotInFight"));
  if (!setting("incomingEnabled") || !setting("incomingShow")) return void ui.notifications.warn(say("CardsOff"));
  if (breakNow()?.step === "open") return void ui.notifications.info(say("UnderWay"));
  return startBreak();
}
