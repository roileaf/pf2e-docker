// Initiative tracker: who acts now, then everyone after them in turn order, across the top of the screen.
// Players see what they're allowed to (no hidden combatants, names only when the system shows them,
// health as a word for creatures they don't own); the GM sees everything and gets turn controls.
// A click opens the creature's card, which holds the rarer tools.
import { glide, keysOf, measure, turnMotion } from "./glide.js";
import { I18N, MODULE_ID } from "../constants.js";
import { allianceKey } from "../domain/sides.js";
import { setting } from "../settings.js";
import { mayEndTurn } from "./incoming.js";
import { creatureConditions, creatureHealth, mayRead, namesakeNumbers, ringOf, tokensSetNames } from "../foundry/creature.js";
import { healthStates, stateLabel, stateStyle } from "../domain/health.js";
import { combaterShows, onCombaterChange } from "../foundry/combater.js";
import { isTracking, readRecord, turnFor } from "../foundry/economy-store.js";
import { cardEffects, conditionList, effectList } from "../foundry/actor-data.js";
import { timeLeft } from "../domain/duration.js";
import { healthHidden, onVisionerChange } from "../foundry/visioner.js";
import { encounterRating } from "../foundry/gm.js";
import { isDelaying } from "../foundry/delay.js";
import { reorderInitiative, turnOrder } from "../domain/initiative.js";
import { initiativeChoices, rollInitiativeWith } from "../foundry/use.js";
import { cycleMoveLock, moveLockNow } from "../foundry/turn-lock.js";
import { nextMoveLock } from "../domain/turn-lock.js";
import { Dock } from "./dock.js";
import { esc, face, stillImage, tip, tipHtml, tipName } from "./dock-view.js";
import { attachHoverCard, bySoonest, hoverHtml } from "./hover-card.js";
import { attachKeyboard } from "./keys.js";
import { openMenu } from "./menu.js";
import { Overlay } from "./overlay.js";
import { attachRows, rowHint } from "./rows.js";
import { cardOn } from "./target-card.js";
import { systemFlags } from "../foundry/system.js";

// The GM lifts a creature to drag it by holding it this long, or by pressing and moving it past the slop at once.
const HOLD_MS = 250;
const SLOP_PX = 6;

const t = (key, data) => (data ? game.i18n.format(`${I18N}.Ribbon.${key}`, data) : game.i18n.localize(`${I18N}.Ribbon.${key}`));

/**
 * Pure view data for a combat, as one user sees it. `tokenNames`: tokens decide which names players see.
 * `reactionOf(combatant)`: whether its reaction is spent, null when nobody counts it.
 * While it runs, entries start at the creature acting now.
 */
export function ribbonView(combat, user, { rating = null, tools = false, tokenNames = true, reactionOf = null, picture = "token", endingsOf = null } = {}) {
  if (!combat?.turns?.length) return null;
  const isGM = Boolean(user?.isGM);
  const current = combat.started ? combat.combatant : null;
  const at = Math.max(0, combat.turns.indexOf(current));
  const order = combat.turns.map((_c, i) => (at + i) % combat.turns.length)
    .map((i) => ({ c: combat.turns[i], wrapped: i < at }))
    .filter(({ c }) => isGM || (!c.hidden && c.visible !== false));
  const numbers = namesakeNumbers(combat, user, { tokenNames });
  const entries = order.map(({ c, wrapped }, i) => {
    const actor = c.actor;
    const reveal = isGM || c.isOwner;
    const nameVisible = reveal || !tokenNames || c.playersCanSeeName !== false;
    const rolled = c.initiative !== null && c.initiative !== undefined;
    const defeated = Boolean(c.isDefeated ?? c.defeated);
    // An ally's numbers, as in the party frames; names and reactions stay with those who run the creature.
    const readable = reveal || mayRead(actor, user);
    return {
      id: c.id,
      name: nameVisible ? c.name : null,
      number: numbers.get(c.id) ?? null,
      nameHidden: isGM && tokenNames && c.playersCanSeeName === false,
      // The token's picture, or, by choice, the creature's portrait.
      img: picture === "portrait" ? stillImage(actor?.img, c.img, c.token?.texture?.src) : stillImage(c.token?.texture?.src, c.img, actor?.img),
      initiative: rolled ? c.initiative : null,
      needsRoll: !rolled && Boolean(reveal),
      current: c === current,
      newRound: wrapped && !order[i - 1]?.wrapped && i > 0,
      hidden: Boolean(c.hidden),
      defeated,
      owner: Boolean(c.isOwner),
      sheet: Boolean(actor?.isOwner),
      npc: !actor?.hasPlayerOwner,
      // PF2e keeps a neutral creature's alliance as null.
      alliance: actor?.alliance === undefined ? (actor?.hasPlayerOwner ? "party" : "opposition") : allianceKey(actor.alliance),
      health: !readable && healthHidden(c.token?.object) ? null : creatureHealth(actor, { reveal: readable }),
      conditions: creatureConditions(actor),
      targeted: Boolean(c.token?.object?.isTargeted),
      reactionUsed: reveal && combat.started && !defeated && !isDelaying(c) ? reactionOf?.(c) ?? null : null,
      // How soon it acts (0 now, 1 next…), and whether in the next round: banners hang shorter,
      // the track dims. Before the fight starts no one acts first yet: all level.
      rank: combat.started ? i : 0,
      nextRound: wrapped,
      delaying: isDelaying(c),
      // Only for those who run it: what ends this round.
      endings: combat.started && reveal && !defeated ? endingsOf?.(c) ?? [] : [],
      readable,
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

const MOVE_LOCK_ICONS = { off: "person-walking", warn: "triangle-exclamation", block: "lock" };

/** The GM's toggle for players moving outside their turn: the mode now and its hover. */
function moveLockButton() {
  const mode = moveLockNow();
  const label = (m) => game.i18n.localize(`${I18N}.Settings.combatMoveLock.${m}`);
  return { mode, hint: game.i18n.format(`${I18N}.Ribbon.MoveLock`, { mode: label(mode), next: label(nextMoveLock(mode)) }) };
}

const button = (action, icon, title, cls = "") => `<button type="button" class="${cls}" data-action="${action}" ${tipName(title)}><i class="fa-solid fa-${icon}"></i></button>`;

const ratingChip = (r, tr) => (r
  ? `<em class="docker-rb-rating docker-rating-${esc(r.rating)}" ${tip(tr("RatingHint", { size: r.size, level: r.partyLevel, xp: r.xp }))}>${esc(tr(`Rating.${r.rating}`))}</em>`
  : "");

/** First word of a PC name ("Ed \"Doc\" Carver" → "Ed"); NPCs keep the full name, cut short by CSS. The tooltip has it all. */
const shortName = (name) => String(name).trim().split(/\s+/)[0] ?? "";

/** The one line under a name: its initiative before the start, then how hurt it is. The order says when it acts. */
function entryNote(e, started, tr) {
  const line = (text, cls = "", style = "") => `<small class="docker-rb-note${cls && ` ${cls}`}"${style}>${text}</small>`;
  if (e.initiative === null) return line(esc(tr("ToRoll")));
  if (!started) return line(esc(e.initiative));
  if (e.defeated) return line(esc(healthStates(setting("healthStates")).at(-1).label ?? tr("Down")));
  const h = e.health;
  if (!h) return line("");
  // A full green ring needs no words: they stand out on those who are hurt.
  if (!h.reveal && h.state.full) return line("");
  if (!h.reveal) return line(esc(stateLabel(h.state, tr)), `docker-tone-text-${h.state.tone}`, stateStyle(h.state));
  return line(`${h.value}/${h.max}${h.temp ? ` <span class="docker-temp">+${h.temp}</span>` : ""}`, `docker-tone-text-${h.tone}`);
}

const MAX_CONDITIONS = 3;

/** Small pictures down the portrait's side; with more than fit, the last place says how many are left. */
function conditionIcons(list) {
  if (!list.length) return "";
  const shown = list.length > MAX_CONDITIONS ? list.slice(0, MAX_CONDITIONS - 1) : list;
  const rest = list.length - shown.length;
  return `<span class="docker-rb-conds">${shown.map((c) => `<img src="${esc(c.img)}" alt="${esc(c.label)}">`).join("")}${rest ? `<b>+${rest}</b>` : ""}</span>`;
}

/** Whether the list overflows, measured only when `key` (its width and how many it holds) differs from the last time. */
export function overflowFor(memo, key, measure) {
  if (memo.width === key.width && memo.count === key.count && typeof memo.many === "boolean") return memo.many;
  const many = Boolean(measure());
  Object.assign(memo, key, { many });
  return many;
}

/**
 * Whether a list's cards fit in it, by where they are laid out. Its scrollWidth also counts how far cards that are still
 * sliding stick out, which left the "+N" button on with nothing to show.
 */
export function cardsFit(list) {
  const [first, last] = [list.firstElementChild, list.lastElementChild];
  return !first || last.offsetLeft + last.offsetWidth - first.offsetLeft <= list.clientWidth + 1;
}

/** How many creatures lie beyond the list's right edge; one that is more than half in view counts as seen. */
export function countBeyond(rects, edge) {
  return rects.filter((r) => (r.left + r.right) / 2 > edge).length;
}

/** The tracker's looks, each person's choice: portrait plates, the strip of round portraits, the strip refined, a track, banners, a spotlight, a carousel. */
export const RIBBON_STYLES = Object.freeze(["plates", "strip", "refined", "track", "banners", "spotlight", "carousel"]);

/**
 * Where each creature sits in a run of turns by one side, for the refined strip: "start", "mid", "end", or null alone.
 * A run breaks at a change of side, at the round line, and at the creature acting now, which stands apart.
 */
export function sideRuns(entries) {
  const key = (e) => (e && !e.current ? e.alliance : null);
  return entries.map((e, i) => {
    const before = i > 0 && !e.newRound && key(entries[i - 1]) !== null && key(entries[i - 1]) === key(e);
    const after = i < entries.length - 1 && !entries[i + 1].newRound && key(entries[i + 1]) !== null && key(entries[i + 1]) === key(e);
    return before && after ? "mid" : before ? "end" : after ? "start" : null;
  });
}

/**
 * Each person's look for the tracker, as classes and a style: `current` (highlight, larger, both), `controls` (row,
 * column) and `opacity` of the background, 0 to 100. The usual look adds nothing.
 */
export function ribbonLook({ current = "highlight", controls = "row", opacity = 100, style = "strip" } = {}) {
  const fill = Number.isFinite(Number(opacity)) && opacity !== "" && opacity !== null ? Math.max(0, Math.min(100, Math.round(Number(opacity)))) : 100;
  const cls = [
    style !== "strip" && RIBBON_STYLES.includes(style) ? `docker-rb-${style}` : "",
    current === "larger" || current === "both" ? "docker-rb-big" : "",
    current === "larger" ? "docker-rb-plain" : "",
    controls === "column" ? "docker-rb-ctl-column" : "",
    fill === 0 ? "docker-rb-clear" : "",
  ].filter(Boolean).map((c) => ` ${c}`).join("");
  return { cls, style: fill < 100 ? ` style="--docker-rb-fill: ${fill}%"` : "" };
}

/** An hourglass on a creature that waits (Delay), or that something ends for this round; the hover card says what. */
const soonMark = (e, tr) => (e.delaying ? `<i class="docker-rb-soon docker-rb-wait fa-solid fa-hourglass-half" role="img" aria-label="${esc(tr("Delaying"))}"></i>` : e.endings?.length ? `<i class="docker-rb-soon fa-solid fa-hourglass-end" role="img" aria-label="${esc(tr("EndsSoon", { names: e.endings.join(", ") }))}"></i>` : "");

/** HP along a plate's bottom edge, as the portrait ring shows it: the share left, in its tone or the GM's colour. */
function hpBar(e) {
  if (!e.health || e.defeated) return "";
  const { ratio, tone, color } = ringOf(e.health);
  const width = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return `<span class="docker-rb-hp docker-tone-${esc(tone)}" style="width: ${width}%${color ? `; background: ${esc(color)}` : ""}"></span>`;
}

/** `bare`: a click opens the creature card, which has the conditions, the target and Combater's Intel, so the pictures stay clear of them. */
export function ribbonHtml(view, tr = (key) => key, { bare = false, docked = null, endTurnElsewhere = false, look = {}, moveLock = null } = {}) {
  if (!view) return "";
  const style = RIBBON_STYLES.includes(look.style) ? look.style : "strip";
  const runs = style === "refined" ? sideRuns(view.entries) : [];
  // On a round's first turn the next one starts after everyone: the line stays, so the tracker keeps its width and its buttons their place.
  const roundLine = `<li class="docker-rb-wrap">${esc(tr("RoundStart", { n: view.round + 1 }))}</li>`;
  const lineLast = view.started && !view.entries.some((e) => e.newRound);
  const card = (e, i) => {
    const cls = [e.current && "docker-rb-current", runs[i] && `docker-rb-run-${runs[i]}`, e.nextRound && "docker-rb-later", e.delaying && "docker-rb-delaying", e.hidden && "docker-rb-hidden", e.defeated && "docker-rb-defeated", docked && e.id === docked && "docker-rb-docked", !view.isGM && e.owner && "docker-rb-own", e.name === null && e.number && "docker-rb-unnamed", `docker-rb-${e.alliance}`].filter(Boolean).join(" ");
    const title = [
      [e.name ?? tr("Unknown"), e.number].filter(Boolean).join(" "),
      e.nameHidden && tr("NameHidden"),
      e.delaying && tr("Delaying"),
      e.health && !e.defeated && (e.health.reveal ? `${e.health.value}/${e.health.max}` : stateLabel(e.health.state, tr)),
      e.initiative !== null && tr("InitiativeOf", { n: e.initiative }),
      e.conditions.map((c) => c.label).join(", "),
      e.targeted && tr("Targeted"),
    ].filter(Boolean).join(" · ");
    const roll = e.needsRoll ? `<button type="button" class="docker-rb-roll" data-action="rollInitiative" data-combatant="${esc(e.id)}" data-tooltip="${esc(tr("RollInitiativeHint"))}"><i class="fa-solid fa-dice-d20"></i></button>` : "";
    const reaction = e.reactionUsed === null ? "" : `<span class="action-glyph docker-rb-re docker-${e.reactionUsed ? "spent" : "ready"}" role="img" aria-label="${esc(tr(e.reactionUsed ? "ReactionUsed" : "ReactionReady"))}">R</span>`;
    const aim = e.targeted && !roll && !bare ? `<i class="docker-rb-aim fa-solid fa-crosshairs"></i>` : "";
    const veil = e.nameHidden ? `<i class="docker-rb-veil fa-solid fa-signature-slash"></i>` : "";
    const divider = e.newRound ? roundLine : "";
    // The GM holds a creature with an initiative and drags it to change the order.
    const movable = view.isGM && e.initiative !== null;
    // What it says on hover is the hover card's (hover-card.js).
    // data-combatant-id and .combatant-controls match Foundry's tracker rows: PF2e Combater and
    // PF2e Guarder add their action, reaction and intel badges there.
    const name = `<b class="docker-rb-name"><span>${esc(e.name === null ? tr("UnknownShort") : e.npc ? e.name : shortName(e.name))}</span>${e.number ? ` <em>${e.number}</em>` : ""}</b>`;
    // On a plate they stand in a row over the name, in the foot's flow; elsewhere down the picture's side.
    const conditions = bare ? "" : conditionIcons(e.conditions);
    const marks = `${e.defeated ? `<i class="docker-rb-skull fa-solid fa-skull"></i>` : ""}${style === "plates" ? "" : conditions}${roll}${aim}${veil}${reaction}${soonMark(e, tr)}`;
    const rank = style === "banners" ? ` style="--docker-rank: ${Math.min(e.rank, 8)}"` : "";
    const open = `${divider}<li class="docker-rb ${cls}" data-combatant="${esc(e.id)}" data-combatant-id="${esc(e.id)}"${movable ? " data-movable" : ""}${rank} aria-label="${esc(title)}">`;
    const ext = `<span class="combatant-controls docker-rb-ext"></span></li>`;
    const pic = face(e.img, ringOf(e.health));
    const note = entryNote(e, view.started, tr);
    // Its initiative in the picture's corner (plates, carousel).
    const init = e.initiative === null ? "" : `<b class="docker-rb-init">${esc(e.initiative)}</b>`;
    // The refined strip and the spotlight lay the one acting now out sideways: picture, then name, HP and
    // other modules' badges. The spotlight's queue is pictures only; the name is in the hover card.
    if ((style === "refined" || style === "spotlight") && e.current) return `${open}${pic}${marks}<span class="docker-rb-info">${name}${note}${style === "spotlight" && hpBar(e) ? `<span class="docker-rb-meter">${hpBar(e)}</span>` : ""}<span class="combatant-controls docker-rb-ext"></span></span></li>`;
    if (style === "spotlight") return `${open}${pic}${marks}${ext}`;
    // A carousel card: the picture framed, its initiative in the corner, the actions left on it (Combater's glyphs), the
    // name on a label across its foot, HP below. All the same size but the one acting now.
    if (style === "carousel") return `${open}<span class="docker-rb-art"><img src="${esc(e.img)}" alt="">${init}<span class="combatant-controls docker-rb-ext"></span></span>${marks}<span class="docker-rb-label">${name}</span>${note}${hpBar(e) ? `<span class="docker-rb-meter">${hpBar(e)}</span>` : ""}</li>`;
    if (style !== "plates") return `${open}${pic}${marks}${name}${note}${ext}`;
    // A plate: the picture fills it, the name and HP sit at its foot over a shade, the HP also as a bar along its
    // bottom edge. The one acting now stands taller. Other modules' badges (Combater's
    // action glyphs, which spend and give back actions) stay at the foot, in the flow, as in the strip.
    return `${open}<span class="docker-rb-art"><img src="${esc(e.img)}" alt="">${init}</span>${marks}<span class="docker-rb-foot">${conditions}${name}${entryNote(e, view.started, tr)}<span class="combatant-controls docker-rb-ext"></span></span>${hpBar(e)}</li>`;
  };
  // The GM runs the encounter from here; a player gets End turn on their own turn.
  let controls = "";
  if (view.isGM) {
    // Rarely used controls live in one menu; the list rides on the button so it is easy to read back.
    const more = (actions) => `<button type="button" class="docker-rb-more" data-action="ribbonMore" data-items="${actions.filter(Boolean).join(" ")}" ${tipName(tr("More"))}><i class="fa-solid fa-ellipsis-vertical"></i></button>`;
    const always = [view.unrolled && "rollAll", "toggleSceneLink", "clearMovement"];
    // Players moving outside their turn: off, warn, block. A click goes to the next.
    const lock = moveLock ? button("moveLock", MOVE_LOCK_ICONS[moveLock.mode] ?? MOVE_LOCK_ICONS.off, moveLock.hint, `docker-rb-movelock docker-movelock-${moveLock.mode}`) : "";
    controls = view.started
      ? `${button("previousTurn", "backward-step", tr("Previous"))}<button type="button" class="docker-rb-next" data-action="nextTurn" ${tipName(tr("Next"))}><i class="fa-solid fa-forward-step"></i></button>${lock}${more(["previousRound", "nextRound", view.unrolledNpcs && "rollNPC", ...always, "endCombat"])}`
      : `${view.unrolledNpcs ? button("rollNPC", "dice-d20", tr("RollNpcs")) : ""}<button type="button" class="docker-rb-begin" data-action="startCombat">${esc(tr("Begin"))}</button>${lock}${more(always)}`;
  } else if (view.myTurn && !endTurnElsewhere) {
    controls = `<button type="button" class="docker-rb-begin" data-action="nextTurn">${esc(tr("EndTurn"))}</button>`;
  }
  const round = view.started
    ? `<div class="docker-rb-round"><b>${esc(tr("Round"))} ${view.round}</b>${ratingChip(view.rating, tr)}</div>`
    : `<div class="docker-rb-round docker-rb-prep"><b>${esc(tr("Initiative"))}</b>${ratingChip(view.rating, tr)}</div>`;
  const { cls, style: fill } = ribbonLook(look);
  return `<div class="docker-ribbon${cls}${bare ? " docker-rb-bare" : ""}"${fill}>${round}<ol>${view.entries.map((e, i) => card(e, i)).join("")}${lineLast ? roundLine : ""}</ol><button type="button" class="docker-rb-rest" data-action="ribbonRest" hidden></button>${controls ? `<div class="docker-rb-controls">${controls}</div>` : ""}</div>`;
}

/** The names of what ends this round, from the dock's lists of conditions and effects ({ label, remaining } in seconds). */
export const endingNow = (list) => list.filter((x) => timeLeft(x?.remaining, true)?.last).map(({ label }) => label);

/** A creature's conditions and effects for its hover card. How long they last, and what its token doesn't show, is for who may read it. */
function hoverRows(actor, { readable }, fighting) {
  const times = new Map(readable ? conditionList(actor).map((c) => [c.slug, c.remaining]) : []);
  return bySoonest([
    ...creatureConditions(actor).map((c) => ({ detail: `condition:${c.slug}`, label: c.label, img: c.img, remaining: times.get(c.slug) ?? null })),
    ...cardEffects(actor, { known: readable }).map(({ id, ...e }) => ({ ...e, detail: readable ? `item:${id}` : "", remaining: readable ? e.remaining ?? null : null })),
  ]).map((row) => ({ ...row, left: timeLeft(row.remaining ?? NaN, fighting) }));
}

export class Ribbon extends Overlay {
  static SHOW = "ribbonShow";

  static RESIZABLE = true;

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-ribbon`,
    actions: {
      previousRound: () => game.combat?.previousRound(),
      previousTurn: () => game.combat?.previousTurn(),
      nextTurn: async () => ((await mayEndTurn()) ? game.combat?.nextTurn() : undefined),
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
          onPick: (value, event) => void rollInitiativeWith(combatant, value, event),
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
      ribbonRest: function () {
        this.#scrollOn();
      },
      toggleSceneLink: () => game.combat?.toggleSceneLink?.(),
      clearMovement: () => game.combat?.clearMovementHistories?.(),
      moveLock: () => game.user?.isGM && cycleMoveLock(),
    },
  };

  /** The tracker as this user sees it. */
  #view(rating = null, tools = false) {
    const endingsOf = (c) => (c.actor ? endingNow([...conditionList(c.actor), ...effectList(c.actor)]) : []);
    return ribbonView(game.combat, game.user, { rating, tools, tokenNames: tokensSetNames(), reactionOf: (c) => (isTracking(c.actor) ? Boolean(readRecord(c.actor)?.reactionUsed) : null), picture: setting("ribbonPicture"), endingsOf });
  }

  /** What the hover card says about a combatant: { html, actor }, or null when it isn't on the tracker. */
  hoverView(id) {
    const actor = game.combat?.combatants.get(id)?.actor;
    const view = actor && this.#view();
    const entry = view?.entries.find((e) => e.id === id);
    if (!entry) return null;
    const hint = rowHint({ own: !view.isGM && entry.sheet, sheet: entry.sheet, menu: view.isGM, move: view.isGM && entry.initiative !== null }, t);
    return { actor, html: hoverHtml(entry, hoverRows(actor, entry, view.started), hint, t) };
  }

  build() {
    const tools = Boolean(game.user?.isGM) && setting("encounterInfoEnabled") && setting("encounterInfoShow");
    const rating = tools ? encounterRating(game.combat) : null;
    const style = setting("ribbonStyle");
    return ribbonHtml(this.#view(rating, tools), t, { ...this.#shownElsewhere(), bare: cardOn(), look: { current: setting("ribbonCurrent"), controls: setting("ribbonControls"), opacity: setting("ribbonOpacity"), style }, moveLock: game.user?.isGM ? moveLockButton() : null });
  }

  /**
   * A long list keeps its place while it redraws, and goes back to the start on the next turn. Not while the GM drags.
   * The cards glide to their new places: the one that finished its turn fades in at the back, the rest slide up.
   */
  replace(result, content) {
    if (this.#drag) {
      // Drawn again once the creature is dropped.
      this.shown = null;
      return;
    }
    const before = content.querySelector("ol");
    const place = before && { left: before.scrollLeft, acting: content.querySelector(".docker-rb-current")?.dataset.combatant };
    const was = keysOf(before);
    const where = measure(before);
    super.replace(result, content);
    const list = content.querySelector("ol");
    const acting = content.querySelector(".docker-rb-current");
    this.#fit();
    if (list && place?.left && place.acting === content.querySelector(".docker-rb-current")?.dataset.combatant) {
      list.scrollLeft = place.left;
      this.#count();
    }
    // A new turn: the one acting now lights up as it arrives, the rest glide. A redraw soon after (effects ending, actions
    // reset) carries both on where they were instead of starting them over.
    const motion = turnMotion(was, keysOf(list), { from: place?.acting, to: acting?.dataset.combatant, recent: this.#turn });
    this.#turn = motion.turn;
    if (motion.arrive && acting) {
      acting.classList.add("docker-rb-arrive");
      if (motion.elapsed) acting.style.setProperty("--docker-elapsed", `${motion.elapsed / 1000}s`);
    }
    if (motion.play) glide(list, where, { leaving: motion.leaving, elapsed: motion.elapsed });
  }

  /** The last turn change: who acts, who went to the back, and when. */
  #turn = null;

  /** Smaller portraits when the list doesn't fit, and the "+N" button when that isn't enough. */
  #fitMemo = {};

  #fit() {
    const list = this.element?.querySelector("ol");
    const button = this.element?.querySelector(".docker-rb-rest");
    if (!list || !button) return;
    const place = list.scrollLeft;
    const fits = () => cardsFit(list);
    // Each measure re-styles the whole page, which is slow in a big world: a redraw of the same list reuses the answer.
    const key = { width: this.element.clientWidth, count: `${list.children.length} ${setting("ribbonStyle")}` };
    const many = overflowFor(this.#fitMemo, key, () => {
      button.hidden = true;
      list.parentElement.classList.remove("docker-rb-many");
      return !fits();
    });
    list.parentElement.classList.toggle("docker-rb-many", many);
    // Out of the way while measuring: its own width would keep it there.
    button.hidden = true;
    button.hidden = !many || fits();
    list.scrollLeft = place;
    this.#count();
  }

  /** How many are still to come, or at the end of the list the way back. */
  #count() {
    const list = this.element?.querySelector("ol");
    const button = this.element?.querySelector(".docker-rb-rest");
    if (!list || !button || button.hidden) return;
    const left = countBeyond([...list.querySelectorAll(".docker-rb")].map((row) => row.getBoundingClientRect()), list.getBoundingClientRect().right);
    button.innerHTML = left ? `+${left}` : "<i class=\"fa-solid fa-angles-left\"></i>";
    const hint = left ? t("Rest", { n: left }) : t("ToStart");
    button.dataset.tooltip = tipHtml(hint);
    button.setAttribute("aria-label", hint);
  }

  #scrollOn() {
    const list = this.element.querySelector("ol");
    const more = this.element.querySelector(".docker-rb-rest").textContent;
    list.scrollTo({ left: !more ? 0 : list.scrollLeft + list.clientWidth * 0.85, behavior: "smooth" });
  }

  _onClose(options) {
    super._onClose(options);
    this.resized?.disconnect();
    this.hover?.hide();
    void this.#endDrag(false);
  }

  #drag = null;

  #press = null;

  #dropped = 0;

  /** The GM holds a creature and drags it along the list; dropping it changes its initiative to match. */
  #attachDrag() {
    const root = this.element;
    root.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !game.user?.isGM || this.#drag) return;
      const row = event.target.closest(".docker-rb[data-movable]");
      if (!row || event.target.closest("button, [data-action]")) return;
      clearTimeout(this.#press?.timer);
      this.#press = { row, x: event.clientX, y: event.clientY, timer: setTimeout(() => this.#lift(), HOLD_MS) };
    });
    window.addEventListener("pointermove", (event) => {
      if (this.#drag) this.#follow(event);
      else if (this.#press && Math.hypot(event.clientX - this.#press.x, event.clientY - this.#press.y) > SLOP_PX) {
        // Pressed and moved: a drag straight away, without waiting for the hold.
        this.#lift();
        if (this.#drag) this.#follow(event);
      }
    });
    window.addEventListener("pointerup", () => {
      if (this.#drag) void this.#endDrag(true);
      else this.#letGo();
    });
    window.addEventListener("pointercancel", () => {
      this.#letGo();
      void this.#endDrag(false);
    });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.#drag) return;
      event.stopPropagation();
      void this.#endDrag(false);
    }, { capture: true });
    // The click that ends a drag doesn't open the creature's card.
    root.addEventListener("click", (event) => {
      if (Date.now() - this.#dropped > 400) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true });
  }

  #letGo() {
    clearTimeout(this.#press?.timer);
    this.#press = null;
  }

  #lift() {
    const row = this.#press?.row;
    this.#press = null;
    if (!row?.isConnected) return;
    const list = row.parentElement;
    this.#drag = { row, list, from: [...list.children].indexOf(row) };
    row.classList.add("docker-rb-lifted");
    this.element.querySelector(".docker-ribbon")?.classList.add("docker-rb-sorting");
    game.tooltip?.deactivate?.();
  }

  /** The held creature takes the place under the pointer; near an edge a long list scrolls along. */
  #follow(event) {
    const { row, list } = this.#drag;
    const box = list.getBoundingClientRect();
    if (event.clientX < box.left + 24) list.scrollLeft -= 12;
    else if (event.clientX > box.right - 24) list.scrollLeft += 12;
    const after = [...list.children].filter((li) => li !== row).find((li) => {
      const r = li.getBoundingClientRect();
      return event.clientX < (r.left + r.right) / 2;
    });
    if (after) {
      if (row.nextElementSibling !== after) list.insertBefore(row, after);
    } else if (list.lastElementChild !== row) list.append(row);
  }

  /** Drops the creature: `keep` sets the new order, otherwise everything goes back as it was. */
  async #endDrag(keep) {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    this.#dropped = Date.now();
    drag.row.classList.remove("docker-rb-lifted");
    this.element?.querySelector(".docker-ribbon")?.classList.remove("docker-rb-sorting");
    const combat = game.combat;
    if (keep && combat && [...drag.list.children].indexOf(drag.row) !== drag.from) {
      // Shown from the creature acting now; the round line marks where the list wraps back to the start.
      const items = [...drag.list.children];
      const ids = items.filter((li) => li.dataset.combatantId).map((li) => li.dataset.combatantId);
      const line = items.findIndex((li) => li.classList.contains("docker-rb-wrap"));
      const split = line < 0 ? -1 : items.slice(0, line).filter((li) => li.dataset.combatantId).length;
      const order = turnOrder(ids, split).map((id) => combat.combatants.get(id)).filter(Boolean);
      const priority = (c) => c.overridePriority?.(c.initiative) ?? systemFlags(c).overridePriority?.[c.initiative] ?? null;
      const updates = reorderInitiative(order.map((c) => ({ id: c.id, initiative: c.initiative, priority: priority(c) })), drag.row.dataset.combatantId, combat.turns.map((c) => c.id));
      try {
        // PF2e's own way also keeps the turn on the creature acting now.
        if (updates && combat.setMultipleInitiatives) await combat.setMultipleInitiatives(updates);
        else if (updates) await combat.updateEmbeddedDocuments("Combatant", updates.map((u) => ({ _id: u.id, initiative: u.value })));
      } catch (error) {
        console.warn("pf2e-docker | reordering the tracker failed", error);
        ui.notifications.warn(error?.message ?? String(error));
      }
    }
    this.scheduleRefresh();
  }

  /** The dock and PF2e Combater's window show the turn in full, so the ribbon leaves out its copy. */
  #shownElsewhere() {
    if (!setting("hideDuplicates")) return {};
    const combatant = game.combat?.started ? game.combat.combatant : null;
    const docked = setting("dockShow") && Dock.instance?.actor ? turnFor(Dock.instance.actor)?.combatant : null;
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
      title: row.querySelector(".docker-rb-name")?.textContent ?? "",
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
    this.keys = attachKeyboard(this.element);
    this.keys.mark();
    // The GM's right-click opens Foundry's own menu for the combatant.
    this.rows = attachRows(this.element, (row) => {
      const combatant = game.combat?.combatants.get(row.dataset.combatantId);
      return combatant ? { token: combatant.token?.object ?? null, actor: combatant.actor, combatant } : null;
    }, { menu: (row) => Boolean(game.user?.isGM) && this.#combatantMenu(row) });
    this.#attachDrag();
    this.hover = attachHoverCard(this.element, (id) => this.hoverView(id));
    this.resized = new ResizeObserver(() => this.#fit());
    this.resized.observe(this.element);
    this.element.addEventListener("scroll", () => this.#count(), { capture: true, passive: true });
    // The wheel scrolls a list that doesn't fit.
    this.element.addEventListener("wheel", (event) => {
      const list = event.target.closest("ol");
      if (list && list.scrollWidth > list.clientWidth) list.scrollLeft += event.deltaY || event.deltaX;
    }, { passive: true });
  }
}

export function registerRibbon() {
  const ribbon = new Ribbon();
  let soon = null;
  const refresh = () => {
    ribbon.scheduleRefresh();
    clearTimeout(soon);
    soon = setTimeout(() => ribbon.hover?.refresh(), 120);
  };
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "combatStart", "combatTurnChange", "createCombatant", "updateCombatant", "deleteCombatant", "updateActor", "updateToken", "createItem", "updateItem", "deleteItem", "canvasReady", "targetToken"]) Hooks.on(hook, refresh);
  // A reaction used on a creature this user can't write to changes no document.
  Hooks.on(`${MODULE_ID}.recordChanged`, refresh);
  // The dock follows the selected token a moment later; the ribbon hides what it shows.
  Hooks.on("controlToken", () => setTimeout(refresh, 0));
  onCombaterChange(refresh);
  onVisionerChange(refresh);
  void ribbon.render({ force: true });
  return ribbon;
}
