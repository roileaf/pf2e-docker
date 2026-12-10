// Initiative tracker: who acts now, then everyone after them in turn order, across the top of the screen.
// Players see what they're allowed to (no hidden combatants, names only when the system shows them,
// health as a band for creatures they don't own); the GM sees everything and gets turn controls.
// A click opens the creature's card, which holds the rarer tools.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { creatureConditions, creatureHealth, ringOf, tokensSetNames } from "../foundry/creature.js";
import { combaterShows, onCombaterChange } from "../foundry/combater.js";
import { combatantFor, isTracking, readRecord } from "../foundry/economy-store.js";
import { healthHidden, onVisionerChange } from "../foundry/visioner.js";
import { encounterRating } from "../foundry/gm.js";
import { initiativeChoices, rollInitiativeWith } from "../foundry/use.js";
import { pickCreature } from "./creature-card.js";
import { Dock } from "./dock.js";
import { esc, face } from "./dock-view.js";
import { openMenu } from "./menu.js";
import { Overlay } from "./overlay.js";

const t = (key, data) => (data ? game.i18n.format(`${I18N}.Ribbon.${key}`, data) : game.i18n.localize(`${I18N}.Ribbon.${key}`));

/**
 * Pure view data for a combat, as one user sees it. `tokenNames`: tokens decide which names players see.
 * `reactionOf(combatant)`: whether its reaction is spent, null when nobody counts it.
 * While it runs, entries start at the creature acting now; `turnsAway` counts only those this user sees, so a
 * hidden creature doesn't give itself away.
 */
export function ribbonView(combat, user, { rating = null, tools = false, tokenNames = true, reactionOf = null } = {}) {
  if (!combat?.turns?.length) return null;
  const isGM = Boolean(user?.isGM);
  const current = combat.started ? combat.combatant : null;
  const at = Math.max(0, combat.turns.indexOf(current));
  const order = combat.turns.map((_c, i) => (at + i) % combat.turns.length)
    .map((i) => ({ c: combat.turns[i], wrapped: i < at }))
    .filter(({ c }) => isGM || (!c.hidden && c.visible !== false));
  let away = 0;
  const entries = order.map(({ c, wrapped }, i) => {
    const actor = c.actor;
    const reveal = isGM || c.isOwner;
    const nameVisible = reveal || !tokenNames || c.playersCanSeeName !== false;
    const rolled = c.initiative !== null && c.initiative !== undefined;
    const defeated = Boolean(c.isDefeated ?? c.defeated);
    const acting = c === current;
    const skipped = defeated && Boolean(combat.settings?.skipDefeated);
    let turnsAway = null;
    if (acting) turnsAway = 0;
    else if (combat.started && !skipped) turnsAway = away += 1;
    return {
      id: c.id,
      name: nameVisible ? c.name : null,
      img: c.token?.texture?.src ?? c.img ?? actor?.img ?? "icons/svg/mystery-man.svg",
      initiative: rolled ? c.initiative : null,
      needsRoll: !rolled && Boolean(reveal),
      current: acting,
      turnsAway,
      newRound: wrapped && !order[i - 1]?.wrapped && i > 0,
      hidden: Boolean(c.hidden),
      defeated,
      owner: Boolean(c.isOwner),
      npc: !actor?.hasPlayerOwner,
      alliance: actor?.alliance ?? (actor?.hasPlayerOwner ? "party" : "opposition"),
      health: !reveal && healthHidden(c.token?.object) ? null : creatureHealth(actor, { reveal }),
      condition: creatureConditions(actor)[0]?.label ?? null,
      reactionUsed: reveal && combat.started && !defeated ? reactionOf?.(c) ?? null : null,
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
    linked: Boolean(combat.scene),
    rating: isGM && tools ? rating : null,
  };
}

const button = (action, icon, title, cls = "") => `<button type="button" class="${cls}" data-action="${action}" title="${esc(title)}"><i class="fa-solid fa-${icon}"></i></button>`;

const ratingChip = (r, tr) => (r
  ? `<em class="docker-rb-rating docker-rating-${esc(r.rating)}" title="${esc(tr("RatingHint", { size: r.size, level: r.partyLevel, xp: r.xp }))}">${esc(tr(`Rating.${r.rating}`))}</em>`
  : "");

/** First word of a PC name ("Ed \"Doc\" Carver" → "Ed"); NPCs keep the full name, cut short by CSS. The tooltip has it all. */
const shortName = (name) => String(name).trim().split(/\s+/)[0] ?? "";

/** The one line under a name: whose turn, what ails it, or how long until it acts. */
function entryNote(e, started, tr) {
  if (!started) return { text: e.initiative === null ? tr("ToRoll") : tr("Rolled", { n: e.initiative }) };
  if (e.current) return { text: tr("NowTurn") };
  if (e.defeated) return { text: tr("Down") };
  if (e.turnsAway === 1) return { text: tr("NextUp") };
  if (e.initiative === null) return { text: tr("ToRoll") };
  return e.condition ? { text: e.condition, ails: true } : { text: tr("InTurns", { n: e.turnsAway }) };
}

const MANY = 9;

export function ribbonHtml(view, tr = (key) => key, { compact = false, docked = null, endTurnElsewhere = false } = {}) {
  if (!view) return "";
  const card = (e) => {
    const cls = [e.current && "docker-rb-current", e.hidden && "docker-rb-hidden", e.defeated && "docker-rb-defeated", docked && e.id === docked && "docker-rb-docked", `docker-rb-${e.alliance}`].filter(Boolean).join(" ");
    const note = entryNote(e, view.started, tr);
    const title = [
      e.name ?? tr("Unknown"),
      e.health && !e.defeated && (e.health.reveal ? `${e.health.value}/${e.health.max}` : tr(`Band.${e.health.band}`)),
      e.initiative !== null && tr("InitiativeOf", { n: e.initiative }),
    ].filter(Boolean).join(" · ");
    const roll = e.needsRoll ? `<button type="button" class="docker-rb-roll" data-action="rollInitiative" data-combatant="${esc(e.id)}" title="${esc(tr("RollInitiativeHint"))}"><i class="fa-solid fa-dice-d20"></i></button>` : "";
    const reaction = e.reactionUsed === null || e.reactionUsed === undefined || (docked && e.id === docked) ? ""
      : `<span class="action-glyph docker-rb-re${e.reactionUsed ? " docker-spent" : ""}" title="${esc(tr(e.reactionUsed ? "ReactionUsed" : "ReactionReady"))}">R</span>`;
    const divider = e.newRound ? `<li class="docker-rb-wrap">${esc(tr("RoundStart", { n: view.round + 1 }))}</li>` : "";
    // data-combatant-id and .combatant-controls match Foundry's tracker rows: PF2e Combater and
    // PF2e Guarder add their action, reaction and intel badges there.
    return `${divider}<li class="docker-rb ${cls}" data-combatant="${esc(e.id)}" data-combatant-id="${esc(e.id)}" title="${esc(title)}">
      ${face(e.img, ringOf(e.health))}${e.defeated ? `<i class="docker-rb-skull fa-solid fa-skull"></i>` : ""}${roll}${reaction}<b class="docker-rb-name">${esc(e.name === null ? tr("UnknownShort") : e.npc ? e.name : shortName(e.name))}</b><small class="docker-rb-note${note.ails ? " docker-ails" : ""}">${esc(note.text)}</small><span class="combatant-controls docker-rb-ext"></span></li>`;
  };
  // The GM runs the encounter from here; a player gets End turn on their own turn.
  let controls = "";
  if (view.isGM) {
    // Rarely used controls live in one menu; the list rides on the button so it is easy to read back.
    const more = (actions) => `<button type="button" class="docker-rb-more" data-action="ribbonMore" data-items="${actions.filter(Boolean).join(" ")}" title="${esc(tr("More"))}"><i class="fa-solid fa-ellipsis-vertical"></i></button>`;
    const always = [view.unrolled && "rollAll", "toggleSceneLink", "clearMovement"];
    controls = view.started
      ? `${button("previousTurn", "backward-step", tr("Previous"))}<button type="button" class="docker-rb-next" data-action="nextTurn" title="${esc(tr("Next"))}"><i class="fa-solid fa-forward-step"></i></button>${more(["previousRound", "nextRound", view.unrolledNpcs && "rollNPC", ...always, "endCombat"])}`
      : `${view.unrolledNpcs ? button("rollNPC", "dice-d20", tr("RollNpcs")) : ""}<button type="button" class="docker-rb-begin" data-action="startCombat">${esc(tr("Begin"))}</button>${more(always)}`;
  } else if (view.myTurn && !endTurnElsewhere) {
    controls = `<button type="button" class="docker-rb-begin" data-action="nextTurn">${esc(tr("EndTurn"))}</button>`;
  }
  const round = view.started
    ? `<div class="docker-rb-round" title="${esc(`${tr("Round")} ${view.round}`)}"><b>${compact ? `${esc(tr("RoundLetter"))}${view.round}` : `${esc(tr("Round"))} ${view.round}`}</b>${ratingChip(view.rating, tr)}</div>`
    : `<div class="docker-rb-round docker-rb-prep"><b>${esc(tr("Initiative"))}</b>${ratingChip(view.rating, tr)}</div>`;
  return `<div class="docker-ribbon${view.entries.length > MANY ? " docker-rb-many" : ""}">${round}<ol>${view.entries.map(card).join("")}</ol>${controls ? `<div class="docker-rb-controls">${controls}</div>` : ""}</div>`;
}

export class Ribbon extends Overlay {
  static SHOW = "ribbonShow";

  static RESIZABLE = true;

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
      // Click: pick the skill to roll with (the sheet's default on top). Shift+click: roll the default.
      rollInitiative: (event, target) => {
        const combatant = game.combat?.combatants.get(target.dataset.combatant);
        if (!combatant?.actor) return undefined;
        if (event.shiftKey) return rollInitiativeWith(combatant);
        openMenu(target, {
          title: t("RollInitiative"),
          items: initiativeChoices(combatant.actor).map(({ value, label, current, cls }) => ({ value, cls, label: current ? `★ ${label}` : label })),
          cls: "docker-menu-grid",
          onPick: (value) => void rollInitiativeWith(combatant, value),
        });
        return undefined;
      },
      ribbonMore: function (_event, target) {
        const icons = { previousRound: "fa-backward-fast", nextRound: "fa-forward-fast", rollNPC: "fa-dice-d20", rollAll: "fa-dice", toggleSceneLink: game.combat?.scene ? "fa-link-slash" : "fa-link", clearMovement: "fa-shoe-prints", endCombat: "fa-flag-checkered" };
        const labels = { previousRound: "PreviousRound", nextRound: "NextRound", rollNPC: "RollNpcs", rollAll: "RollAll", toggleSceneLink: game.combat?.scene ? "Unlink" : "Link", clearMovement: "ClearMovement", endCombat: "End" };
        const names = (target.dataset.items ?? "").split(" ").filter(Boolean);
        openMenu(target, {
          title: t("More"),
          items: names.map((name) => ({ value: name, label: t(labels[name] ?? name), icon: `fa-solid ${icons[name] ?? "fa-circle"}`, cls: name === "endCombat" ? "docker-menu-danger" : "" })),
          onPick: (name, event) => {
            const entry = this.options.actions[name];
            const handler = typeof entry === "function" ? entry : entry?.handler;
            handler?.call(this, event, target);
          },
        });
      },
      toggleSceneLink: () => game.combat?.toggleSceneLink?.(),
      clearMovement: () => game.combat?.clearMovementHistories?.(),
    },
  };

  build() {
    const tools = Boolean(game.user?.isGM) && setting("encounterInfoEnabled") && setting("encounterInfoShow");
    const rating = tools ? encounterRating(game.combat) : null;
    if (rating) rating.size = game.combat.combatants.contents.filter((c) => c.actor?.type === "character" && c.actor.hasPlayerOwner).length;
    return ribbonHtml(ribbonView(game.combat, game.user, { rating, tools, tokenNames: tokensSetNames(), reactionOf: (c) => (isTracking(c.actor) ? Boolean(readRecord(c.actor)?.reactionUsed) : null) }), t, { compact: setting("ribbonCompact"), ...this.#shownElsewhere() });
  }

  /** A long list keeps its place while it redraws, and goes back to the start on the next turn. */
  _replaceHTML(result, content, options) {
    const before = content.querySelector("ol");
    const place = before && { left: before.scrollLeft, acting: content.querySelector(".docker-rb-current")?.dataset.combatant };
    super._replaceHTML(result, content, options);
    const list = content.querySelector("ol");
    if (list && place?.left && place.acting === content.querySelector(".docker-rb-current")?.dataset.combatant) list.scrollLeft = place.left;
  }

  /** The dock and PF2e Combater's window show the turn in full, so the ribbon leaves out its copy. */
  #shownElsewhere() {
    if (!setting("hideDuplicates")) return {};
    const combatant = game.combat?.started ? game.combat.combatant : null;
    const docked = setting("dockShow") && Dock.instance?.actor ? combatantFor(Dock.instance.actor) : null;
    const shown = combaterShows(combatant);
    return {
      docked: docked?.id ?? (shown.actions ? combatant?.id : null),
      endTurnElsewhere: Boolean(combatant && (shown.endTurn || docked?.id === combatant.id)),
    };
  }

  /** Foundry's combatant context menu (and what modules add to it), opened on a ribbon portrait. */
  #combatantMenu(row) {
    let options;
    try {
      options = ui.combat._doEvent?.(ui.combat._getEntryContextOptions, { hookName: "get{}ContextOptions" }) ?? ui.combat._getEntryContextOptions?.() ?? [];
    } catch {
      options = ui.combat?._getEntryContextOptions?.() ?? [];
    }
    const visible = options.filter((o) => {
      const test = o.visible ?? o.condition;
      try {
        return typeof test === "function" ? test(row) : test !== false;
      } catch {
        return false;
      }
    });
    if (!visible.length) return false;
    const iconClass = (icon) => (String(icon ?? "").includes("<") ? String(icon).match(/class="([^"]+)"/)?.[1] ?? "" : String(icon ?? ""));
    openMenu(row, {
      title: row.querySelector(".docker-rb-name")?.textContent ?? row.title,
      items: visible.map((o, i) => ({ value: String(i), label: game.i18n.localize(o.label ?? o.name ?? ""), icon: iconClass(o.icon) })),
      onPick: (value, event) => {
        const o = visible[Number(value)];
        (o.onClick ?? o.callback)?.call(ui.combat, event, row);
      },
    });
    return true;
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const combatantOf = (event) => game.combat?.combatants.get(event.target.closest("[data-combatant]")?.dataset.combatant);
    // Click shows the creature and its card (selects your own); double-click opens your sheet; right-click targets.
    this.element.addEventListener("click", (event) => {
      if (event.target.closest("[data-action], button, a")) return;
      const c = combatantOf(event);
      if (c?.actor) pickCreature({ token: c.token?.object ?? null, actor: c.actor, combatant: c }, event.target.closest("[data-combatant]"));
    });
    // The wheel scrolls a list that doesn't fit.
    this.element.addEventListener("wheel", (event) => {
      const list = event.target.closest("ol");
      if (list && list.scrollWidth > list.clientWidth) list.scrollLeft += event.deltaY || event.deltaX;
    }, { passive: true });
    this.element.addEventListener("dblclick", (event) => {
      const c = combatantOf(event);
      if (c?.actor?.isOwner) c.actor.sheet.render(true);
    });
    this.element.addEventListener("contextmenu", (event) => {
      const row = event.target.closest("[data-combatant-id]");
      if (!row) return;
      event.preventDefault();
      if (game.user?.isGM && this.#combatantMenu(row)) return;
      const token = combatantOf(event)?.token?.object;
      token?.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey });
    });
  }
}

export function registerRibbon() {
  const ribbon = new Ribbon();
  const refresh = () => ribbon.scheduleRefresh();
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "combatStart", "combatTurnChange", "createCombatant", "updateCombatant", "deleteCombatant", "updateActor", "updateToken", "createItem", "updateItem", "deleteItem", "canvasReady"]) Hooks.on(hook, refresh);
  // A reaction used on a creature this user can't write to changes no document.
  Hooks.on(`${MODULE_ID}.recordChanged`, refresh);
  // The dock follows the selected token a moment later; the ribbon hides what it shows.
  Hooks.on("controlToken", () => setTimeout(refresh, 0));
  onCombaterChange(refresh);
  onVisionerChange(refresh);
  void ribbon.render({ force: true });
  return ribbon;
}
