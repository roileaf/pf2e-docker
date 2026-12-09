// Party frames: each party member's HP and conditions, top left. Click pans to the token,
// double-click opens the sheet (owners), right-click targets.
import { I18N, MODULE_ID } from "../constants.js";
import { creatureConditions, creatureHealth } from "../foundry/creature.js";
import { esc } from "./dock-view.js";
import { Overlay, focusToken, tokenFor } from "./overlay.js";

const MAX_CONDITIONS = 4;
const t = (key) => game.i18n.localize(`${I18N}.Party.${key}`);

export function partyMembers() {
  const party = game.actors?.party?.members;
  if (party?.length) return party.filter((actor) => actor?.type === "character" || actor?.hasPlayerOwner);
  return (game.actors?.contents ?? []).filter((actor) => actor.type === "character" && actor.hasPlayerOwner);
}

export function partyView(members, { activeActor = null } = {}) {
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
    };
  });
}

export function partyHtml(view, tr = (key) => key) {
  if (!view.length) return "";
  return `<ol class="docker-party">${view.map((m) => {
    const h = m.health;
    const conds = m.conditions.slice(0, MAX_CONDITIONS).map((c) => `<img src="${esc(c.img)}" alt="" title="${esc(c.label)}">`).join("")
      + (m.conditions.length > MAX_CONDITIONS ? `<small>+${m.conditions.length - MAX_CONDITIONS}</small>` : "");
    return `<li class="docker-pm ${m.active ? "docker-pm-active" : ""} ${m.onScene ? "" : "docker-pm-away"}" data-actor="${esc(m.id)}" title="${esc(m.onScene ? m.name : `${m.name} (${tr("NotOnScene")})`)}">
      <img class="docker-pm-img" src="${esc(m.img)}" alt="">
      <div class="docker-pm-body">
        <div class="docker-pm-top"><b>${esc(m.name)}</b>${h?.reveal ? `<span>${h.value}/${h.max}${h.temp ? ` <em>+${h.temp}</em>` : ""}</span>` : ""}</div>
        ${h ? `<i class="docker-pm-bar docker-tone-${h.tone}" style="--ratio:${(h.ratio * 100).toFixed(0)}%"></i>` : ""}
        ${conds ? `<div class="docker-pm-conds">${conds}</div>` : ""}
      </div></li>`;
  }).join("")}</ol>`;
}

export class Party extends Overlay {
  static SHOW = "partyShow";

  static DEFAULT_OPTIONS = { id: `${MODULE_ID}-party` };

  build() {
    const active = game.combat?.started ? game.combat.combatant?.actor : null;
    return partyHtml(partyView(partyMembers(), { activeActor: active }), t);
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const actorOf = (event) => game.actors.get(event.target.closest("[data-actor]")?.dataset.actor);
    this.element.addEventListener("click", (event) => {
      const token = tokenFor(actorOf(event));
      if (token) void focusToken(token);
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
}

export function registerParty() {
  const party = new Party();
  const refresh = () => party.scheduleRefresh();
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateCombat", "deleteCombat", "createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, refresh);
  void party.render({ force: true });
  return party;
}
