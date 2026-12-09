// Initiative ribbon: the round and every combatant in turn order across the top of the screen.
// Players see what they're allowed to (no hidden combatants, names only when the system shows them,
// health as a band for creatures they don't own); the GM sees everything and gets turn controls.
import { I18N, MODULE_ID } from "../constants.js";
import { creatureHealth } from "../foundry/creature.js";
import { esc } from "./dock-view.js";
import { Overlay, focusToken } from "./overlay.js";

const t = (key) => game.i18n.localize(`${I18N}.Ribbon.${key}`);

/** Pure view data for a combat, as one user sees it. */
export function ribbonView(combat, user) {
  if (!combat?.turns?.length) return null;
  const isGM = Boolean(user?.isGM);
  const current = combat.started ? combat.combatant : null;
  const entries = combat.turns
    .filter((c) => isGM || (!c.hidden && c.visible !== false))
    .map((c) => {
      const actor = c.actor;
      const nameVisible = isGM || c.isOwner || c.playersCanSeeName !== false;
      const rolled = c.initiative !== null && c.initiative !== undefined;
      return {
        id: c.id,
        name: nameVisible ? c.name : null,
        img: c.token?.texture?.src ?? c.img ?? actor?.img ?? "icons/svg/mystery-man.svg",
        initiative: rolled ? c.initiative : null,
        needsRoll: !rolled && (isGM || Boolean(c.isOwner)),
        current: c === current,
        hidden: Boolean(c.hidden),
        defeated: Boolean(c.isDefeated ?? c.defeated),
        owner: Boolean(c.isOwner),
        npc: !actor?.hasPlayerOwner,
        alliance: actor?.alliance ?? (actor?.hasPlayerOwner ? "party" : "opposition"),
        health: creatureHealth(actor, { reveal: isGM || c.isOwner }),
      };
    });
  return {
    started: Boolean(combat.started),
    round: combat.round,
    entries,
    isGM,
    myTurn: Boolean(current?.isOwner) && !isGM,
    unrolledNpcs: isGM && entries.some((e) => e.npc && e.initiative === null),
    unrolled: isGM && entries.some((e) => e.initiative === null),
  };
}

const button = (action, icon, title, cls = "") => `<button type="button" class="${cls}" data-action="${action}" title="${esc(title)}"><i class="fa-solid fa-${icon}"></i></button>`;

export function ribbonHtml(view, tr = (key) => key) {
  if (!view) return "";
  const card = (e) => {
    const health = e.health
      ? e.health.reveal
        ? `<i class="docker-rb-bar docker-tone-${e.health.tone}" style="--ratio:${(e.health.ratio * 100).toFixed(0)}%"></i>`
        : `<small class="docker-rb-band docker-band-${e.health.band}">${esc(tr(`Band.${e.health.band}`))}</small>`
      : "";
    const cls = [e.current && "docker-rb-current", e.hidden && "docker-rb-hidden", e.defeated && "docker-rb-defeated", `docker-rb-${e.alliance}`].filter(Boolean).join(" ");
    const init = e.initiative !== null
      ? `<b class="docker-rb-init">${esc(e.initiative)}</b>`
      : e.needsRoll ? `<button type="button" class="docker-rb-roll" data-action="rollInitiative" data-combatant="${esc(e.id)}" title="${esc(tr("RollInitiative"))}"><i class="fa-solid fa-dice-d20"></i></button>` : "";
    return `<li class="docker-rb ${cls}" data-combatant="${esc(e.id)}" title="${esc(e.name ?? tr("Unknown"))}">
      <img src="${esc(e.img)}" alt="">${init}
      ${e.defeated ? `<i class="docker-rb-skull fa-solid fa-skull"></i>` : ""}${health}</li>`;
  };
  // The GM runs the encounter from here; a player gets End turn on their own turn.
  let controls = "";
  if (view.isGM) {
    const rolls = [
      view.unrolledNpcs ? button("rollNPC", "dice-d20", tr("RollNpcs")) : "",
      view.unrolled ? button("rollAll", "dice", tr("RollAll")) : "",
    ].join("");
    controls = view.started
      ? `${rolls}${button("previousRound", "backward-fast", tr("PreviousRound"))}${button("previousTurn", "backward-step", tr("Previous"))}${button("nextTurn", "forward-step", tr("Next"))}${button("nextRound", "forward-fast", tr("NextRound"))}${button("endCombat", "flag-checkered", tr("End"), "docker-rb-end")}`
      : `${rolls}<button type="button" class="docker-rb-begin" data-action="startCombat">${esc(tr("Begin"))}</button>`;
  } else if (view.myTurn) {
    controls = `<button type="button" class="docker-rb-begin" data-action="nextTurn">${esc(tr("EndTurn"))}</button>`;
  }
  const round = view.started
    ? `<div class="docker-rb-round"><small>${esc(tr("Round"))}</small><b>${view.round}</b></div>`
    : `<div class="docker-rb-round docker-rb-prep"><small>${esc(tr("Encounter"))}</small><i class="fa-solid fa-swords"></i></div>`;
  return `<div class="docker-ribbon">${round}<ol>${view.entries.map(card).join("")}</ol>${controls ? `<div class="docker-rb-controls">${controls}</div>` : ""}</div>`;
}

export class Ribbon extends Overlay {
  static SHOW = "ribbonShow";

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-ribbon`,
    actions: {
      previousRound: () => game.combat?.previousRound(),
      previousTurn: () => game.combat?.previousTurn(),
      nextTurn: () => game.combat?.nextTurn(),
      nextRound: () => game.combat?.nextRound(),
      startCombat: () => game.combat?.startCombat(),
      endCombat: () => game.combat?.endCombat(),
      rollNPC: () => game.combat?.rollNPC(),
      rollAll: () => game.combat?.rollAll(),
      rollInitiative: (_event, target) => game.combat?.rollInitiative([target.dataset.combatant]),
    },
  };

  build() {
    return ribbonHtml(ribbonView(game.combat, game.user), t);
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const combatantOf = (event) => game.combat?.combatants.get(event.target.closest("[data-combatant]")?.dataset.combatant);
    // Click pans to the token (and selects your own); double-click opens your sheet; right-click targets.
    this.element.addEventListener("click", (event) => {
      if (event.target.closest("[data-action]")) return;
      const c = combatantOf(event);
      if (c?.token?.object) void focusToken(c.token.object);
    });
    this.element.addEventListener("dblclick", (event) => {
      const c = combatantOf(event);
      if (c?.actor?.isOwner) c.actor.sheet.render(true);
    });
    this.element.addEventListener("contextmenu", (event) => {
      const token = combatantOf(event)?.token?.object;
      if (!token) return;
      event.preventDefault();
      token.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey });
    });
  }
}

export function registerRibbon() {
  const ribbon = new Ribbon();
  const refresh = () => ribbon.scheduleRefresh();
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "combatStart", "combatTurnChange", "createCombatant", "updateCombatant", "deleteCombatant", "updateActor", "updateToken", "canvasReady"]) Hooks.on(hook, refresh);
  void ribbon.render({ force: true });
  return ribbon;
}
