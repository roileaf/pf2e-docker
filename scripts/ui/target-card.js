// Hover a token: a card beside it with what this user may know. Players get the name (when the token
// shows it), a health band, distance and conditions. The GM also gets HP, AC, saves, Perception and the
// Recall Knowledge DC.
import { I18N, MODULE_ID } from "../constants.js";
import { creatureConditions, creatureHealth } from "../foundry/creature.js";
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
  const modes = CONST.TOKEN_DISPLAY_MODES;
  const nameVisible = isGM || owner || [modes.HOVER, modes.ALWAYS].includes(token.document.displayName);
  const known = isGM || owner;
  let distance = null;
  if (from && from !== token) {
    const path = canvas.grid.measurePath([from.center, token.center]);
    distance = `${Math.round(path.distance)} ${canvas.scene?.grid?.units ?? ""}`.trim();
  }
  const sys = actor.system ?? {};
  return {
    name: nameVisible ? token.name : t("Unknown"),
    level: known && Number.isFinite(actor.level) ? actor.level : null,
    kind: actor.type,
    health: creatureHealth(actor, { reveal: known }),
    conditions: creatureConditions(actor),
    distance,
    gm: isGM ? {
      ac: sys.attributes?.ac?.value,
      saves: ["fortitude", "reflex", "will"].map((slug) => ({ slug, mod: actor.saves?.[slug]?.mod })).filter((s) => Number.isFinite(s.mod)),
      perception: actor.perception?.mod,
      rk: actor.identificationDCs?.standard?.dc ?? null,
    } : null,
    player: !known,
  };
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
    ${bits.length || conditions ? `<div class="docker-tc-line">${bits.join("")}${conditions}</div>` : ""}`;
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
    const point = canvas.clientCoordinatesFromCanvas({ x: token.x + token.w, y: token.y });
    const box = card.getBoundingClientRect();
    card.style.left = `${Math.min(window.innerWidth - box.width - 8, point.x + 12)}px`;
    card.style.top = `${Math.max(8, Math.min(window.innerHeight - box.height - 8, point.y))}px`;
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
  Hooks.on("updateToken", (doc) => {
    if (hovered?.document === doc) hide();
  });
  return hide;
}
