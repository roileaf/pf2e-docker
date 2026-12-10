// Hover a token: a card beside it with what this user may know. Players get the name (when the token
// shows it), a health band, distance and conditions. The GM also gets HP, AC, saves, Perception and the
// Recall Knowledge DC.
import { I18N, MODULE_ID } from "../constants.js";
import { combaterIntel } from "../foundry/combater.js";
import { creatureConditions, creatureHealth, tokensSetNames } from "../foundry/creature.js";
import { healthHidden, onVisionerChange } from "../foundry/visioner.js";
import { esc } from "./dock-view.js";
import { tokenFor } from "./overlay.js";
import { setting } from "../settings.js";

const SHOW_DELAY = 300;
const t = (key, data) => (data ? game.i18n.format(`${I18N}.Target.${key}`, data) : game.i18n.localize(`${I18N}.Target.${key}`));
const signed = (n) => (Number(n) >= 0 ? `+${n}` : String(n));

export function targetView(token, { user, from = null } = {}) {
  const actor = token?.actor;
  if (!actor) return null;
  const isGM = Boolean(user?.isGM);
  const owner = Boolean(actor.isOwner);
  const known = isGM || owner;
  const nameVisible = known || !tokensSetNames() || token.document.playersCanSeeName;
  let distance = null;
  if (from && from !== token) {
    // The system's distance: edge to edge for big creatures, elevation included.
    const value = from.distanceTo(token);
    if (Number.isFinite(value)) distance = `${Math.round(value)} ${canvas.scene?.grid?.units ?? ""}`.trim();
  }
  const sys = actor.system ?? {};
  return {
    name: nameVisible ? token.name : t("Unknown"),
    level: known && Number.isFinite(actor.level) ? actor.level : null,
    kind: actor.type,
    health: (isGM || !owner) && healthHidden(token) ? null : creatureHealth(actor, { reveal: known }),
    conditions: creatureConditions(actor),
    distance,
    gm: isGM ? {
      ac: sys.attributes?.ac?.value,
      saves: ["fortitude", "reflex", "will"].map((slug) => ({ slug, mod: actor.saves?.[slug]?.mod })).filter((s) => Number.isFinite(s.mod)),
      perception: actor.perception?.mod,
      rk: actor.identificationDCs?.standard?.dc ?? null,
    } : null,
    // Party members are known to the table: no Recall Knowledge prompt for them.
    player: !known && !(actor.hasPlayerOwner || actor.alliance === "party"),
    intel: known ? null : combaterIntel(token.document),
  };
}

// What helps when picking a target; the rest of what is known is a click away in Combater's Intel window.
const INTEL_SHOWN = ["weaknesses", "resistances", "immunities", "saves", "perception", "senses"];

function intelHtml(intel) {
  const facts = (intel?.facts ?? []).filter((f) => INTEL_SHOWN.includes(f.id)).sort((a, b) => INTEL_SHOWN.indexOf(a.id) - INTEL_SHOWN.indexOf(b.id));
  return facts.length ? `<div class="docker-tc-intel"><i class="fa-solid fa-brain"></i>${facts.map((f) => `<span class="docker-intel-${esc(f.id)}">${esc(f.label)} <b>${f.values.map(esc).join(", ")}</b></span>`).join("")}</div>` : "";
}

export function targetHtml(v, tr = t) {
  if (!v) return "";
  const h = v.health;
  const health = h ? (h.reveal ? `<span class="docker-tc-hp docker-tone-text-${h.tone}">${h.value}/${h.max}${h.temp ? ` +${h.temp}` : ""}</span>` : `<span class="docker-rb-band docker-band-${h.band}">${esc(tr(`Band.${h.band}`))}</span>`) : "";
  // Line two: distance, then for the GM the numbers that matter when targeting it.
  const bits = [];
  if (v.distance) bits.push(`<span><i class="fa-solid fa-ruler-horizontal"></i> ${esc(v.distance)}</span>`);
  if (v.gm) {
    if (Number.isFinite(v.gm.ac)) bits.push(`<span>AC <b>${v.gm.ac}</b></span>`);
    if (v.gm.saves.length) bits.push(`<span>${v.gm.saves.map((s) => `${esc(tr(`Save.${s.slug}`))}<b>${signed(s.mod)}</b>`).join(" ")}</span>`);
    if (Number.isFinite(v.gm.perception)) bits.push(`<span>${esc(tr("Perception"))} <b>${signed(v.gm.perception)}</b></span>`);
    if (v.gm.rk) bits.push(`<span title="${esc(tr("RecallDC"))}"><i class="fa-solid fa-brain"></i> <b>${v.gm.rk}</b></span>`);
  } else if (v.player) {
    bits.push(`<span class="docker-tc-rk" title="${esc(tr("RecallHint"))}"><i class="fa-solid fa-brain"></i> ?</span>`);
  }
  const conditions = v.conditions.length
    ? `<span class="docker-tc-conds">${v.conditions.map((c) => (c.img ? `<img src="${esc(c.img)}" alt="" title="${esc(c.label)}">` : `<em>${esc(c.label)}</em>`)).join("")}</span>`
    : "";
  const level = v.level !== null ? `<small>${esc(tr("Level", { level: v.level }))}</small>` : "";
  return `<header><b>${esc(v.name)}</b>${level}${health}</header>
    ${bits.length || conditions ? `<div class="docker-tc-line">${bits.join("")}${conditions}</div>` : ""}${intelHtml(v.intel)}`;
}

const VISIONER_BADGES = "#pf2e-visioner-tooltip-badge-layer > *";
const EDGE = 8;
const GAP = 12;

/**
 * Where the card goes: right of the token, or left of it when that doesn't fit, always on screen. Near the
 * bottom edge it moves up, level with the badges Visioner shows above the token, so it steps past those.
 */
export function cardPosition(token, card, view, badges = []) {
  const top = Math.max(EDGE, Math.min(view.height - card.height - EDGE, token.top));
  const center = (token.left + token.right) / 2;
  const beside = badges.filter((b) => {
    const width = b.right - b.left;
    const own = Math.abs(b.bottom - token.top) <= GAP && Math.abs((b.left + b.right) / 2 - center) <= width * 2;
    return own && b.top < top + card.height && b.bottom > top;
  });
  const right = Math.max(token.right + GAP, ...beside.map((b) => b.right + EDGE));
  const left = Math.min(token.left - GAP, ...beside.map((b) => b.left - EDGE)) - card.width;
  const limit = view.width - card.width - EDGE;
  if (right <= limit) return { left: right, top };
  return { left: left >= EDGE ? left : Math.max(EDGE, limit), top };
}

export function registerTargetCard(getDockActor) {
  let card = null;
  let timer = null;
  let hovered = null;
  const hide = () => {
    clearTimeout(timer);
    hovered = null;
    card?.remove();
    card = null;
  };
  const show = (token) => {
    if (hovered !== token || !token.visible) return;
    const from = tokenFor(getDockActor());
    const html = targetHtml(targetView(token, { user: game.user, from }));
    if (!html) return;
    card?.remove();
    card = document.createElement("aside");
    card.className = `${MODULE_ID} docker-target`;
    card.innerHTML = html;
    document.body.append(card);
    const start = canvas.clientCoordinatesFromCanvas({ x: token.x, y: token.y });
    const end = canvas.clientCoordinatesFromCanvas({ x: token.x + token.w, y: token.y });
    const badges = [...document.querySelectorAll(VISIONER_BADGES)].map((badge) => badge.getBoundingClientRect());
    const { left, top } = cardPosition({ left: start.x, right: end.x, top: start.y }, card.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, badges);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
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
    if (!card) return;
    if (hovered.visible) show(hovered);
    else hide();
  });
  Hooks.on("updateToken", (doc) => {
    if (hovered?.document === doc) hide();
  });
  return hide;
}
