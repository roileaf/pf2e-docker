// Hover a token: a small tag above it with its distance, its health and one thing that helps. A click opens the
// full card (creature-card.js). `targetView` is what this user may know, for the tag, the card and the dock.
import { I18N, MODULE_ID } from "../constants.js";
import { stateLabel, stateStyle } from "../domain/health.js";
import { bestiaryFacts } from "../foundry/bestiary.js";
import { combaterIntel } from "../foundry/combater.js";
import { creatureConditions, creatureHealth, mayRead, tokensSetNames } from "../foundry/creature.js";
import { isActing, readRecord, turnFor } from "../foundry/economy-store.js";
import { hitList, saveDcOn } from "../foundry/hits.js";
import { targetFacts } from "../foundry/moment.js";
import { healthHidden, onVisionerChange } from "../foundry/visioner.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";
import { tokenFor } from "./overlay.js";

const SHOW_DELAY = 150;
export const t = (key, data) => (data ? game.i18n.format(`${I18N}.Target.${key}`, data) : game.i18n.localize(`${I18N}.Target.${key}`));

/** `token.offScene`: a stand-in for a creature without a token here, so nothing about its place is known. */
export function targetView(token, { user, from = null } = {}) {
  const actor = token?.actor;
  if (!actor) return null;
  const isGM = Boolean(user?.isGM);
  const owner = Boolean(actor.isOwner);
  const known = mayRead(actor, user);
  const nameVisible = known || !tokensSetNames() || token.document?.playersCanSeeName;
  let distance = null;
  if (from && from !== token && !token.offScene) {
    // The system's distance: edge to edge for big creatures, elevation included.
    const value = from.distanceTo(token);
    if (Number.isFinite(value)) distance = `${Math.round(value)} ${canvas.scene?.grid?.units ?? ""}`.trim();
  }
  return {
    name: nameVisible ? token.name : t("Unknown"),
    level: known && Number.isFinite(actor.level) ? actor.level : null,
    kind: actor.type,
    known,
    health: (isGM || !owner) && !token.offScene && healthHidden(token) ? null : withState(creatureHealth(actor, { reveal: known }), isGM),
    conditions: creatureConditions(actor),
    distance,
    // Party members are known to the table: nothing to recall about them.
    player: !known && !(actor.hasPlayerOwner || actor.alliance === "party"),
    intel: known ? null : combaterIntel(token.document),
    bestiary: known ? null : bestiaryFacts(token.document),
  };
}

/** What the dock's creature needs to hit this one with each attack that reaches, when this user may know its AC; none outside a fight. */
export function hitsOn(from, token, { user = game.user } = {}) {
  if (!from?.actor || !turnFor(from.actor)) return [];
  const known = Boolean(user.isGM) || setting("rollNeededShared");
  const { ac, rangedAc } = known ? targetFacts(from, token, { known }) ?? {} : {};
  return hitList(from, token, { ac, rangedAc, attacks: isActing(from.actor) ? readRecord(from.actor)?.attacks ?? 0 : 0, spellName: t("SpellAttack") });
}

/** The DC this creature saves against when the dock's creature casts; null outside a fight. */
export const saveDcFor = (from, token) => (from?.actor && turnFor(from.actor) ? saveDcOn(from, token) : null);

/** Whether a click on a creature opens its card. */
export const cardOn = () => Boolean(setting("creatureCardEnabled") && setting("creatureCardShow"));

/** Whether there is anything for the card to say: chests, merchants and the party's token have no defenses, health or lore. */
export const hasCard = (actor) => Boolean(actor) && !["loot", "party"].includes(actor.type);

/** Whether the dock already says this creature's distance: for its target, when there is no card to open instead. */
export const dockHasDistance = ({ dock, aimed }) => Boolean(dock && aimed && !cardOn());

// The easiest attack, and the next one to compare it with.
const TAG_HITS = 2;

/** { distance, health, fact } or null when there is nothing to say. `distanceShown`: the dock has it already. */
export function tagView(token, { user, from = null, hits = [], distanceShown = false } = {}) {
  const v = targetView(token, { user, from });
  if (!v) return null;
  const ac = user?.isGM && !token.actor.hasPlayerOwner ? Number(token.actor.system?.attributes?.ac?.value) : NaN;
  const fact = hits.length ? { kind: "hit", hits: hits.slice(0, TAG_HITS) }
    : v.conditions.length ? { kind: "condition", text: v.conditions[0].label, more: v.conditions.length - 1 }
      : Number.isFinite(ac) && ac > 0 ? { kind: "ac", text: `AC ${ac}` } : null;
  const distance = distanceShown ? null : v.distance;
  return distance || v.health || fact ? { distance, health: v.health, fact } : null;
}

// The GM also sees the word the players see, beside the numbers.
const withState = (health, shown) => (health && shown ? { ...health, stateShown: true } : health);

export function healthText(h, tr) {
  if (!h) return "";
  const state = `<b class="docker-tc-hp docker-tone-text-${h.state.tone}"${stateStyle(h.state)}>${esc(stateLabel(h.state, tr))}</b>`;
  return h.reveal
    ? `${h.stateShown ? state : ""}<b class="docker-tc-hp docker-tone-text-${h.tone}">${h.value}/${h.max}${h.temp ? ` <span class="docker-temp">+${h.temp}</span>` : ""}</b>`
    : state;
}

const hitsText = (hits, tr) => (hits.length === 1 ? esc(tr("HitsWith", { name: hits[0].label, roll: hits[0].need }))
  : `${esc(tr("Hits"))} ${hits.map((h) => `<b>${esc(h.need)}</b> ${esc(h.label)}`).join(" · ")}`);

export function tagHtml(v, tr = t) {
  if (!v) return "";
  const f = v.fact;
  const fact = !f ? "" : f.kind === "hit" ? `<small class="docker-tag-hits">${hitsText(f.hits, tr)}</small>`
    : `<small class="docker-tag-${f.kind}">${esc(f.text)}${f.more ? ` +${f.more}` : ""}</small>`;
  const line = `${v.distance ? `<b>${esc(v.distance)}</b>` : ""}${healthText(v.health, tr)}`;
  return `${line ? `<div>${line}</div>` : ""}${fact}`;
}

const VISIONER_BADGES = "#pf2e-visioner-tooltip-badge-layer > *";
const EDGE = 8;
const GAP = 12;

/** The badges Visioner shows above this token. */
const ownBadges = (token, badges) => badges.filter((b) => Math.abs(b.bottom - token.top) <= GAP && Math.abs((b.left + b.right) / 2 - (token.left + token.right) / 2) <= (b.right - b.left) * 2);

/** Above the token and its badges, centred; below it when the top of the screen is too close. */
export function tagPosition(token, size, view, badges = []) {
  const left = Math.max(EDGE, Math.min(view.width - size.width - EDGE, (token.left + token.right - size.width) / 2));
  const top = Math.min(token.top, ...ownBadges(token, badges).map((b) => b.top)) - EDGE - size.height;
  return { left, top: top >= EDGE ? top : Math.min(view.height - size.height - EDGE, token.bottom + EDGE) };
}

/**
 * Where the card goes: right of the token, or left of it when that doesn't fit, always on screen. Near the
 * bottom edge it moves up, level with the badges Visioner shows above the token, so it steps past those.
 */
export function cardPosition(token, card, view, badges = []) {
  const top = Math.max(EDGE, Math.min(view.height - card.height - EDGE, token.top));
  const beside = ownBadges(token, badges).filter((b) => b.top < top + card.height && b.bottom > top);
  const right = Math.max(token.right + GAP, ...beside.map((b) => b.right + EDGE));
  const left = Math.min(token.left - GAP, ...beside.map((b) => b.left - EDGE)) - card.width;
  const limit = view.width - card.width - EDGE;
  if (right <= limit) return { left: right, top };
  return { left: left >= EDGE ? left : Math.max(EDGE, limit), top };
}

/** A token's place on the screen, with the elevation label Foundry draws above it. */
export function tokenRect(token) {
  const start = canvas.clientCoordinatesFromCanvas({ x: token.x, y: token.y });
  const end = canvas.clientCoordinatesFromCanvas({ x: token.x + token.w, y: token.y + token.h });
  const label = token.tooltip?.visible && token.tooltip.text ? token.tooltip.height * (canvas.stage?.scale?.y ?? 1) : 0;
  return { left: start.x, right: end.x, top: start.y - label, bottom: end.y };
}

/** Whether any of it is in view: a creature pointed at in a list may be elsewhere on the map. */
export const onScreen = (rect, view) => rect.right > 0 && rect.bottom > 0 && rect.left < view.width && rect.top < view.height;

export const badgeRects = () => [...document.querySelectorAll(VISIONER_BADGES)].map((badge) => badge.getBoundingClientRect());

/**
 * The hover tag. `isOpen(token)`: the token's card is open, which says it all. Returns a function that hides it.
 */
export function registerTargetCard(getDockActor, { isOpen = () => false, dockShows = () => false } = {}) {
  let tag = null;
  let timer = null;
  let hovered = null;
  const hide = () => {
    clearTimeout(timer);
    hovered = null;
    tag?.remove();
    tag = null;
  };
  const show = (token) => {
    if (hovered !== token || !token.visible || isOpen(token)) return;
    const view = { width: window.innerWidth, height: window.innerHeight };
    if (!onScreen(tokenRect(token), view)) return;
    const actor = getDockActor();
    // The dock has all of its own creature.
    if (dockShows() && token.actor === actor) return;
    const from = tokenFor(actor);
    const aimed = [...game.user.targets].find((target) => target !== from && target.actor);
    const html = tagHtml(tagView(token, { user: game.user, from, hits: hitsOn(from, token), distanceShown: dockHasDistance({ dock: dockShows(), aimed: aimed === token }) }));
    tag?.remove();
    tag = null;
    if (!html) return;
    tag = document.createElement("aside");
    tag.className = `${MODULE_ID} docker-tag`;
    tag.innerHTML = html;
    document.body.append(tag);
    const { left, top } = tagPosition(tokenRect(token), tag.getBoundingClientRect(), view, badgeRects());
    tag.style.left = `${left}px`;
    tag.style.top = `${top}px`;
  };
  Hooks.on("hoverToken", (token, isHovered) => {
    if (!isHovered) {
      if (hovered === token) hide();
      return;
    }
    hide();
    if (!setting("targetCardShow") || !token.actor || (token.document.hidden && !game.user.isGM)) return;
    hovered = token;
    timer = setTimeout(() => show(token), SHOW_DELAY);
  });
  for (const hook of ["canvasPan", "canvasTearDown", "deleteToken", "controlToken"]) Hooks.on(hook, hide);
  onVisionerChange(() => {
    if (!tag) return;
    if (hovered.visible) show(hovered);
    else hide();
  });
  Hooks.on("updateToken", (doc) => {
    if (hovered?.document === doc) hide();
  });
  // Damage or a new condition while the pointer rests on it.
  Hooks.on("updateActor", (actor) => {
    if (tag && hovered?.actor === actor) show(hovered);
  });
  return hide;
}
