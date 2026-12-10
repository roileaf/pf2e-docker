// Initiative ribbon: the round and every combatant in turn order across the top of the screen.
// Players see what they're allowed to (no hidden combatants, names only when the system shows them,
// health as a band for creatures they don't own); the GM sees everything and gets turn controls.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { creatureHealth, tokensSetNames } from "../foundry/creature.js";
import { combaterShows, onCombaterChange } from "../foundry/combater.js";
import { combatantFor } from "../foundry/economy-store.js";
import { healthHidden, onVisionerChange } from "../foundry/visioner.js";
import { encounterRating } from "../foundry/gm.js";
import { initiativeChoices, rollInitiativeWith } from "../foundry/use.js";
import { Dock } from "./dock.js";
import { esc } from "./dock-view.js";
import { openMenu } from "./menu.js";
import { Overlay, focusToken } from "./overlay.js";

const t = (key, data) => (data ? game.i18n.format(`${I18N}.Ribbon.${key}`, data) : game.i18n.localize(`${I18N}.Ribbon.${key}`));

/** Pure view data for a combat, as one user sees it. `tokenNames`: tokens decide which names players see. */
export function ribbonView(combat, user, { rating = null, tools = false, tokenNames = true } = {}) {
  if (!combat?.turns?.length) return null;
  const isGM = Boolean(user?.isGM);
  const current = combat.started ? combat.combatant : null;
  const entries = combat.turns
    .filter((c) => isGM || (!c.hidden && c.visible !== false))
    .map((c) => {
      const actor = c.actor;
      const nameVisible = isGM || c.isOwner || !tokenNames || c.playersCanSeeName !== false;
      const reveal = isGM || c.isOwner;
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
        health: !reveal && healthHidden(c.token?.object) ? null : creatureHealth(actor, { reveal }),
        onScene: Boolean(c.token?.object),
        nameShown: c.playersCanSeeName !== false,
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
    tools: isGM && tools,
    nameTool: isGM && tools && tokenNames,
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

export function ribbonHtml(view, tr = (key) => key, { compact = false, docked = null, endTurnElsewhere = false } = {}) {
  if (!view) return "";
  const anyRolled = view.entries.some((e) => e.initiative !== null);
  const card = (e) => {
    const health = e.health
      ? e.health.reveal
        ? `<i class="docker-rb-bar docker-tone-${e.health.tone}" style="--ratio:${(e.health.ratio * 100).toFixed(0)}%"></i>`
        : `<small class="docker-rb-band docker-band-${e.health.band}">${esc(tr(`Band.${e.health.band}`))}</small>`
      : "";
    const cls = [e.current && "docker-rb-current", e.hidden && "docker-rb-hidden", e.defeated && "docker-rb-defeated", e.needsRoll && "docker-rb-unrolled", docked && e.id === docked && "docker-rb-docked", `docker-rb-${e.alliance}`].filter(Boolean).join(" ");
    const initNumber = e.initiative !== null ? `<b class="docker-rb-init">${esc(e.initiative)}</b>`
      : anyRolled && !e.needsRoll ? `<b class="docker-rb-init docker-rb-noinit">–</b>` : "";
    const init = e.initiative !== null
      ? ""
      : e.needsRoll ? `<button type="button" class="docker-rb-roll" data-action="rollInitiative" data-combatant="${esc(e.id)}" title="${esc(tr("RollInitiativeHint"))}"><i class="fa-solid fa-dice-d20"></i></button>` : "";
    const own = (action, icon, title, on = false) => button(action, icon, title, on ? "docker-on" : "").replace("data-action", `data-combatant="${esc(e.id)}" data-action`);
    const toolButtons = [
      view.tools ? own("toggleHidden", e.hidden ? "eye-slash" : "eye", tr(e.hidden ? "Reveal" : "Hide"), e.hidden) : "",
      view.tools ? own("toggleDefeated", "skull", tr(e.defeated ? "Undefeated" : "Defeated"), e.defeated) : "",
      view.nameTool && e.npc ? own("toggleName", "signature", tr(e.nameShown ? "HideName" : "RevealName"), e.nameShown) : "",
      e.onScene ? own("targetCombatant", "crosshairs", tr("Target")) : "",
      e.onScene ? own("pingCombatant", "signal-stream", tr("Ping")) : "",
    ].join("");
    const tools = toolButtons ? `<span class="docker-rb-tools">${toolButtons}</span>` : "";
    // data-combatant-id and .combatant-controls match Foundry's tracker rows: PF2e Combater and
    // PF2e Guarder add their action, reaction and intel badges there.
    return `<li class="docker-rb ${cls}" data-combatant="${esc(e.id)}" data-combatant-id="${esc(e.id)}" title="${esc(e.name ?? tr("Unknown"))}">
      <img src="${esc(e.img)}" alt="">${init}${tools}<span class="docker-rb-name">${esc(e.name === null ? tr("UnknownShort") : e.npc ? e.name : shortName(e.name))}</span><span class="combatant-controls docker-rb-ext">${initNumber}</span>
      ${e.defeated ? `<i class="docker-rb-skull fa-solid fa-skull"></i>` : ""}${health ? `<span class="docker-rb-health">${health}</span>` : ""}</li>`;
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
    ? `<div class="docker-rb-round"><small>${esc(tr("Round"))}</small><b>${view.round}</b>${ratingChip(view.rating, tr)}</div>`
    : `<div class="docker-rb-round docker-rb-prep"><small>${esc(tr("Encounter"))}</small><i class="fa-solid fa-swords"></i>${ratingChip(view.rating, tr)}</div>`;
  return `<div class="docker-ribbon${compact ? " docker-rb-compact" : ""}">${round}<ol>${view.entries.map(card).join("")}</ol>${controls ? `<div class="docker-rb-controls">${controls}</div>` : ""}</div>`;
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
      toggleHidden: (_event, target) => {
        const c = game.combat?.combatants.get(target.dataset.combatant);
        return c?.update({ hidden: !c.hidden });
      },
      toggleName: (_event, target) => game.combat?.combatants.get(target.dataset.combatant)?.toggleNameVisibility?.(),
      targetCombatant: (event, target) => {
        const token = game.combat?.combatants.get(target.dataset.combatant)?.token?.object;
        token?.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey });
      },
      pingCombatant: (_event, target) => {
        const token = game.combat?.combatants.get(target.dataset.combatant)?.token?.object;
        if (token) void canvas.ping(token.center);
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
      toggleDefeated: (_event, target) => {
        const c = game.combat?.combatants.get(target.dataset.combatant);
        return c?.toggleDefeated ? c.toggleDefeated() : c?.update({ defeated: !c.isDefeated });
      },
    },
  };

  build() {
    const tools = Boolean(game.user?.isGM) && setting("encounterInfoEnabled") && setting("encounterInfoShow");
    const rating = tools ? encounterRating(game.combat) : null;
    if (rating) rating.size = game.combat.combatants.contents.filter((c) => c.actor?.type === "character" && c.actor.hasPlayerOwner).length;
    return ribbonHtml(ribbonView(game.combat, game.user, { rating, tools, tokenNames: tokensSetNames() }), t, { compact: setting("ribbonCompact"), ...this.#shownElsewhere() });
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
      title: row.title,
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
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "combatStart", "combatTurnChange", "createCombatant", "updateCombatant", "deleteCombatant", "updateActor", "updateToken", "canvasReady"]) Hooks.on(hook, refresh);
  // The dock follows the selected token a moment later; the ribbon hides what it shows.
  Hooks.on("controlToken", () => setTimeout(refresh, 0));
  onCombaterChange(refresh);
  onVisionerChange(refresh);
  void ribbon.render({ force: true });
  return ribbon;
}
