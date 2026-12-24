// The GM's card for an attack's damage, above the dock: what it does to whom, full, half or double, and back again.
import { I18N } from "../constants.js";
import { dealtDone } from "../domain/incoming.js";
import { canUndo, lost, outcomeOf, rolledText } from "../foundry/dealt.js";
import { applyOptions, blockingShield, casterName, rollersOf } from "../foundry/incoming.js";
import { namesakeNumbers, tokensSetNames } from "../foundry/creature.js";
import { encounterEntry } from "../foundry/moment.js";
import { esc, stillImage } from "./dock-view.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Incoming.${key}`, data) : game.i18n.localize(`${I18N}.Incoming.${key}`));
const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const button = (action, text, { cls = "", attrs = "" } = {}) => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${text}</button>`;
const typeName = (type) => (CONFIG.PF2E.damageTypes?.[type] ? game.i18n.localize(CONFIG.PF2E.damageTypes[type]).toLowerCase() : type ?? "");
const SHARES = [[1, "Apply"], [0.5, "HalfOf"], [2, "DoubleOf"]];
// A longer list of kinds is told on hover.
const SHORT = 28;

const about = (what) => (what.sure ? what.why.map(({ kind, label }) => say(`Why.${kind}`, { what: label })).join(", ") : say("NotSure"));
const down = () => `<small>${esc(say("Down"))}</small>`;
const notes = (row) => [about(row.shares[0]), row.mayBlock ? say("MayBlock") : ""].filter(Boolean).map((text) => `<em>${esc(text)}</em>`).join("");
const apply = (row, [share, key], at) => button("apply", `${share === 1 ? icon("droplet") : ""}${esc(say(key, { n: row.shares[at].total }))}`, { cls: share === 1 ? "docker-in-go" : "", attrs: `data-share="${share}" data-row="${esc(row.actor)}"` });
const undo = (row, text) => (row.undo ? button("undo", `${icon("rotate-left")}${text ? esc(text) : ""}`, { attrs: `data-row="${esc(row.actor)}" ${text ? "" : `aria-label="${esc(say("Undo"))}" data-tooltip="${esc(say("Undo"))}"`}` }) : "");
const took = (row) => `<b class="${row.lost > 0 ? "docker-in-bad" : ""}">${esc(row.lost > 0 ? say("TookOf", { n: row.lost }) : say("TookNone"))}</b>`;

function change({ hp }) {
  if (!hp) return "";
  const part = (n) => `${Math.max(0, Math.min(100, (n / hp.max) * 100)).toFixed(1)}%`;
  return `<span>${hp.now} <s>→</s> <b>${hp.then}</b> ${esc(say("Hp"))}</span><span class="docker-in-hp" aria-hidden="true"><i style="width:${part(hp.then)}"></i><u style="left:${part(hp.then)};width:${part(hp.now - hp.then)}"></u></span>`;
}

function one(row) {
  if (row.taken) return `<div class="docker-in-row">${took(row)}<small class="docker-in-grow">${row.hp ? esc(say("HpLeft", { hp: row.hp.now, max: row.hp.max })) : ""}</small>${undo(row, say("Undo"))}</div>`;
  if (row.down) return `<div class="docker-in-row">${down()}</div>`;
  const does = SHARES.map((share, at) => apply(row, share, at)).join("");
  return `<div class="docker-in-row docker-in-change">${change(row.shares[0])}${notes(row)}</div><div class="docker-in-row">${does}</div>`;
}

function line(row) {
  const under = row.taken || row.down ? (row.hp ? say("HpLeft", { hp: row.hp.now, max: row.hp.max }) : "") : [row.shares[0].hp ? `${row.shares[0].hp.now} → ${row.shares[0].hp.then} ${say("Hp")}` : "", about(row.shares[0]), row.mayBlock ? say("MayBlock") : ""].filter(Boolean).join(" · ");
  const does = row.taken ? `${took(row)}${undo(row)}` : row.down ? down()
    : `${button("apply", esc(row.shares[0].total), { cls: "docker-in-go", attrs: `data-share="1" data-row="${esc(row.actor)}" aria-label="${esc(say("Apply", { n: row.shares[0].total }))}"` })}${button("apply", esc(say("HalfOnly")), { attrs: `data-share="0.5" data-row="${esc(row.actor)}" data-tooltip="${esc(say("HalfOf", { n: row.shares[1].total }))}"` })}`;
  return `<div class="docker-in-row docker-in-who">${row.img ? `<img src="${esc(row.img)}" alt="">` : icon("burst")}<span>${esc(row.name)}<small>${esc(under)}</small></span>${does}</div>`;
}

/** `view`: { caster, rolled, rows: [{ actor, name, img, shares: [full, half, double], hp, taken, lost, undo, down, mayBlock, splash }] }. */
export function dealtCard(card, view) {
  const { rows } = view;
  const single = rows.length === 1;
  const splashed = rows.filter((row) => row.splash).length;
  const whom = single ? say("At", { who: view.caster || say("AHit"), target: rows[0].name }) : [view.caster, say("HitCount", { n: rows.length - splashed }), splashed ? say("SplashCount", { n: splashed }) : ""].filter(Boolean).join(" · ");
  const long = view.rolled.length > SHORT;
  const chip = `<span class="docker-in-chip"${long ? ` data-tooltip="${esc(view.rolled)}"` : ""}>${esc(long ? say("Damage", { n: card.total }) : view.rolled)}</span>`;
  const left = rows.filter((row) => !row.taken && !row.down).length;
  const all = !single && left > 1 ? `<div class="docker-in-row">${button("applyAll", `${icon("droplet")}${esc(say("ApplyAll"))}`, { cls: "docker-in-go" })}</div>` : "";
  const close = button("dismiss", icon("xmark"), { cls: "docker-in-x", attrs: `aria-label="${esc(say("Dismiss"))}" data-tooltip="${esc(say("DismissHint"))}"` });
  return `<article class="docker-in-card" data-kind="dealt" data-card="${esc(card.id)}"><div class="docker-in-row">${card.img ? `<img src="${esc(card.img)}" alt="">` : icon("burst")}<div class="docker-in-name"><b>${esc(card.name || say("AHit"))}</b><small>${esc(whom)}</small></div>${chip}${close}</div>${single ? one(rows[0]) : rows.map(line).join("")}${all}</article>`;
}

function rowView(card, row) {
  const { actor, name, texture } = row.token;
  const hp = actor.hitPoints?.max ? { now: actor.hitPoints.value, max: actor.hitPoints.max } : null;
  const number = namesakeNumbers(game.combat, game.user, { tokenNames: tokensSetNames() }).get(encounterEntry(actor)?.id);
  const own = { actor: row.actor, name: number ? `${name} ${number}` : name, down: Boolean(actor.isDead), img: stillImage(texture?.src), hp, taken: Boolean(row.taken), splash: !row.rolls.includes(0) };
  if (row.taken) return { ...own, lost: lost(row.taken), undo: canUndo(row.taken) };
  if (own.down) return own;
  const { rollOptions } = applyOptions(card.message, row.token);
  return { ...own, shares: SHARES.map(([share]) => outcomeOf(card.message, row, share, rollOptions)), mayBlock: Boolean(blockingShield(actor) && rollersOf(actor).length) };
}

export const dealtView = (card) => ({ caster: casterName(card), rolled: rolledText(card.message, [0], typeName), rows: card.rows.map((row) => rowView(card, row)) });

/** Settled, and what to show anew after an undo or more damage. */
export const dealtState = (card) => ({ done: dealtDone(card), mark: card.rows.map((row) => row.taken?.map(({ id }) => id).join() ?? "").join("|") });
