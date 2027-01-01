// The creature card: should I target this? Distance, what helps, its defenses, and the few things to do with it.
// Tokens, the initiative tracker and the party frames all open this one card. It follows its token, keeps itself
// up to date, and closes with Escape, a click elsewhere or a second click on the same creature.
import { DOCK_TYPES, I18N, MODULE_ID } from "../constants.js";
import { needed } from "../domain/bar.js";
import { timeLeft } from "../domain/duration.js";
import { cardEffects } from "../foundry/actor-data.js";
import { showsHazard } from "../foundry/hazard.js";
import { combaterEditsIntel, combaterRecallOffer, combaterShowsIntel, editCombaterIntel, onCombaterChange, showCombaterIntel } from "../foundry/combater.js";
import { namesakeNumbers, ringOf, tokensSetNames } from "../foundry/creature.js";
import { applyHp } from "../foundry/gm.js";
import { encounterEntry, targetFacts } from "../foundry/moment.js";
import { fallsOn, heightOf, startFall } from "../foundry/falling.js";
import { burning, burnOf, burnText, help, offersHelp } from "../foundry/persistent-help.js";
import { rollRecoveryAndApply } from "../foundry/recovery.js";
import { flankPlan, hideSpots, offGuardTo, showSpots } from "../foundry/flank.js";
import { recallKnowledge } from "../foundry/use.js";
import { joinFacts, onBestiaryChange, openBestiary } from "../foundry/bestiary.js";
import { coverFrom, onVisionerChange } from "../foundry/visioner.js";
import { setting } from "../settings.js";
import { attachDetails } from "./details.js";
import { dockArea } from "./dock-place.js";
import { esc, tip } from "./dock-view.js";
import { attachKeyboard, focusKey, usingKeyboard } from "./keys.js";
import { openMenu } from "./menu.js";
import { focusToken, panTo, seenBy, tokenFor } from "./overlay.js";
import { badgeRects, cardOn, cardPosition, hasCard, healthText, hitsOn, saveDcFor, t, targetView, tokenRect } from "./target-card.js";

const SAVES = ["fortitude", "reflex", "will"];
// Saves, Perception and AC go in the defense tiles; whatever of them is vaguer than a number or a band stays a row.
const INTEL_SHOWN = ["weaknesses", "resistances", "immunities", "ac", "saves", "perception", "senses"];
const INTEL_TONE = { weaknesses: "good", resistances: "bad", immunities: "bad" };
const CLICK_SLOP = 5;
const REFRESH_DELAY = 60;
const signed = (n) => (Number(n) >= 0 ? `+${n}` : String(n));

/**
 * Defenses learned in Combater's Intel: a number from an exact entry ("Reflex DC 22", "Perception DC 30", "AC 34"), or
 * the band when the GM reveals bands ("Reflex: Mid", "AC: High"). Anything vaguer is left for the intel rows.
 */
function learnedDefenses(facts) {
  const values = {};
  const bands = {};
  const read = (id, slugOf, exact, offset) => {
    const entry = facts.find((f) => f.id === id);
    const rest = (entry?.values ?? []).filter((value) => {
      const [, name, number] = String(value).match(exact) ?? [];
      if (slugOf(name)) return !Number.isFinite((values[slugOf(name)] = Number(number) - offset));
      const [, banded, band] = String(value).match(/^(.+?): (.+)$/) ?? [];
      if (slugOf(banded)) return !(bands[slugOf(banded)] = band.trim());
      return true;
    });
    return [entry, rest];
  };
  const save = (name) => name && SAVES.find((s) => s === name.toLowerCase());
  const only = (slug) => (name) => name && name.toLowerCase() === slug && slug;
  const left = new Map([
    read("saves", save, /^(\S+) DC (\d+)$/i, 10),
    read("perception", only("perception"), /^(\S+) DC (\d+)$/i, 10),
    read("ac", only("ac"), /^(\S+) (\d+)$/i, 0),
  ].filter(([entry]) => entry));
  return { values, bands, facts: facts.flatMap((f) => (!left.has(f) ? [f] : left.get(f).length ? [{ ...f, values: left.get(f) }] : [])) };
}

/** A band's tone for the one attacking it: low is good news. */
const bandTone = (band) => (/low|weak/i.test(band) ? "good" : /high|extreme/i.test(band) ? "bad" : "mid");

/**
 * What the card shows. The caller says what can be done: `recall` (`recallBlocked`: why not any more), `intel` (open
 * what the party learned, once something is), `editsIntel` (the GM's editor of it), `treat`, `firstAid`, `stopBleed` and `helpOut` (persistent damage), `recover` (its recovery
 * check), `adjust`, `target` (and whether it is `aimed` at), `select`, `fall` (the GM has it fall), and for the GM `tools` ({ hidden, defeated,
 * nameShown }) while it is in an encounter. `why`: through what it is off-guard; `plan`: where to flank it from
 * (foundry/flank.js). `number` tells creatures of the same name apart.
 */
export function cardView(token, { user, from = null, shared = false, hits = [], saveDC = null, cover = null, recall = false, recallBlocked = "", intel: canOpenIntel = false, editsIntel = false, treat = false, firstAid = false, stopBleed = false, helpOut = false, recover = false, adjust = false, target = false, aimed = false, select = false, fall = false, ping = false, tools = null, number = null, why = null, plan = null } = {}) {
  const v = targetView(token, { user, from });
  if (!v) return null;
  const { actor } = token;
  const known = v.known || (shared && v.player);
  const facts = targetFacts(token.offScene ? null : from, token, { known }) ?? {};
  const told = learnedDefenses(v.intel?.facts ?? []);
  // Combater's Intel and Bestiary Tracking know the same creature: what both have shows once.
  const learned = { ...v.bestiary?.values, ...told.values };
  const bands = { ...v.bestiary?.bands, ...told.bands };
  const intel = joinFacts(told.facts, v.bestiary?.facts ?? []);
  const finite = (n) => (Number.isFinite(n) ? n : null);
  const bandOf = (slug, n) => (known || n !== null ? null : bands[slug] ?? null);
  const saves = SAVES.map((slug) => ({ slug, mod: finite(known ? actor.saves?.[slug]?.mod : learned[slug]) })).map((s) => ({ ...s, band: bandOf(s.slug, s.mod) }));
  const ac = finite(known ? facts.ac : learned.ac);
  const perception = finite(known ? actor.perception?.mod : learned.perception);
  const all = saves.every((s) => s.mod !== null);
  const low = all ? Math.min(...saves.map((s) => s.mod)) : null;
  const marked = !actor.hasPlayerOwner && all && saves.some((s) => s.mod !== low);
  const dying = dyingOf(actor, v.conditions);
  const offGuard = facts.offGuard && from !== token && !dying;
  return {
    ...v,
    number,
    dying,
    conditions: v.conditions.filter((c) => c.slug !== "dying"),
    effects: cardEffects(actor, { known: v.known }).map(({ remaining, ...e }) => ({ ...e, detail: v.known, left: timeLeft(remaining ?? NaN, Boolean(globalThis.game?.combat?.started)) })),
    // Someone dying is unconscious, so always off-guard.
    offGuard, why: offGuard ? why : null, plan: offGuard || dying ? null : plan,
    cover,
    hits,
    saveRolls: Number.isFinite(saveDC) && !dying ? saveRolls(saves, saveDC) : [],
    defenses: known || v.player ? {
      ac, acBand: bandOf("ac", ac),
      // Flanking lowers it for this attacker only: the AC it has otherwise.
      acWas: ac !== null && offGuard && facts.rangedAc > ac ? facts.rangedAc : null,
      saves: saves.map((s) => ({ ...s, low: marked && s.mod === low })),
      // A player sees the question mark until it is learned; the GM's own creatures need no Perception tile.
      perception, perceptionBand: bandOf("perception", perception), showPerception: perception !== null || v.player,
    } : null,
    recallDC: user?.isGM && !actor.hasPlayerOwner ? actor.identificationDCs?.standard?.dc ?? null : null,
    intel,
    recall: recall && v.player,
    recallBlocked,
    // Combater's Intel window: everything learned, strikes and actions too, not only what fits on the card.
    intelOpen: canOpenIntel && Boolean(v.intel?.facts?.length),
    // Without it, the creature's page in Bestiary Tracking.
    bestiaryOpen: v.bestiary?.uuid ?? null,
    editsIntel, treat, firstAid, stopBleed, helpOut, recover, adjust, target, aimed, select, fall, ping, tools,
  };
}

/** How close to death: { label ("Dying 3"), max, dc } of the recovery check. Null when it isn't dying. */
function dyingOf(actor, conditions) {
  const condition = conditions.find((c) => c.slug === "dying");
  if (!condition) return null;
  const { max, recoveryDC } = actor.system?.attributes?.dying ?? {};
  return { label: condition.label, max: max ?? null, dc: Number.isFinite(recoveryDC) ? recoveryDC + (condition.value ?? 0) : null };
}

const dyingLine = (d, tr) => (d ? `<div class="docker-tc-dying"><b ${detailed("condition:dying")}>${esc(d.label)}${INFO}</b>${d.max ? `<span>${esc(tr("DiesAt", { value: d.max }))}</span>` : ""}${d.dc ? `<span>${esc(tr("RecoveryDC", { dc: d.dc }))}</span>` : ""}</div>` : "");

/** "Off-guard: flanked with Valeros", "Off-guard: Prone", or only that it is. */
function offGuardText(why, tr) {
  if (why?.flanked) return why.by ? tr("FlankedWith", { name: why.by }) : tr("Flanked");
  return why?.by ? tr("OffGuardBy", { name: why.by }) : tr("OffGuard");
}

const INFO = '<i class="fa-solid fa-circle-info docker-tc-info"></i>';
/** What opens the details card of one of its conditions or effects (details.js). `hint`: the card's last line. */
const detailed = (detail, hint = "") => `data-detail="${esc(detail)}" data-hint="${esc(hint)}"`;

/** An effect: its icon, name and value, and how long it lasts. Its text is for who may read the creature. */
function effectHtml(e, tr) {
  const left = e.left ? tr(`LeftLong.${e.left.unit}`, { n: e.left.n }) : "";
  return `<span class="docker-tc-cond docker-tc-effect" ${e.detail ? detailed(`item:${e.id}`, left) : tip([e.name, left].filter(Boolean).join("\n"))}>${e.img ? `<img src="${esc(e.img)}" alt="">` : ""}<span>${esc(e.label)}</span>${e.value ? ` <b>${esc(e.value)}</b>` : ""}${e.left ? `<small${e.left.last ? ' class="docker-tc-warn"' : ""}>${esc(tr(`Left.${e.left.unit}`, { n: e.left.n }))}</small>` : ""}${e.detail ? INFO : ""}</span>`;
}

function youLine(v, tr) {
  const bits = [
    v.distance ? `<b>${esc(v.distance)}</b>` : "",
    v.offGuard ? `<span class="docker-good" ${detailed("condition:off-guard")}>${esc(offGuardText(v.why, tr))}${INFO}</span>` : "",
    v.plan ? `<span>${esc(tr("NotOffGuard"))}</span><span class="docker-tc-flank"><i class="fa-solid fa-shoe-prints"></i> ${esc(tr("FlankWith", { name: v.plan.name, distance: v.plan.distance }))}</span>` : "",
    v.cover ? `<span class="docker-tc-warn">${esc(tr(`Cover.${v.cover}`))}</span>` : "",
    v.recallDC ? `<span ${tip(tr("RecallDC"))}><i class="fa-solid fa-brain"></i> <b>${v.recallDC}</b></span>` : "",
    // Off-guard is said once, whether it comes from the condition or from flanking.
    ...v.conditions.filter((c) => !(v.offGuard && c.slug === "off-guard")).map((c) => `<span class="docker-tc-cond" ${detailed(`condition:${c.slug}`)}>${c.img ? `<img src="${esc(c.img)}" alt="">` : ""}${esc(c.label)}${INFO}</span>`),
    ...(v.effects ?? []).map((e) => effectHtml(e, tr)),
  ].join("");
  return bits && `<div class="docker-tc-you">${bits}</div>`;
}

/** What it needs on each save this user knows, the likeliest to fail marked when they all are known. */
function saveRolls(saves, dc) {
  const known = saves.filter((s) => s.mod !== null).map((s) => ({ slug: s.slug, need: needed(s.mod, dc) }));
  const roll = (s) => parseInt(s.need, 10);
  const most = Math.max(...known.map(roll));
  const marked = known.length === saves.length && known.some((s) => roll(s) !== most);
  return known.map((s) => ({ ...s, best: marked && roll(s) === most }));
}

/** The rolls that hit it, and the ones it saves on against the dock's creature. */
function rollsLine(v, tr) {
  const chip = (label, need, best, hint = "") => `<span class="docker-tc-chip${best ? " docker-tc-good" : ""}"${hint ? ` ${tip(hint)}` : ""}>${esc(label)} <b>${esc(need)}</b></span>`;
  const row = (key, chips) => (chips.length ? `<div><span>${esc(tr(key))}</span><span>${chips.join("")}</span></div>` : "");
  const hits = v.hits ?? [];
  const uneven = hits.some((h) => h.need !== hits[0].need);
  const html = row("Hits", hits.map((h) => chip(h.label, h.need, uneven && h.need === hits[0].need, h.names?.join(", "))))
    + row("SavesOn", (v.saveRolls ?? []).map((s) => chip(tr(`Save.${s.slug}`), s.need, s.best)));
  return html && `<div class="docker-tc-intel docker-tc-rolls">${html}</div>`;
}

function defenseLine(v, tr) {
  const d = v.defenses;
  if (!d) return "";
  const cell = (label, value, low = false, band = null, was = null) => {
    const hint = low ? ` class="docker-tc-low" ${tip(tr("LowestSave"))}`
      : band ? ` class="docker-tc-band docker-tc-${bandTone(band)}" ${tip(tr("BandHint"))}`
      : value === null ? ` class="docker-tc-unknown" ${tip(tr("NotLearned"))}` : "";
    return `<span${hint}>${esc(label)}<b>${was === null ? "" : `<s>${esc(was)}</s> `}${esc(band ?? (value === null ? "?" : value))}</b></span>`;
  };
  const perception = d.showPerception ? cell(tr("Perception"), d.perception === null ? null : signed(d.perception), false, d.perceptionBand) : "";
  return `<div class="docker-tc-defs">${cell(tr("AC"), d.ac, false, d.acBand, d.acWas ?? null)}${d.saves.map((s) => cell(tr(`Save.${s.slug}`), s.mod === null ? null : signed(s.mod), s.low, s.band)).join("")}${perception}</div>`;
}

/** What the party knows, a row of chips per kind, under a header that opens all of it: Combater's Intel window or Bestiary Tracking's page. */
function intelLine(v, tr) {
  const shown = (v.intel ?? []).filter((f) => INTEL_SHOWN.includes(f.id)).sort((a, b) => INTEL_SHOWN.indexOf(a.id) - INTEL_SHOWN.indexOf(b.id));
  if (!shown.length && !v.intelOpen && !v.bestiaryOpen) return "";
  const none = (value) => /^(none|no\b)/i.test(String(value));
  const chip = (f, value) => `<span class="docker-tc-chip${none(value) ? " docker-tc-none" : INTEL_TONE[f.id] ? ` docker-tc-${INTEL_TONE[f.id]}` : ""}">${esc(value)}</span>`;
  const open = v.intelOpen || v.bestiaryOpen ? `<button type="button" data-card="${v.intelOpen ? "intel" : "bestiary"}" ${tip(tr(v.intelOpen ? "IntelOpen" : "BestiaryOpen"))}>${esc(tr("Open"))}<i class="fa-solid fa-up-right-from-square"></i></button>` : "";
  const rows = shown.map((f) => `<div class="docker-intel-${esc(f.id)}"><span>${esc(f.label)}</span><span>${f.values.map((value) => chip(f, value)).join("")}</span></div>`).join("");
  return `<div class="docker-tc-intel"><header><span><i class="fa-solid fa-brain"></i>${esc(tr("Intel"))}</span>${open}</header>${rows}</div>`;
}

function buttons(v, tr) {
  const text = (id, icon, key, on = false, main = false, off = "") => `<button type="button" class="${on ? "docker-on" : ""}${main ? "docker-tc-main" : ""}" data-card="${id}"${off ? ` disabled ${tip(off)}` : ""}><i class="fa-solid fa-${icon}"></i>${esc(tr(key))}</button>`;
  const icon = (id, name, key, on = false) => `<button type="button" class="docker-tc-icon${on ? " docker-on" : ""}" data-card="${id}" ${tip(tr(key))} aria-label="${esc(tr(key))}"><i class="fa-solid fa-${name}"></i></button>`;
  const x = v.tools;
  const aid = [v.firstAid ? text("firstAid", "kit-medical", "FirstAid", false, true) : "", v.stopBleed ? text("stopBleed", "droplet-slash", "StopBleed", false, true) : "", v.helpOut ? text("helpOut", "hand-holding-medical", "HelpOut", false, true) : "", v.recover ? text("recover", "heart-pulse", "Recover", false, true) : ""].join("");
  const row = [
    v.target ? (aid ? icon : text)("target", "crosshairs", v.aimed ? "Targeted" : "Aim", v.aimed) : "",
    v.plan ? text("where", "shoe-prints", "ShowWhere") : "",
    v.recall ? text("recall", "brain", "Recall", false, false, v.recallBlocked) : "",
    v.treat ? text("treat", "kit-medical", "Treat") : "",
    v.select ? icon("select", "arrow-pointer", "Select") : "",
    v.editsIntel ? icon("editIntel", "brain", "EditIntel") : "",
    v.fall ? icon("fall", "person-falling", "Fall") : "",
    v.ping ? icon("ping", "signal-stream", "Ping") : "",
    x ? `<span class="docker-tc-tools">${icon("toggleHidden", x.hidden ? "eye-slash" : "eye", x.hidden ? "Reveal" : "Hide", x.hidden)}${icon("toggleDefeated", "skull", x.defeated ? "Undefeated" : "Defeated", x.defeated)}${x.nameShown === null || x.nameShown === undefined ? "" : icon("toggleName", "signature", x.nameShown ? "HideName" : "RevealName", x.nameShown)}</span>` : "",
  ].join("");
  const adjust = v.adjust ? `<div class="docker-tc-adjust"><input type="number" min="0" placeholder="0" aria-label="${esc(tr("Amount"))}"><button type="button" data-card="damage">${esc(tr("Damage"))}</button><button type="button" data-card="heal">${esc(tr("Heal"))}</button></div>` : "";
  return `${aid ? `<div class="docker-tc-acts">${aid}</div>` : ""}${row ? `<div class="docker-tc-acts">${row}</div>` : ""}${adjust}`;
}

export function cardHtml(v, tr = t) {
  if (!v) return "";
  // Only for who may know the numbers: a state drawn as a bar looks like an amount. Nothing is left of a dying creature's.
  const ring = v.health?.reveal && !v.dying ? ringOf(v.health) : null;
  const level = Number.isFinite(v.level) ? ` <small>${esc(tr("Level", { level: v.level }))}</small>` : "";
  const hidden = v.tools?.nameShown === false ? `<i class="fa-solid fa-signature-slash" ${tip(tr("NameHidden"))}></i> ` : "";
  return `<header><span>${hidden}<b>${esc(v.number ? `${v.name} ${v.number}` : v.name)}</b>${level}</span>${healthText(v.health, tr)}${ring ? `<i class="docker-tc-bar docker-tone-${ring.tone}" style="--ratio:${(ring.ratio * 100).toFixed(0)}%"></i>` : ""}</header>${dyingLine(v.dying, tr)}${youLine(v, tr)}${defenseLine(v, tr)}${rollsLine(v, tr)}${intelLine(v, tr)}${buttons(v, tr)}`;
}

/** Where the card goes when a button opened it: above the button, its right edges level, or under it at the top of the screen. */
export function cardAbove(button, card, view) {
  const gap = 8;
  const above = button.top - card.height - gap;
  return { left: Math.max(gap, Math.min(view.width - card.width - gap, button.right - card.width)), top: above >= gap ? above : button.bottom + gap };
}

/** The token a click on the map opens the card for, or null: a drag, another tool, or a creature the dock shows. */
export function clickedToken(token, { button = 0, moved = 0, tool = "select", shift = false } = {}, { dock = false } = {}) {
  if (!hasCard(token?.actor) || button !== 0 || moved > CLICK_SLOP || tool !== "select" || shift) return null;
  // A click selects these for the dock, which then shows more than the card would.
  return dock && ((token.actor.isOwner && DOCK_TYPES.includes(token.actor.type)) || showsHazard(token.actor)) ? null : token;
}

/**
 * What a player's click on a token of someone else does to their targets: { on, releaseOthers } for setTarget, or null.
 * A click always targets, so opening the card again doesn't lose the target; Shift adds the token or takes it off.
 */
export function clickAim(token, { button = 0, moved = 0, tool = "select", shift = false, alt = false } = {}, user = game.user) {
  if (!hasCard(token?.actor) || token.isOwner || user.isGM || button !== 0 || moved > CLICK_SLOP || tool !== "select" || alt) return null;
  return shift ? { on: !token.isTargeted, releaseOthers: false } : { on: true, releaseOthers: true };
}

/** Smart Target already targets on a click: doing it here too would undo its toggling. */
function smartTargetAims() {
  if (!game.modules.get("smarttarget")?.active) return false;
  try {
    return game.settings.get("smarttarget", "targeting")?.mode === "always";
  } catch {
    return false;
  }
}

let current = null;

/** Opens the card, if it is on. `creature`: { token, actor, combatant }; `anchor`: where it goes without a token. */
export const openCard = (creature, anchor = null) => current?.open(creature, anchor) ?? false;

/** The dock's target: opens its card above `button`, or closes it. */
export function toggleCard(token, button) {
  if (current?.shows(token)) current.close();
  else current?.open({ token }, button, { above: true });
}

/** A creature's card above `button` (a party member in the GM's empty dock), or closed if it shows already. */
export function toggleCreatureCard(creature, button) {
  const actor = creature.token?.actor ?? creature.actor;
  if (current?.element && current.creature?.actor === actor) current.close();
  else current?.open(creature, button, { above: true });
}

/**
 * The key: the card of the creature pointed at (on the map, in the tracker or the party frames), else of the one on the
 * dock, `shown`. Closes it if it shows already. Says whether it did anything, so the key goes on to others if not.
 */
export function toggleCardByKey(shown = null) {
  const pointed = canvas.tokens?.hover;
  const token = pointed?.actor ? pointed : shown;
  if (!token || !current) return false;
  if (current.shows(token)) {
    current.close();
    return true;
  }
  return current.open({ token });
}

/** Says so, as Foundry's own tracker does, when this user can't see the token. */
function unseen(token) {
  if (!token || seenBy(token)) return false;
  ui.notifications.warn("COMBATANT.WarnNonVisibleToken", { localize: true });
  return true;
}

/** Targets a creature from the tracker or the party frames, or stops targeting it; Shift keeps the other targets. */
export function aimAt(token, { shiftKey = false } = {}) {
  if (token && !unseen(token)) token.setTarget(!token.isTargeted, { releaseOthers: !shiftKey });
}

/**
 * A click on a creature in the tracker or the party frames: shows where it is and opens its card. A player's own
 * creature is selected instead, for the dock to show.
 */
export function pickCreature({ token = null, actor = token?.actor, combatant = null }, anchor) {
  if (unseen(token)) return;
  const own = !game.user.isGM && actor?.isOwner;
  if (!own && openCard({ token, actor, combatant }, anchor)) {
    if (token) void panTo(token);
    return;
  }
  // A player's own creature goes to the dock, token or not (selecting can fail with another tool in use).
  const dock = own && setting("dockShow") ? current?.getDock() : null;
  if (dock) {
    dock.show(actor);
    if (token) void panTo(token);
  } else if (token) void focusToken(token);
  else if (own) ui.notifications.info(game.i18n.format(`${I18N}.Warn.NotHere`, { name: actor.name }));
}

export const isCardOpen = (token) => current?.shows(token) ?? false;

export function registerCreatureCard({ getActor, getDock = () => null, onOpen = () => {} }) {
  const card = new CreatureCard({ getActor, getDock, onOpen });
  current = card;
  return card;
}

class CreatureCard {
  constructor({ getActor, getDock, onOpen }) {
    this.getActor = getActor;
    this.onOpen = onOpen;
    this.getDock = getDock;
    this.creature = null;
    this.element = null;
    this.anchor = null;
    this.timer = null;
    // The creature whose card the click under way just closed.
    this.closed = null;
    this.listen();
  }

  shows(token) {
    return Boolean(this.element) && this.creature?.token === token;
  }

  open(creature, anchor = null, { above = false } = {}) {
    if (!cardOn()) return false;
    const actor = creature.token?.actor ?? creature.actor;
    if (!hasCard(actor)) return false;
    const again = this.closed === actor;
    this.close();
    this.closed = null;
    if (again) return true;
    this.creature = { ...creature, actor };
    this.anchor = anchor?.getBoundingClientRect?.() ?? null;
    this.above = above;
    // Opened by keyboard, the card takes the focus, and gives it back to the row when it closes.
    this.back = anchor && usingKeyboard() ? { list: anchor.closest(".docker-overlay"), key: focusKey(anchor) } : null;
    this.onOpen();
    this.draw();
    return true;
  }

  /** `keepSpots`: the places to flank from stay marked on the map, until either creature moves or the turn ends. */
  close({ keepSpots = false } = {}) {
    clearTimeout(this.timer);
    this.hideDetails?.();
    if (!keepSpots) this.unmark();
    const focused = Boolean(this.element?.contains(document.activeElement));
    this.element?.remove();
    this.element = null;
    this.creature = null;
    if (focused && this.back?.key) this.back.list?.querySelector(this.back.key)?.focus();
    this.back = null;
  }

  unmark() {
    if (this.marked) hideSpots();
    this.marked = null;
  }

  /** The token, or a stand-in for a creature that has none here. */
  get token() {
    const { token, actor, combatant } = this.creature;
    if (token && !token.destroyed) return token;
    return { actor, offScene: true, name: combatant?.name ?? actor.name, document: combatant?.token ?? { playersCanSeeName: true } };
  }

  draw() {
    if (!this.creature) return;
    const { token } = this;
    const { user } = game;
    const { actor } = token;
    const here = !token.offScene;
    if (here && !token.visible) {
      this.close();
      return;
    }
    const own = this.getActor();
    const from = tokenFor(own);
    const combatant = this.creature.combatant ?? encounterEntry(actor);
    const ally = actor !== own && (actor.hasPlayerOwner || actor.alliance === "party");
    const canAct = Boolean(this.getDock()?.actor);
    const gm = user.isGM && setting("encounterInfoEnabled") && setting("encounterInfoShow");
    const hp = actor.system?.attributes?.hp;
    const dying = Boolean(actor.hasCondition?.("dying"));
    const offer = here && own ? combaterRecallOffer(own, token) : null;
    const why = here && from && from !== token ? offGuardTo(from, token) : null;
    this.plan = why && !why.offGuard ? flankPlan(from, token) : null;
    const view = cardView(token, {
      user, from, why, plan: this.plan,
      shared: setting("rollNeededShared"),
      hits: here ? hitsOn(from, token, { user }) : [],
      saveDC: here ? saveDcFor(from, token) : null,
      cover: here ? coverFrom(from, token) : null,
      // Your character recalls whether or not the dock shows it; there is always more to learn.
      recall: here && Boolean(own),
      recallBlocked: offer?.blocked ? offer.hint : "",
      intel: here && combaterShowsIntel(),
      editsIntel: Boolean(user.isGM) && combaterEditsIntel(actor),
      firstAid: canAct && here && ally && dying && Boolean(own?.skills?.medicine),
      stopBleed: canAct && here && ally && !dying && !actor.isDead && Boolean(own?.skills?.medicine && burnOf(actor, "bleed")),
      helpOut: canAct && here && (ally || actor === own) && !actor.isDead && offersHelp() && burning(actor).length > 0,
      recover: dying && actor.isOwner && typeof actor.rollRecovery === "function",
      number: combatant ? namesakeNumbers(game.combat, user, { tokenNames: tokensSetNames() }).get(combatant.id) ?? null : null,
      treat: canAct && here && ally && !dying && !game.combat?.started && own?.skills?.medicine?.rank > 0 && hp?.value < hp?.max,
      adjust: here && actor.isOwner && Boolean(hp?.max),
      target: here && token !== from,
      aimed: user.targets.has(token),
      select: here && actor.isOwner && !token.controlled,
      fall: here && Boolean(user.isGM) && !actor.isDead && fallsOn() && heightOf(token.document) > 0,
      ping: here && Boolean(combatant),
      tools: gm && combatant ? { hidden: Boolean(combatant.hidden), defeated: Boolean(combatant.isDefeated ?? combatant.defeated), nameShown: actor.hasPlayerOwner || !game.pf2e?.settings?.tokens?.nameVisibility ? null : combatant.playersCanSeeName !== false } : null,
    });
    // A redraw while an amount is typed keeps it.
    const old = this.element?.querySelector("input");
    const typed = old ? { value: old.value, focused: old === document.activeElement } : null;
    const held = this.element && this.keys?.held();
    const opening = !this.element;
    if (opening) {
      this.element = document.createElement("aside");
      this.element.className = `${MODULE_ID} docker-target`;
      this.element.addEventListener("click", (event) => void this.act(event));
      this.element.addEventListener("keydown", (event) => this.key(event));
      this.keys = attachKeyboard(this.element);
      this.hideDetails = attachDetails(this.element, () => this.creature?.actor, undefined, { place: () => this.awaySide(), pressHides: false });
      document.body.append(this.element);
    }
    this.element.innerHTML = cardHtml(view, (key, data) => t(key, data));
    const input = typed && this.element.querySelector("input");
    if (input) {
      input.value = typed.value;
      if (typed.focused) input.focus();
    }
    this.place();
    this.hideDetails.ifGone();
    if (held) this.keys.restore(held);
    else if (opening && this.back) this.element.querySelector("button")?.focus();
  }

  /** The side of the card away from its token, for the details card: "left", "right", or whichever has room. */
  awaySide() {
    if (this.token.offScene || this.above) return "auto";
    return this.element.getBoundingClientRect().left >= tokenRect(this.token).right ? "right" : "left";
  }

  place() {
    if (!this.element) return;
    const { token } = this;
    if (this.above && this.anchor) {
      const { left, top } = cardAbove(this.anchor, this.element.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
      this.element.style.left = `${left}px`;
      this.element.style.top = `${top}px`;
      return;
    }
    const at = token.offScene ? this.anchor && { left: this.anchor.left, right: this.anchor.right, top: this.anchor.bottom + 8 } : tokenRect(token);
    const dockElement = this.getDock()?.element;
    const dock = dockElement && dockArea(dockElement);
    // Above the dock, as long as the dock is at the bottom.
    const height = dock?.height && dock.top > window.innerHeight / 2 ? dock.top : window.innerHeight;
    const { left, top } = cardPosition(at || { left: 80, right: 80, top: 80 }, this.element.getBoundingClientRect(), { width: window.innerWidth, height }, token.offScene ? [] : badgeRects());
    this.element.style.left = `${left}px`;
    this.element.style.top = `${top}px`;
  }

  refresh() {
    if (!this.element) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.draw(), REFRESH_DELAY);
  }

  key(event) {
    if (!event.target.matches("input")) return;
    // Foundry would otherwise read the digits as hotbar keys.
    if (event.key !== "Escape") event.stopPropagation();
    if (event.key === "Enter") void this.adjust(event.shiftKey ? -1 : 1);
  }

  async adjust(sign) {
    const input = this.element?.querySelector("input");
    const amount = Math.abs(Math.trunc(Number(input?.value)));
    if (!amount) return;
    input.value = "";
    await applyHp([this.token], amount * sign, "");
  }

  /** Helping against persistent damage; against which, when there are several. */
  helpWith(button) {
    const { token } = this, list = burning(token.actor);
    const start = (condition) => condition && void help(this.getActor(), token, condition);
    if (list.length < 2) return void start(list[0]);
    openMenu(button, { title: t("HelpOut"), items: list.map((condition) => ({ value: condition.id, label: burnText(condition), img: condition.img })), onPick: (id) => start(list.find((condition) => condition.id === id)) });
  }

  async act(event) {
    const button = event.target.closest("[data-card]");
    if (!button || !this.creature) return;
    const { token } = this;
    const combatant = this.creature.combatant ?? encounterEntry(token.actor);
    const aim = () => token.setTarget(true, { releaseOthers: true });
    const use = (slug, data = {}) => this.getDock()?.runAction("basicAction", { slug, ...data }, event, button);
    switch (button.dataset.card) {
      case "target": token.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey }); break;
      // Aimed first, so the roll and the GM know who it is about.
      case "recall":
        aim();
        if (this.getDock()?.actor) use("recall-knowledge");
        else await recallKnowledge(this.getActor());
        break;
      // The card would lie over the very squares.
      case "where":
        if (!this.plan) break;
        showSpots(this.plan);
        this.marked = [tokenFor(this.getActor())?.document, token.document];
        this.close({ keepSpots: true });
        return;
      case "intel": this.close(); await showCombaterIntel(token); return;
      case "bestiary": {
        const uuid = targetView(token, { user: game.user })?.bestiary?.uuid;
        this.close();
        if (uuid) await openBestiary(uuid);
        return;
      }
      case "editIntel": await editCombaterIntel(token.actor); return;
      case "treat": aim(); use("treat-wounds", { statistic: "medicine" }); break;
      case "firstAid": aim(); use("administer-first-aid", { statistic: "medicine", variant: "stabilize" }); break;
      case "stopBleed": aim(); use("administer-first-aid", { statistic: "medicine", variant: "stop-bleeding" }); break;
      case "helpOut": this.helpWith(button); return;
      case "recover": await rollRecoveryAndApply(token.actor, event); break;
      case "select": this.close(); await focusToken(token); return;
      case "fall": this.close(); await startFall(token.document); return;
      case "ping": void canvas.ping(token.center); break;
      case "damage": await this.adjust(1); break;
      case "heal": await this.adjust(-1); break;
      case "toggleHidden": await combatant?.update({ hidden: !combatant.hidden }); break;
      case "toggleDefeated": await (combatant?.toggleDefeated ? combatant.toggleDefeated() : combatant?.update({ defeated: !combatant.defeated })); break;
      case "toggleName": await combatant?.toggleNameVisibility?.(); break;
      default: return;
    }
    this.refresh();
  }

  listen() {
    let press = null;
    document.addEventListener("pointerdown", (event) => {
      const inside = this.element?.contains(event.target);
      this.closed = null;
      const onMap = event.target?.id === "board";
      press = onMap ? { x: event.clientX, y: event.clientY, token: canvas.tokens?.hover ?? null } : null;
      if (!this.element || inside || event.button !== 0) return;
      // Using the dock or a menu it opened doesn't put the card away.
      if (event.target.closest?.(`#${MODULE_ID}-dock, .docker-menu, .docker-detail`)) return;
      const { actor } = this.creature;
      this.close({ keepSpots: onMap });
      this.closed = actor;
    }, { capture: true });
    // A drawer of the dock opens where the card lies.
    Hooks.on(`${MODULE_ID}.tabOpened`, () => this.element && this.close());
    document.addEventListener("pointerup", (event) => {
      if (!press) return;
      const { x, y, token } = press;
      press = null;
      const click = { button: event.button, moved: Math.hypot(event.clientX - x, event.clientY - y), tool: canvas.tokens?.active ? game.activeTool ?? "select" : "none", shift: event.shiftKey, alt: event.altKey };
      const aim = setting("clickTargets") && !smartTargetAims() ? clickAim(token, click) : null;
      if (aim) token.setTarget(aim.on, { releaseOthers: aim.releaseOthers });
      const found = clickedToken(token, click, { dock: Boolean(this.getDock()) && setting("dockShow") });
      if (found) this.open({ token: found });
    }, { capture: true });
    document.addEventListener("dblclick", (event) => {
      if (!this.element?.contains(event.target)) this.close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.element || document.querySelector(".docker-menu")) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }, { capture: true });

    const refresh = () => this.refresh();
    for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant", "controlToken"]) Hooks.on(hook, refresh);
    Hooks.on("targetToken", (user) => {
      if (user === game.user) refresh();
    });
    Hooks.on("updateCombat", (_combat, changes) => ("turn" in changes || "round" in changes) && this.unmark());
    Hooks.on("updateToken", (doc, changes) => {
      if (this.marked?.includes(doc) && ("x" in changes || "y" in changes)) this.unmark();
      if (this.element) void Promise.resolve(doc.object?.movementAnimationPromise).finally(refresh);
    });
    Hooks.on("canvasPan", () => this.place());
    Hooks.on("canvasTearDown", () => this.close());
    Hooks.on("deleteToken", (doc) => {
      if (this.creature?.token?.document === doc) this.close();
    });
    onCombaterChange(refresh);
    onBestiaryChange(refresh);
    onVisionerChange(refresh);
  }
}
