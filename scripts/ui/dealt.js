// The card for an attack's damage, or a spell's damage or healing that nobody rolls for, above the dock, for whoever answers for the creature: what it does to whom, full, half or double, and back again.
import { I18N } from "../constants.js";
import { dealtDone } from "../domain/incoming.js";
import { healedOf, lost, mayUndo, outcomeOf, rolledText } from "../foundry/dealt.js";
import { applyOptions, casterName } from "../foundry/incoming.js";
import { becameOf, chosen, foreseeLife, howOf } from "../foundry/life.js";
import { namesakeNumbers, tokensSetNames } from "../foundry/creature.js";
import { encounterEntry } from "../foundry/moment.js";
import { esc, stillImage } from "./dock-view.js";
import { nameLink, whose } from "./pointing.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Incoming.${key}`, data) : game.i18n.localize(`${I18N}.Incoming.${key}`));
const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const button = (action, text, { cls = "", attrs = "" } = {}) => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${text}</button>`;
const typeName = (type) => (CONFIG.PF2E.damageTypes?.[type] ? game.i18n.localize(CONFIG.PF2E.damageTypes[type]).toLowerCase() : type ?? "");
const SHARES = [[1, "Apply"], [0.5, "HalfOf"], [2, "DoubleOf"]];
// A longer list of kinds is told on hover.
const SHORT = 28;

const conditionName = (slug) => game.i18n.localize(`PF2E.ConditionType${slug.charAt(0).toUpperCase()}${slug.slice(1)}`);
const face16 = (slug) => `<img src="systems/${game.system.id}/icons/conditions/${esc(slug)}.webp" alt="">`;
const faceOf = ({ slug, items }) => (!items ? face16(slug) : items.length === 1 ? `<img src="${esc(stillImage(items[0].img))}" alt="">` : icon("hand"));
/** "Dying 2", "Dying 2 → 3", "Dying 4: dies", "Wakes up" or "Drops Longsword"; `done`: it has happened. */
function markText({ slug, from, to, items }, { dead, done } = {}) {
  if (items) return items.length === 1 ? say(done ? "Dropped" : "Drops", { what: items[0].name }) : say(done ? "DroppedMany" : "DropsMany", { n: items.length });
  if (slug === "unconscious") return to ? conditionName(slug) : say("WakesUp");
  const name = conditionName(slug);
  if (slug === "dying" && dead) return say("Dies", { what: `${name} ${to}` });
  return slug === "dying" && from ? `${name} ${from} → ${to}` : `${name} ${to}`;
}
const markCls = ({ slug, to, items }) => `docker-in-life${slug === "dying" && to ? " docker-in-grave" : ""}${items ? " docker-in-item" : ""}`;
const namesOf = ({ items }) => (items ?? []).map(({ name }) => name).join(", ");
const markHtml = (mark, life) => `${faceOf(mark)}<span>${esc(markText(mark, life))}</span>`;
/** What damage or healing does to a character at 0 hit points: buttons, to leave a part out. */
const lifeButtons = (life, actor) => (life?.marks ?? []).map((mark) => button("leaveOut", markHtml(mark, life), { cls: `docker-in-cond ${markCls(mark)}`, attrs: `data-row="${esc(actor)}" data-slug="${mark.slug}" aria-pressed="${!mark.out}" data-tooltip="${esc([namesOf(mark), say(mark.out ? "PutIn" : "LeaveOut")].filter(Boolean).join(" · "))}" data-tooltip-direction="UP"` })).join("");
/** The same once it has happened. */
export const lifeChips = (life) => (life?.marks ?? []).map((mark) => `<span class="docker-in-cond ${markCls(mark)}"${mark.items ? ` data-tooltip="${esc(namesOf(mark))}" data-tooltip-direction="UP"` : ""}>${markHtml(mark, life)}</span>`).join("");
/** The same in words, for a line that is short of room. */
export const lifeText = (life) => (life?.marks ?? []).filter(({ out }) => !out).map((mark) => markText(mark, life)).join(", ");
const lifeWhy = (life) => (!life ? "" : life.marks.some(({ out }) => out) ? say("LeftOut") : life.why ? say(`LifeWhy.${life.why}`) : "");

export const about = (what) => (what.sure ? what.why.map(({ kind, label }) => say(`Why.${kind}`, { what: label })).join(", ") : say("NotSure"));
const down = () => `<small>${esc(say("Down"))}</small>`;
const notes = (what) => [lifeWhy(what.life), about(what)].filter(Boolean).map((text) => `<em>${esc(text)}</em>`).join("");
/** What was rolled, by kind, or only how much when that is long. */
export function rolledShort(message) {
  const text = rolledText(message, [0], typeName);
  return text && text.length <= SHORT ? text : say("Damage", { n: message.rolls[0].total });
}
/** What the main button says: players take, the GM applies. */
export const mainText = (n) => say(game.user?.isGM === false ? "Take" : "Apply", { n });
const apply = (row, [share, key], at) => button("apply", `${share === 1 && !row.owed ? icon("droplet") : ""}${esc(share === 1 ? mainText(row.shares[at].total) : say(key, { n: row.shares[at].total }))}`, { cls: share === 1 && !row.owed ? "docker-in-go" : "", attrs: `data-share="${share}" data-row="${esc(row.actor)}"` });
const heal = (row) => button("apply", `${row.owed ? "" : icon("heart")}${esc(say("Heal", { n: row.shares[0].total }))}`, { cls: row.owed ? "" : "docker-in-go", attrs: `data-share="-1" data-row="${esc(row.actor)}"` });
const undo = (row, text) => (row.undo ? button("undo", `${icon("rotate-left")}${text ? esc(text) : ""}`, { attrs: `data-row="${esc(row.actor)}" ${text ? "" : `aria-label="${esc(say("Undo"))}" data-tooltip="${esc(say("Undo"))}"`}` }) : "");
const took = (row) => (row.heals ? `<b class="${row.lost < 0 ? "docker-in-good" : ""}">${esc(row.lost < 0 ? say("HealedOf", { n: -row.lost }) : say("HealedNone"))}</b>`
  : `<b class="${lostOf(row) > 0 ? "docker-in-bad" : ""}">${esc(lostOf(row) > 0 ? say("TookOf", { n: lostOf(row) }) : say("TookNone"))}</b>`);
const lostOf = (row) => row.lost || row.became?.loss || 0;
/** What happened to a creature, what it has left, and the way back. */
export const over = (row) => `<div class="docker-in-row">${took(row)}<small class="docker-in-grow">${row.hp ? esc(say("HpLeft", { hp: row.hp.now, max: row.hp.max })) : ""}</small>${lifeChips(row.became)}${undo(row, say("Undo"))}</div>`;

/** Hit points now and after, with a bar; what is on its way is striped. */
function change({ hp }) {
  if (!hp) return "";
  const low = Math.min(hp.now, hp.then);
  const part = (n) => `${Math.max(0, Math.min(100, (n / hp.max) * 100)).toFixed(1)}%`;
  return `<span>${hp.now} <s>→</s> <b>${hp.then}</b> ${esc(say("Hp"))}</span><span class="docker-in-hp" aria-hidden="true"><i style="width:${part(low)}"></i><u style="left:${part(low)};width:${part(Math.abs(hp.now - hp.then))}"></u></span>`;
}

/** The row that says what taking it would do to `actor`: `what` as foresee() has it. */
export const forecast = (what, actor) => (what?.hp ? `<div class="docker-in-row docker-in-change">${change(what)}${lifeButtons(what.life, actor)}${notes(what)}</div>` : "");

function one(row) {
  if (row.taken) return over(row);
  if (row.down) return `<div class="docker-in-row">${down()}</div>`;
  const does = row.heals ? heal(row) : SHARES.map((share, at) => apply(row, share, at)).join("");
  return `<div class="docker-in-row docker-in-change">${change(row.shares[0])}${lifeButtons(row.shares[0].life, row.actor)}${notes(row.shares[0])}</div><div class="docker-in-row">${does}</div>`;
}

function line(row) {
  const under = row.taken || row.down ? [row.hp ? say("HpLeft", { hp: row.hp.now, max: row.hp.max }) : "", lifeText(row.became)].filter(Boolean).join(" · ") : [row.shares[0].hp ? `${row.shares[0].hp.now} → ${row.shares[0].hp.then} ${say("Hp")}` : "", lifeText(row.shares[0].life), about(row.shares[0])].filter(Boolean).join(" · ");
  const does = row.taken ? `${took(row)}${undo(row)}` : row.down ? down() : row.heals ? heal(row)
    : `${button("apply", esc(row.shares[0].total), { cls: "docker-in-go", attrs: `data-share="1" data-row="${esc(row.actor)}" aria-label="${esc(mainText(row.shares[0].total))}"` })}${button("apply", esc(say("HalfOnly")), { attrs: `data-share="0.5" data-row="${esc(row.actor)}" data-tooltip="${esc(say("HalfOf", { n: row.shares[1].total }))}"` })}`;
  return `<div class="docker-in-row docker-in-who" ${whose(row.actor)}>${row.img ? `<img src="${esc(row.img)}" alt="">` : icon("burst")}<span>${nameLink(row.name)}<small>${esc(under)}</small></span>${does}</div>`;
}

/** Who did it to whom, or only who when that is the same. */
const between = (card, row, caster) => (card.caster?.uuid === row.actor ? row.name : say("At", { who: caster || say("AHit"), target: row.name }));
/** The line under a card's name for a creature that heals by itself. */
const itself = (card, row) => [row.name, card.note].filter(Boolean).join(" · ");
const face = (card, row) => { const img = card.own ? row.img : card.img; return img ? `<img src="${esc(img)}" alt="">` : icon("burst"); };

/** Each hit's share of damage that was rolled together: "Tiger Claw 9 · Tiger Claw 14 (critical)". */
export const partsLine = (merged) => (merged ? `<div class="docker-in-row docker-in-parts"><small>${merged.parts.map(({ name, total, critical }) => `${esc(name)} <b>${esc(total)}</b>${critical ? ` ${esc(say("PartCritical"))}` : ""}`).join(" + ")}</small></div>` : "");

/** `view`: { mine, caster, rolled, rows: [{ actor, name, img, shares: [full, half, double], hp, taken, lost, undo, down, splash }] }. */
export function dealtCard(card, view) {
  const { rows } = view;
  const single = rows.length === 1;
  const splashed = rows.filter((row) => row.splash).length;
  const whom = card.own ? itself(card, rows[0]) : single ? between(card, rows[0], view.caster) : [view.caster, say("HitCount", { n: rows.length - splashed }), splashed ? say("SplashCount", { n: splashed }) : ""].filter(Boolean).join(" · ");
  const long = view.rolled.length > SHORT;
  const chip = `<span class="docker-in-chip"${long ? ` data-tooltip="${esc(view.rolled)}"` : ""}>${esc(long ? say("Damage", { n: card.total }) : view.rolled)}</span>`;
  const left = rows.filter((row) => !row.taken && !row.down).length;
  const all = !single && left > 1 ? `<div class="docker-in-row">${button("applyAll", `${icon(card.heals ? "heart" : "droplet")}${esc(say("ApplyAll"))}`, { cls: "docker-in-go" })}</div>` : "";
  const close = button("dismiss", icon("xmark"), { cls: "docker-in-x", attrs: `aria-label="${esc(say("Dismiss"))}" data-tooltip="${esc(say("DismissHint"))}"` });
  return `<article class="docker-in-card${view.mine ? " docker-in-mine" : ""}${card.heals ? " docker-in-heals" : ""}" data-kind="dealt" data-card="${esc(card.id)}"${single ? ` data-target="${esc(rows[0].name)}"` : ""}><div class="docker-in-row">${face(card, rows[0])}<div class="docker-in-name"><b>${esc(card.name || say("AHit"))}</b><small>${esc(whom)}</small></div>${chip}${close}</div>${partsLine(card.merged)}${single ? one(rows[0]) : rows.map(line).join("")}${all}</article>`;
}

/** A player's damage or healing they haven't taken yet, for the GM: one line, with the rest a click away. `row`: as dealtCard() has it. */
export function owedCard(card, row, { caster }) {
  const close = button("dismiss", icon("xmark"), { cls: "docker-in-x", attrs: `aria-label="${esc(say("Dismiss"))}" data-tooltip="${esc(say("DismissHint"))}"` });
  const remind = row.taken || row.down ? "" : `<em>${esc(say("Owed", { n: row.shares[0].total }))}</em>${button("remind", `${icon("bell")}${esc(say("Remind", { name: row.name }))}`, { attrs: `data-actor="${esc(row.actor)}"` })}`;
  return `<article class="docker-in-card${card.heals ? " docker-in-heals" : ""}" data-kind="owed" data-target="${esc(row.name)}" data-card="${esc(card.id)}" data-actor="${esc(row.actor)}"><div class="docker-in-row">${face(card, row)}<div class="docker-in-name"><b>${esc(card.name || say("AHit"))}</b><small>${esc(card.own ? itself(card, row) : between(card, row, caster))}</small></div>${remind}${close}</div>${one({ ...row, owed: true })}</article>`;
}

/** A creature's name on a card: numbered like the encounter does when several share it. */
export function cardName({ actor, name }) {
  const number = namesakeNumbers(game.combat, game.user, { tokenNames: tokensSetNames() }).get(encounterEntry(actor)?.id);
  return number ? `${name} ${number}` : name;
}

const hpOf = (actor) => (actor.hitPoints?.max ? { now: actor.hitPoints.value, max: actor.hitPoints.max } : null);

/** What over() needs of a row whose damage was taken, by `takes`: the messages that say so. */
export const overView = (message, { actor, token }, takes) => ({ actor, hp: hpOf(token.actor), lost: lost(takes), became: becameOf(takes), undo: mayUndo(message, { token, taken: takes }) });

const foreseen = new Map();
/** Forgets what damage would do: something about a creature changed. */
export const forgetForecasts = () => foreseen.clear();
/** With what the user left out marked so. */
const withLeft = (what, message, actor) => (what.life ? { ...what, life: chosen(what.life, message.id, actor) } : what);
/** What each of `shares` of a damage roll would do to a creature: [{ share, total, why, sure, hp, life }]. Kept, as cards are drawn often. `save`: what it rolled against it. */
export function foresee(message, { actor, token, rolls = [0], save = null }, shares) {
  const key = [message.id, token.uuid, rolls, shares, save?.outcome].join("|");
  if (!foreseen.has(key)) {
    const { rollOptions } = applyOptions(message, token);
    const how = howOf(message, { save, index: rolls[0] });
    foreseen.set(key, shares.map((share) => {
      const what = outcomeOf(message, { actor, token, rolls }, share, rollOptions);
      return { share, ...what, life: foreseeLife(token.actor, { hp: what.hp, loss: what.total, ...how }) };
    }));
  }
  return foreseen.get(key).map((what) => withLeft(what, message, actor));
}

function healing(card, row) {
  const what = healedOf(card.message, row);
  return withLeft({ ...what, life: foreseeLife(row.token.actor, { hp: what.hp, loss: -what.total }) }, card.message, row.actor);
}

function rowView(card, row) {
  const { actor, texture } = row.token;
  const hp = hpOf(actor);
  const own = { actor: row.actor, name: cardName(row.token), heals: card.heals, down: Boolean(actor.isDead), img: stillImage(texture?.src), hp, taken: Boolean(row.taken), splash: !row.rolls.includes(0) };
  if (row.taken) return { ...own, lost: lost(row.taken), became: becameOf(row.taken), undo: mayUndo(card.message, row) };
  if (own.down) return own;
  return { ...own, shares: card.heals ? [healing(card, row)] : foresee(card.message, row, SHARES.map(([share]) => share)) };
}

export const dealtView = (card) => ({ mine: !game.user.isGM, caster: casterName(card), rolled: card.heals ? say("Healing", { n: card.total }) : rolledText(card.message, [0], typeName), rows: card.rows.map((row) => rowView(card, row)) });

/** Settled, and what to show anew after an undo or more damage. */
export const dealtState = (card) => ({ done: dealtDone(card), mark: card.rows.map((row) => row.taken?.map(({ id }) => id).join() ?? "").join("|") });
