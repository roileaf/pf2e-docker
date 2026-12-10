// Party frames: each party member's HP and conditions, top left. Click pans to the token,
// double-click opens the sheet (owners), right-click targets. The GM also gets each member's
// AC, Perception, Stealth and Will, and buttons that roll a secret check for the whole party.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { creatureConditions, creatureHealth } from "../foundry/creature.js";
import { rollPartyCheck, statisticFor } from "../foundry/gm.js";
import { esc } from "./dock-view.js";
import { openMenu } from "./menu.js";
import { Overlay, focusToken, tokenFor } from "./overlay.js";

const MAX_CONDITIONS = 4;
const QUICK_CHECKS = ["perception", "stealth"];
const t = (key) => game.i18n.localize(`${I18N}.Party.${key}`);
const signed = (n) => (Number(n) >= 0 ? `+${n}` : String(n));

export function partyMembers() {
  const party = game.actors?.party?.members;
  if (party?.length) return party.filter((actor) => actor?.type === "character" || actor?.hasPlayerOwner);
  return (game.actors?.contents ?? []).filter((actor) => actor.type === "character" && actor.hasPlayerOwner);
}

export function partyView(members, { activeActor = null, gm = false } = {}) {
  return members.map((actor) => {
    const token = tokenFor(actor);
    // Party members' bars are shown to the whole table; exact numbers only to owners and the GM.
    const health = creatureHealth(actor);
    return {
      id: actor.id,
      name: actor.name,
      img: token?.document?.texture?.src ?? actor.prototypeToken?.texture?.src ?? actor.img,
      health,
      conditions: creatureConditions(actor),
      active: actor === activeActor,
      onScene: Boolean(token),
      stats: gm ? {
        ac: actor.armorClass?.value ?? actor.system?.attributes?.ac?.value ?? null,
        perception: statisticFor(actor, "perception")?.mod ?? null,
        stealth: statisticFor(actor, "stealth")?.mod ?? null,
        will: statisticFor(actor, "will")?.mod ?? null,
      } : null,
    };
  });
}

/** The GM's strip above the frames: quick secret checks, any other check from a menu, an optional DC. */
function checksHtml(tr, labels) {
  return `<div class="docker-pc">
    <i class="fa-solid fa-eye-slash" title="${esc(tr("SecretHint"))}"></i>
    ${QUICK_CHECKS.map((slug) => `<button type="button" data-check="${slug}" title="${esc(tr("SecretHint"))}">${esc(labels[slug] ?? slug)}</button>`).join("")}
    <button type="button" data-check-menu title="${esc(tr("OtherCheck"))}"><i class="fa-solid fa-ellipsis"></i></button>
    <input type="number" class="docker-pc-dc" min="0" max="60" placeholder="${esc(tr("DC"))}" title="${esc(tr("DcHint"))}">
  </div>`;
}

export function partyHtml(view, tr = (key) => key, { checks = false, labels = {}, compact = false, hidden = false } = {}) {
  if (hidden) return checks ? checksHtml(tr, labels) : "";
  if (!view.length) return "";
  const stat = (label, value, signedValue = true) => (value === null || value === undefined ? "" : `<span>${esc(label)} <b>${signedValue ? signed(value) : value}</b></span>`);
  return `${checks ? checksHtml(tr, labels) : ""}<ol class="docker-party">${view.map((m) => {
    const h = m.health;
    const conds = m.conditions.slice(0, MAX_CONDITIONS).map((c) => `<img src="${esc(c.img)}" alt="" title="${esc(c.label)}">`).join("")
      + (m.conditions.length > MAX_CONDITIONS ? `<small>+${m.conditions.length - MAX_CONDITIONS}</small>` : "");
    const stats = m.stats
      ? `<div class="docker-pm-stats">${stat(tr("AC"), m.stats.ac, false)}${stat(tr("Perc"), m.stats.perception)}${stat(tr("Stealth"), m.stats.stealth)}${stat(tr("Will"), m.stats.will)}</div>`
      : "";
    const name = m.onScene ? m.name : `${m.name} (${tr("NotOnScene")})`;
    const tip = compact && m.stats
      ? ` data-tooltip="${esc(`<b>${esc(name)}</b><br>${[[tr("AC"), m.stats.ac, false], [tr("Perc"), m.stats.perception], [tr("Stealth"), m.stats.stealth], [tr("Will"), m.stats.will]].filter(([, v]) => v !== null && v !== undefined).map(([l, v, s = true]) => `${esc(l)} ${s ? signed(v) : v}`).join(" · ")}`)}"`
      : ` title="${esc(name)}"`;
    return `<li class="docker-pm ${compact ? "docker-pm-compact" : ""} ${m.active ? "docker-pm-active" : ""} ${m.onScene ? "" : "docker-pm-away"}" data-actor="${esc(m.id)}"${tip}>
      <img class="docker-pm-img" src="${esc(m.img)}" alt="">
      <div class="docker-pm-body">
        <div class="docker-pm-top"><b>${esc(m.name)}</b>${h?.reveal ? `<span>${h.value}/${h.max}${h.temp ? ` <em>+${h.temp}</em>` : ""}</span>` : ""}</div>
        ${h ? `<i class="docker-pm-bar docker-tone-${h.tone}" style="--ratio:${(h.ratio * 100).toFixed(0)}%"></i>` : ""}
        ${compact ? "" : stats}
        ${conds ? `<div class="docker-pm-conds">${conds}</div>` : ""}
      </div></li>`;
  }).join("")}</ol>`;
}

const gmTools = () => Boolean(game.user?.isGM) && setting("partyChecksEnabled") && setting("partyChecksShow");

export class Party extends Overlay {
  static SHOW = "partyShow";

  static RESIZABLE = true;

  static DEFAULT_OPTIONS = { id: `${MODULE_ID}-party` };

  build() {
    const active = game.combat?.started ? game.combat.combatant?.actor : null;
    const gm = gmTools();
    const labels = { perception: t("Perc"), stealth: t("Stealth") };
    const ribbonUp = setting("ribbonEnabled") && setting("ribbonShow") && Boolean(game.combat?.started);
    return partyHtml(partyView(partyMembers(), { activeActor: active, gm }), t, { checks: gm, labels, compact: setting("partyCompact"), hidden: setting("partyHideInCombat") && ribbonUp });
  }

  /** Every check a party member has: Perception, saves, skills and lores, for the "other check" menu. */
  #checkMenu(anchor) {
    const members = partyMembers();
    const seen = new Map([["perception", t("Perc")]]);
    for (const actor of members) {
      for (const [slug, save] of Object.entries(actor.saves ?? {})) seen.set(slug, save.label ?? slug);
      for (const [slug, skill] of Object.entries(actor.skills ?? {})) seen.set(slug, skill.label ?? slug);
    }
    openMenu(anchor, {
      title: t("OtherCheck"),
      items: [...seen].map(([value, label]) => ({ value, label })),
      cls: "docker-menu-grid",
      onPick: (slug) => this.#roll(slug),
    });
  }

  #roll(slug) {
    const dc = Number(this.element.querySelector(".docker-pc-dc")?.value) || null;
    return rollPartyCheck(partyMembers(), slug, { dc });
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const actorOf = (event) => game.actors.get(event.target.closest("[data-actor]")?.dataset.actor);
    this.element.addEventListener("click", (event) => {
      const check = event.target.closest("[data-check]");
      if (check) return void this.#roll(check.dataset.check);
      const menu = event.target.closest("[data-check-menu]");
      if (menu) return this.#checkMenu(menu);
      if (event.target.closest(".docker-pc")) return undefined;
      const token = tokenFor(actorOf(event));
      if (token) void focusToken(token);
      return undefined;
    });
    // The DC box keeps its keys to itself (Foundry would otherwise read digits as hotbar keys).
    this.element.addEventListener("keydown", (event) => {
      if (event.target.matches?.(".docker-pc-dc")) event.stopPropagation();
    });
    this.element.addEventListener("dblclick", (event) => {
      const actor = actorOf(event);
      if (actor?.isOwner) actor.sheet.render(true);
    });
    this.element.addEventListener("contextmenu", (event) => {
      const token = tokenFor(actorOf(event));
      if (!token) return;
      event.preventDefault();
      token.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey });
    });
  }

  /** The DC typed in survives the frames redrawing (an HP change re-renders them). */
  _replaceHTML(result, content, options) {
    const dc = content.querySelector?.(".docker-pc-dc")?.value ?? "";
    super._replaceHTML(result, content, options);
    const box = content.querySelector?.(".docker-pc-dc");
    if (box && dc) box.value = dc;
  }
}

export function registerParty() {
  const party = new Party();
  const refresh = () => party.scheduleRefresh();
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateCombat", "deleteCombat", "createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, refresh);
  void party.render({ force: true });
  return party;
}
