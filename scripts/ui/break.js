// The cards of a 10-minute break: what each character could do with it, who did what for the GM, and what is still
// missing afterwards.
import { I18N } from "../constants.js";
import { breakNow, choiceOf, endBreak, forgetChoice, membersOf, noteChoice, passBreak, startBreak } from "../foundry/break.js";
import { mysteriesOf, openIdentify } from "../foundry/identify.js";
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
const ICONS = { treat: "kit-medical", repair: "hammer", refocus: "spa", identify: "magnifying-glass" };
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

/** What nobody identified yet, one's own first, then the others' and the party's stash: [{ owner, item }]. */
const mysteriesFor = (actor, members) => [...new Set([actor, ...members, game.actors?.party])].flatMap((owner) => mysteriesOf(owner).map((item) => ({ owner, item })));

const mysteries = (n) => say(n === 1 ? "MysteryOne" : "MysteryMany", { n });

/** What a character identifies in this break, or null: { item, name, known }. */
function identifying(choice) {
  if (choice?.what !== "identify") return null;
  const item = fromUuidSync(choice.item, { strict: false });
  return { item, name: item?.name ?? choice.detail, known: Boolean(item?.isIdentified) };
}

/** What would help: [{ what, detail }]. */
export function helpful(actor, members) {
  const patient = patientFor(actor, members);
  const [first, ...more] = damagedOf(actor, members);
  const hp = first && itemHp(first.item);
  const focus = focusOf(actor);
  const unknown = mysteriesFor(actor, members);
  return [
    patient && { what: "treat", detail: say("HurtOne", { name: patient.name, n: patient.hp, max: patient.max }) },
    missesFocus(actor) && { what: "refocus", detail: say("FocusLeft", { n: focus.value, max: focus.max }) },
    first && { what: "repair", detail: more.length ? say("DamagedMany", { n: more.length + 1 }) : say("DamagedOne", { name: first.item.name, n: hp.value, max: hp.max }) },
    unknown.length > 0 && { what: "identify", detail: unknown.length === 1 ? unknown[0].item.name : mysteries(unknown.length) },
  ].filter(Boolean);
}

/** A player's card. `view`: { name, img, options }. */
export function breakCard(card, { name, img, options }) {
  const picks = options.map(({ what, detail }) => act("breakPick", `${icon(ICONS[what])}<b>${esc(say(`Do.${what}`))}</b><small>${esc(detail)}</small>`, "docker-in-pick", `data-what="${what}"`)).join("");
  return turnCard({ kind: "break", card, img, mine: true, title: say("Title"), about: say("What", { name }), chip: say("Chip"), rows: [
    picks ? `<div class="docker-in-picks">${picks}</div>` : "",
    row(`${picks ? "" : `<small>${esc(say("NothingNeeded"))}</small>`}${act("breakPick", esc(say(picks ? "NotListed" : "Ok")), "", `data-what="else"`)}`),
  ] });
}

/** A player's card while the GM handles the check, then with what it was. `view`: { item, was, open }. */
export function identifyCard(card, { item, was, open }) {
  const base = { kind: "identify", card, img: item.img, mine: true };
  if (item.isIdentified) return turnCard({ ...base, tone: "good", title: item.name, about: say("ItWas", { name: was }), chip: say("Identified"), rows: [] });
  return turnCard({ ...base, title: say("IdentifyItem", { name: item.name }), about: say("GmHandles"), chip: say("Unidentified"), rows: [open ? row(act("breakForget", `${icon("rotate-left")}${esc(say("Instead"))}`)) : ""] });
}

const identifyButton = (actor) => act("identify", `${icon(ICONS.identify)}${esc(say("Do.identify"))}`, "docker-in-identify", `data-for="${esc(actor)}"`);

function choiceHtml({ total, outcome, gain, mystery }, actor) {
  if (mystery) return mystery.known ? `<b class="docker-in-good">${esc(say("Identified"))}</b>` : mystery.item ? identifyButton(actor) : "";
  const good = !gain.startsWith("−");
  return `${total === null || !outcome ? "" : result({ total, outcome })}${gain ? `<b class="docker-in-${good ? "good" : "bad"}">${esc(gain)}</b>` : ""}`;
}

/** The GM's card. `rows`: [{ actor, name, img, choice, options }]; `options` for those the GM answers for, `choice.mystery` as identifying() has it. */
export function breakGmCard(card, { rows, time }) {
  const lines = rows.map(({ actor, name, img, choice, options }) => {
    const about = choice ? [say(`Do.${choice.what}`), choice.mystery?.name ?? choice.detail].filter(Boolean).join(" · ") : say(!options ? "Choosing" : options.length ? "YoursToChoose" : "NothingToDo");
    const side = choice ? choiceHtml(choice, actor)
      : options ? options.map(({ what, detail }) => act("breakPick", icon(ICONS[what]), "docker-in-small", `data-what="${what}" data-for="${esc(actor)}" ${tipName([say(`Do.${what}`), detail].filter(Boolean).join(" · "))}`)).join("")
        : act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(actor)}"`);
    return `<div class="docker-in-row docker-in-who"><img src="${esc(img)}" alt=""><span>${esc(name)}<small>${esc(about)}</small></span>${side}</div>`;
  });
  // Those the GM picks for may do nothing: only the others are waited for.
  const asked = rows.filter(({ options }) => !options);
  const chosen = asked.filter(({ choice }) => choice).length;
  return turnCard({ kind: "break", card, img: rows[0]?.img ?? "", title: say("Title"), about: asked.length ? say("Chosen", { n: chosen, all: asked.length }) : say("GmPicks"), chip: time, rows: [
    ...lines, row(`${act("breakPass", `${icon("clock")}${esc(say("Pass"))}`, "docker-in-go")}${act("breakEnd", esc(say("Cancel")))}`),
  ] });
}

/** What a character still lacks: "22/30 HP", when it can be treated again, its damaged items, Focus Points and what it hasn't identified. */
export function stillMissing(actor) {
  const { value, max } = hpOf(actor);
  const [wait] = treatWaits([actor]);
  const focus = focusOf(actor);
  const unknown = mysteriesOf(actor).length;
  return [
    value < max ? say("Hp", { n: value, max }) : "",
    wait ? say("TreatAgain", { n: Math.ceil(wait.seconds / 60) }) : "",
    ...damagedItems(actor).map((item) => say("DamagedOne", { name: item.name, n: itemHp(item).value, max: itemHp(item).max })),
    missesFocus(actor) ? say("FocusLeft", { n: focus.value, max: focus.max }) : "",
    unknown ? mysteries(unknown) : "",
  ].filter(Boolean).join(" · ");
}

/** The GM's card once the time has passed. `rows`: [{ actor, name, img, missing, identify }]. `identify`: it chose to, and the item still waits for the GM. */
export function breakOverCard(card, { rows, time, img }) {
  const lines = rows.filter(({ missing }) => missing).map(({ actor, name, img: face, missing, identify }) => `<div class="docker-in-row docker-in-who"><img src="${esc(face)}" alt=""><span>${esc(name)}<small>${esc(missing)}</small></span>${identify ? identifyButton(actor) : ""}</div>`);
  return turnCard({ kind: "break", card, img, title: say("Over"), about: say("Passed"), chip: time, rows: [
    ...(lines.length ? lines : [row(`<b class="docker-in-good">${esc(say("AllReady"))}</b>`)]),
    row(`${act("breakAgain", `${icon("rotate-right")}${esc(say("Another"))}`, lines.length ? "docker-in-go" : "")}${act("breakEnd", esc(say("Finish")), lines.length ? "" : "docker-in-go")}`),
  ] });
}

async function identify(actor, item) {
  await noteChoice(actor, "identify", { detail: item.name, item: item.uuid });
  // The GM answers for this one: no need to click again.
  if (game.user.isGM) await openIdentify(item);
}

/** The items to choose from, or straight to the only one. `found`: [{ owner, item }]. */
function pickItem(anchor, { actor, found, title, end = () => "", run }) {
  if (found.length < 2) return found.length ? run(found[0].item) : undefined;
  return void openMenu(anchor, {
    title,
    cls: "docker-ask-menu",
    body: () => found.map(({ owner, item }, i) => pickRow({ value: String(i), img: item.img, name: item.name, tag: owner === actor ? undefined : `<i class="docker-ask-tag">${esc(owner.name)}</i>`, end: end(item) })).join(""),
    onPick: (value) => void run(found[Number(value)].item),
  });
}

function pick(actor, members, what, anchor) {
  if (what === "treat") return void openMedicine(actor, { battle: false });
  if (what === "refocus") return refocus(actor);
  if (what === "else") return noteChoice(actor, "else");
  if (what === "identify") return pickItem(anchor, { actor, found: mysteriesFor(actor, members), title: say("IdentifyWhat"), run: (item) => identify(actor, item) });
  return pickItem(anchor, { actor, found: damagedOf(actor, members), title: say("RepairWhat"), end: (item) => `${itemHp(item).value}/${itemHp(item).max}`, run: (item) => startRepair(actor, item) });
}

/** The cards of the items this user's characters identify. */
function identifyEntries(now, members, shows, answers, undoFor) {
  return members.filter(answers).flatMap((actor) => {
    const choice = choiceOf(actor, now);
    const { item, known } = identifying(choice) ?? {};
    if (!item || (!known && now.step !== "open")) return [];
    const card = { id: `identify-${now.id}`, actor: actor.uuid, time: now.at, name: item.name };
    const key = `${card.id}:${item.uuid}:${known}`;
    if (!shows(key, known, "", undoFor)) return [];
    const does = (action) => (action === "breakForget" ? forgetChoice(actor, "identify") : null);
    return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, settled: known, html: identifyCard(card, { item, was: choice.detail, open: now.step === "open" }) }];
  });
}

/** What is missing after the break, the party's stash last. */
function overRows(now, members) {
  const stash = game.actors?.party;
  const unknown = mysteriesOf(stash).length;
  return [
    ...members.map((actor) => {
      const mystery = identifying(choiceOf(actor, now));
      const identify = Boolean(mystery?.item && !mystery.known);
      // Someone else's item, or the stash's: this one still has the check to wait for.
      return { actor: actor.uuid, name: actor.name, img: actor.img, identify, missing: stillMissing(actor) || (identify ? say("IdentifyItem", { name: mystery.name }) : "") };
    }),
    ...(unknown ? [{ actor: stash.uuid, name: stash.name, img: stash.img, missing: mysteries(unknown) }] : []),
  ];
}

/** For the cards above the dock (ui/incoming.js). */
export function breakEntries(shows, answers, undoFor) {
  const now = breakNow();
  if (!now) return [];
  const members = membersOf(now);
  const id = `break-${now.id}`;
  const base = { id, time: now.at, name: say("Title"), what: say("Title"), reminder: "Break" };
  if (!game.user.isGM) {
    const identified = identifyEntries(now, members, shows, answers, undoFor);
    if (now.step !== "open") return identified;
    return identified.concat(members.filter((actor) => answers(actor) && !choiceOf(actor, now)).flatMap((actor) => {
      const card = { ...base, actor: actor.uuid };
      const key = `${id}:${actor.uuid}`;
      if (!shows(key, false)) return [];
      const does = (action, _event, button) => (action === "breakPick" ? pick(actor, members, button.dataset.what, button) : null);
      return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: actor.name } }], does, html: breakCard(card, { name: actor.name, img: actor.img, options: helpful(actor, members) }) }];
    }));
  }
  const card = { ...base, actor: "" };
  const over = now.step === "over";
  const html = over ? breakOverCard(card, { time: clockTime(), img: members[0]?.img ?? "", rows: overRows(now, members) })
    : breakGmCard(card, { time: clockTime(), rows: members.map((actor) => {
      const choice = choiceOf(actor, now);
      return { actor: actor.uuid, name: actor.name, img: actor.img, choice: choice && { ...choice, mystery: identifying(choice) }, options: !choice && answers(actor) ? helpful(actor, members) : null };
    }) });
  const does = (action, _event, button) => {
    if (action === "breakPick") {
      const actor = members.find(({ uuid }) => uuid === button.dataset.for);
      return actor && pick(actor, members, button.dataset.what, button);
    }
    if (action === "identify") return openIdentify(identifying(choiceOf(members.find(({ uuid }) => uuid === button.dataset.for), now))?.item);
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
