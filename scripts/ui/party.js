// Party frames: each party member's health, conditions, and where they are (in a fight) or what they are doing
// (outside one), top left. Click opens the creature's card, double-click the sheet (owners), right-click targets.
// The GM also gets each member's AC, Perception, Stealth and Will on hover, and buttons that roll a secret check
// for the whole party.
import { I18N, MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { creatureConditions, creatureHealth, mayRead, ringOf } from "../foundry/creature.js";
import { stateLabel } from "../domain/health.js";
import { DC_STEP_RARITY, DC_STEPS, levelDC, MAX_DC_LEVEL, partyLevel } from "../domain/dc.js";
import { checkChoices, encounterRating, promptPartyCheck, rollPartyCheck, statisticFor } from "../foundry/gm.js";
import { awardOnCombatEnd } from "../domain/xp.js";
import { inlineCheck } from "../domain/inline-check.js";
import { storyPoints } from "../foundry/actor-data.js";
import { setHeroPoints } from "../foundry/use.js";
import { Dock } from "./dock.js";
import { esc, face, stillImage, tip, tipName } from "./dock-view.js";
import { attachKeyboard } from "./keys.js";
import { openMenu } from "./menu.js";
import { partyMembers } from "../foundry/members.js";
import { dockArea } from "./dock-place.js";
import { Overlay, besideDock, spanOf, tokenFor } from "./overlay.js";
import { attachRows, rowHint, rowTitle } from "./rows.js";
import { callBreak } from "./break.js";
import { openExploring } from "./exploring.js";
import { openHeroAward } from "./hero-award.js";
import { lootStripButton, openLoot } from "./loot.js";
import { openXpAward } from "./xp-award.js";

const MAX_CONDITIONS = 4;
// Names this short are never cut on one line.
const SHORT_NAME = 8;
// On one line, a third icon or how many more there are.
const MAX_COMPACT = 3;
// About as wide as they are drawn, in pixels: what is left of a line for the name and the rest, an icon, and a letter each.
const LINE = { room: 161, icon: 19, gap: 6, name: 46, nameLetter: 6.5, hpLetter: 6.8, noteLetter: 5.7 };

/** The conditions a row has room for: { shown, more }. */
export function rowConditions(conditions, compact) {
  const most = compact ? MAX_COMPACT : MAX_CONDITIONS;
  const count = conditions.length > most && compact ? most - 1 : most;
  return { shown: conditions.slice(0, count), more: conditions.slice(count) };
}

/** Whether a one-line row has room for its note beside the name and `marks` icons. With no icons the note is cut short instead. */
export function noteFits({ name, note, marks, hp }) {
  if (!marks) return true;
  const { room, icon, gap, name: least, nameLetter, hpLetter, noteLetter } = LINE;
  return Math.min(least, name.length * nameLetter) + gap + marks * icon + note.length * noteLetter <= room - hp.length * hpLetter;
}
const QUICK_CHECKS = ["perception", "stealth"];
// A row of their own under the checks, by their short names: the sack, the tent and the compass share it.
const QUICK_SAVES = [["fortitude", "FortitudeShort", "Fortitude"], ["reflex", "ReflexShort", "Reflex"], ["will", "Will"]];
const t = (key) => game.i18n.localize(`${I18N}.Party.${key}`);
const signed = (n) => (Number(n) >= 0 ? `+${n}` : String(n));
// Foundry's and the system's stand-in pictures, which say nothing about who it is.
const STOCK_PORTRAIT = /(?:^|\/)(?:icons\/svg\/mystery-man|default-icons\/[^/]+)\.(?:svg|webp)$/;

export { partyMembers };

/** What the character does while exploring: the activities ticked on its sheet. */
function activities(actor) {
  return [...(actor.system?.exploration ?? [])].map((id) => actor.items?.get?.(id)?.name).filter(Boolean).join(", ");
}

/**
 * Where a member without a token in sight is: "OutOfSight" or "NotOnScene". A player isn't told of a token the GM hid.
 */
function whereabouts(actor, user) {
  const here = (globalThis.canvas?.tokens?.placeables ?? []).some((token) => token.actor === actor && (user?.isGM || !token.document?.hidden));
  return here ? "OutOfSight" : "NotOnScene";
}

/** `skip`: the creature the dock shows already. `from`: the token distances are measured from. */
export function partyView(members, { activeActor = null, gm = false, skip = null, from = null, fighting = false, user = globalThis.game?.user } = {}) {
  return members.filter((actor) => actor !== skip).map((actor) => {
    const token = tokenFor(actor);
    const distance = fighting && from && token && from !== token ? from.distanceTo(token) : NaN;
    return {
      id: actor.id,
      name: actor.name,
      img: stillImage(token?.document?.texture?.src, actor.prototypeToken?.texture?.src, actor.img),
      // The sheet's own picture, for a place with room for a whole portrait; the token where there is none.
      portrait: stillImage(STOCK_PORTRAIT.test(actor.img ?? "") ? null : actor.img, token?.document?.texture?.src, actor.prototypeToken?.texture?.src),
      // How hurt they are is shown to the whole table; exact numbers only to those who may open the sheet.
      health: creatureHealth(actor, { reveal: mayRead(actor, user) }),
      note: fighting ? (Number.isFinite(distance) ? `${Math.round(distance)} ${canvas.scene?.grid?.units ?? ""}`.trim() : "") : activities(actor),
      conditions: creatureConditions(actor),
      active: actor === activeActor,
      onScene: Boolean(token),
      away: token ? "" : whereabouts(actor, user),
      owner: Boolean(actor.isOwner),
      own: Boolean(actor.isOwner) && !user?.isGM,
      stats: gm ? {
        ac: actor.armorClass?.value ?? actor.system?.attributes?.ac?.value ?? null,
        perception: statisticFor(actor, "perception")?.mod ?? null,
        stealth: statisticFor(actor, "stealth")?.mod ?? null,
        fortitude: statisticFor(actor, "fortitude")?.mod ?? null,
        reflex: statisticFor(actor, "reflex")?.mod ?? null,
        will: statisticFor(actor, "will")?.mod ?? null,
      } : null,
    };
  });
}

/**
 * The GM's strip above the frames: the eye, quick checks, any other check from a menu, an optional DC, then XP. The
 * eye switches the checks between secret rolls (crossed out) and a prompt in the chat for the players to roll.
 */
export function checksHtml(tr, labels, xp = "xp", secret = true, loot = "") {
  const hint = tr(secret ? "SecretHint" : "PromptHint");
  return `<div class="docker-pc${secret ? "" : " docker-pc-prompt"}">
    <button type="button" class="docker-pc-mode" data-check-mode aria-pressed="${secret}" aria-label="${esc(hint)}" ${tip(`${hint}\n${tr("ModeHint")}`)} data-tooltip-direction="UP"><i class="fa-solid ${secret ? "fa-eye-slash" : "fa-eye"}"></i></button>
    ${QUICK_CHECKS.map((slug) => `<button type="button" data-check="${slug}">${esc(labels[slug] ?? slug)}</button>`).join("")}
    <button type="button" data-check-menu ${tipName(tr("OtherCheck"))} data-tooltip-direction="UP"><i class="fa-solid fa-ellipsis"></i></button>
    <span class="docker-pc-row"></span>
    ${QUICK_SAVES.map(([slug, key, full]) => `<button type="button" class="docker-pc-save" data-check="${slug}"${full ? ` ${tipName(tr(full))} data-tooltip-direction="UP"` : ""}>${esc(tr(key))}</button>`).join("")}${loot}<button type="button" class="docker-pc-rest" data-party-break ${tipName(tr("BreakAll"))} data-tooltip-direction="UP"><i class="fa-solid fa-campground"></i></button><button type="button" class="docker-pc-rest docker-pc-explore" data-party-explore ${tipName(tr("ExploreAll"))} data-tooltip-direction="UP"><i class="fa-solid fa-compass"></i></button>
    <span class="docker-pc-row"></span>
    <input type="number" class="docker-pc-dc" min="0" max="60" placeholder="${esc(tr("DC"))}" aria-label="${esc(tr("DcHint"))}">
    <button type="button" data-dc-menu ${tipName(tr("LevelDC"))} data-tooltip-direction="UP">${esc(tr("LevelShort"))}</button>
    <button type="button" class="docker-pc-hero" data-party-hero ${tipName(tr("HeroAll"))} data-tooltip-direction="UP"><i class="fa-solid fa-hand-sparkles"></i></button>
    <button type="button" class="docker-pc-rest" data-party-rest ${tipName(tr("RestAll"))} data-tooltip-direction="UP"><i class="fa-solid fa-bed"></i></button>
    <button type="button" class="docker-pc-xp" data-xp-award-open>${xp === "milestone" ? `<i class="fa-solid fa-angles-up"></i>${esc(tr("XP.LevelUpShort"))}` : `<i class="fa-solid fa-star"></i>${esc(tr("XP.Short"))}`}</button>
  </div>`;
}

/** The menu that fills the DC in: how hard it is, then the level. `names`: the system's words for the steps. */
export function dcMenuHtml({ party = null, step = "normal", pwol = false, names = {} }, tr = (key) => key) {
  const name = (slug) => names[slug] ?? slug;
  const steps = DC_STEPS.map(([slug, change]) => `<button type="button"${DC_STEP_RARITY[slug] ? ` class="docker-rarity-${DC_STEP_RARITY[slug]}"` : ""} data-value="step:${slug}" aria-pressed="${slug === step}" ${tipName(name(slug))}>${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}</button>`).join("");
  const levels = Array.from({ length: MAX_DC_LEVEL + 1 }, (_, level) => `<button type="button" class="docker-dc-level${level === party ? " docker-on" : ""}" data-value="level:${level}"${level === party ? ` ${tip(tr("PartyLevel"))}` : ""}><span>${level}</span><b>${levelDC(level, { step, pwol })}</b></button>`).join("");
  return `<div class="docker-dc-steps">${steps}<em class="docker-dc-step-name">${esc(name(step))}</em></div><div class="docker-dc-levels">${levels}</div>`;
}

/**
 * The lock that keeps the frames where they are; unlocked, the whole panel drags. It sits on the panel's corner, out
 * of the strip's rows, and shows on hover (always, while locked).
 */
export function lockHtml(locked, tr = (key) => key) {
  return `<button type="button" class="docker-party-lock" data-party-lock aria-pressed="${locked}" ${tip(tr(locked ? "Unlock" : "Lock"))} data-tooltip-direction="UP"><i class="fa-solid ${locked ? "fa-lock" : "fa-lock-open"}"></i></button>`;
}

export function partyHtml(view, tr = (key) => key, { checks = false, labels = {}, compact = false, hidden = false, xp = "xp", secret = true, lock = null, loot = "" } = {}) {
  const corner = lock === null ? "" : lockHtml(lock, tr);
  if (hidden) return checks ? corner + checksHtml(tr, labels, xp, secret, loot) : "";
  if (!view.length) return "";
  return `${corner}${checks ? checksHtml(tr, labels, xp, secret, loot) : ""}<ol class="docker-party">${view.map((m) => {
    const h = m.health;
    const { shown, more } = rowConditions(m.conditions, compact);
    const conds = shown.map((c) => `<img src="${esc(c.img)}" alt="" ${tip(c.label)}>`).join("")
      + (more.length ? `<small class="docker-pm-more" ${tip(more.map((c) => c.label).join(", "))}>+${more.length}</small>` : "");
    const hp = h?.reveal ? `${h.value}/${h.max}${h.temp ? ` +${h.temp}` : ""}` : "";
    const noted = m.note && (!compact || noteFits({ name: m.name, note: m.note, marks: shown.length + (more.length ? 1 : 0), hp }));
    // What the row has no room for.
    const unsaid = m.note && !noted ? `<br>${esc(m.note)}` : "";
    const state = h && !h.reveal ? ` · ${stateLabel(h.state, tr)}` : "";
    const name = `${m.name}${m.onScene ? "" : ` (${tr(m.away || "NotOnScene")})`}${state}`;
    const hint = rowHint({ own: m.own, sheet: m.owner }, tr);
    const title = rowTitle(name, hint, m.stats
      ? `<b>${esc(name)}</b><br>${[[tr("AC"), m.stats.ac, false], [tr("Perc"), m.stats.perception], [tr("Stealth"), m.stats.stealth], [tr("Will"), m.stats.will]].filter(([, v]) => v !== null && v !== undefined).map(([l, v, s = true]) => `${esc(l)} ${s ? signed(v) : v}`).join(" · ")}${unsaid}`
      : `${esc(name)}${unsaid}`);
    const note = conds || noted ? `<span class="docker-pm-note">${conds}${noted ? `<small>${esc(m.note)}</small>` : ""}</span>` : "";
    return `<li class="docker-pm ${compact ? "docker-pm-compact" : ""} ${m.active ? "docker-pm-active" : ""} ${m.onScene ? "" : "docker-pm-away"}" data-actor="${esc(m.id)}" ${title}>
      ${face(m.img, ringOf(h))}<span class="docker-pm-who"><b${m.name.length > SHORT_NAME ? "" : ' class="docker-pm-short"'}>${esc(m.name)}</b>${note}</span>${h?.reveal ? `<b class="docker-pm-hp docker-tone-text-${h.tone}">${h.value}/${h.max}${h.temp ? ` <span class="docker-temp">+${h.temp}</span>` : ""}</b>` : ""}</li>`;
  }).join("")}</ol>`;
}

const gmTools = () => Boolean(game.user?.isGM) && setting("partyChecksEnabled") && setting("partyChecksShow");

/** Every check a party member has: Perception, saves, skills and lores, for the "other check" menu. */
function checkMenu(root, anchor) {
  openMenu(anchor, {
    title: t("OtherCheck"),
    items: checkChoices(partyMembers()),
    cls: "docker-menu-grid",
    onPick: (slug) => roll(root, slug),
  });
}

/** A DC by level: the steps redraw the list, a level goes to `fill`, for a box where it can still be changed. */
export function dcMenu(anchor, fill) {
  const state = {
    party: partyLevel(game.actors?.party, partyMembers()),
    step: "normal",
    pwol: Boolean(game.pf2e?.settings?.variants?.pwol?.enabled),
    names: Object.fromEntries(Object.entries(CONFIG.PF2E?.dcAdjustments ?? {}).map(([slug, label]) => [slug, game.i18n.localize(label)])),
  };
  openMenu(anchor, {
    title: t("LevelDC"),
    cls: "docker-dc-menu",
    body: () => dcMenuHtml(state, t),
    stays: (value) => value.startsWith("step:"),
    onPick: (value) => {
      const [kind, pick] = value.split(":");
      if (kind === "step") state.step = pick;
      else fill(levelDC(Number(pick), state));
    },
  });
}

/** The hero point popup: each member's points to set, one to or from everyone, then Give. */
const heroAward = (anchor) => openHeroAward(anchor, partyMembers(), { tr: t, points: storyPoints, write: setHeroPoints });

/** A secret roll for everyone, or, with the eye open, a prompt in the chat that each player rolls from. */
function roll(root, slug) {
  const dc = Number(root.querySelector(".docker-pc-dc")?.value) || null;
  if (!setting("partyChecksSecret")) return promptPartyCheck(partyMembers(), slug, { dc });
  return rollPartyCheck(partyMembers(), slug, { dc });
}

/**
 * Alt+click on the post-to-chat icon of an inline check (`@Check[perception|dc:22]`, in a journal, a sheet or the
 * chat) rolls it for the whole party instead: the GM's secret party check card, against the link's DC. Caught before
 * PF2e's own listener sees the click.
 */
export function registerPartyInlineChecks() {
  document.addEventListener("click", (event) => {
    if (!event.altKey || !game.user?.isGM) return;
    const repost = event.target.closest?.("i[data-pf2-repost]");
    const link = repost?.closest("a[data-pf2-check], span[data-pf2-check]");
    const check = link ? inlineCheck(link.dataset) : null;
    const members = check ? partyMembers() : [];
    if (!members.some((actor) => statisticFor(actor, check.slug))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void rollPartyCheck(members, check.slug, { dc: check.dc });
  }, { capture: true });
}

/** A click in a GM strip, in the frames or the empty dock: true when the strip took it. */
export function stripClick(event) {
  const root = event.target.closest?.(".docker-pc");
  if (!root) return false;
  const check = event.target.closest("[data-check]");
  if (check) void roll(root, check.dataset.check);
  else if (event.target.closest("[data-check-mode]")) void game.settings.set(MODULE_ID, "partyChecksSecret", !setting("partyChecksSecret"));
  else if (event.target.closest("[data-party-hero]")) heroAward(event.target.closest("[data-party-hero]"));
  // The system's own rest, which asks first.
  else if (event.target.closest("[data-party-rest]")) void game.pf2e?.actions?.restForTheNight?.({ actors: partyMembers() });
  else if (event.target.closest("[data-party-break]")) void callBreak();
  else if (event.target.closest("[data-party-explore]")) openExploring(event.target.closest("[data-party-explore]"));
  else if (event.target.closest("[data-party-loot]")) void openLoot();
  else if (event.target.closest("[data-xp-award-open]")) void openXpAward(event.target.closest("[data-xp-award-open]"), partyMembers(), { mode: setting("partyXpMode"), tr: t });
  else if (event.target.closest("[data-dc-menu]")) dcMenu(event.target.closest("[data-dc-menu]"), (dc) => {
    const box = root.querySelector(".docker-pc-dc");
    if (box) box.value = dc;
  });
  else if (event.target.closest("[data-check-menu]")) checkMenu(root, event.target.closest("[data-check-menu]"));
  else return false;
  return true;
}

/** Right-click on the hero point button opens its popup too (it used to take one back): true when it was that. */
export function stripContext(event) {
  const button = event.target.closest?.(".docker-pc [data-party-hero]");
  if (!button) return false;
  event.preventDefault();
  heroAward(button);
  return true;
}

/** Whether the GM's empty dock shows the party (and the strip, when the GM has it): then the frames step aside. */
export const partyInDock = () => Boolean(game.user?.isGM) && setting("dockShow") && Boolean(Dock.instance?.rendered) && !Dock.instance?.actor && partyMembers().length > 0;

/** The strip for the GM's empty dock; "" for anyone else. */
// The dock has room for the word in full.
export const dockStripHtml = () => (gmTools() ? checksHtml(t, { perception: t("Perception"), stealth: t("Stealth") }, setting("partyXpMode"), setting("partyChecksSecret"), lootStripButton()) : "");

const lockKey = `${MODULE_ID}.locked.party`;

/** Whether this browser keeps the frames where they are. */
function readLock() {
  try {
    return localStorage.getItem(lockKey) === "1";
  } catch {
    return false;
  }
}

export class Party extends Overlay {
  static SHOW = "partyShow";

  static RESIZABLE = true;

  // Put low on the screen, it grows upward and reads from the bottom.
  static GROWS = true;

  // Any part of it moves it, but the DC box and the lock; a click that slips less than a few pixels stays a click.
  grabs = (target) => !target.closest("input, [data-party-lock], .docker-scale-grip");

  locked = () => readLock();

  static DEFAULT_OPTIONS = { id: `${MODULE_ID}-party` };

  /** The one on screen, for the dock to ask for a redraw. */
  static instance = null;

  build() {
    const active = game.combat?.started ? game.combat.combatant?.actor : null;
    const gm = gmTools();
    // The GM's empty dock shows the party and the strip then; the frames step aside.
    if (partyInDock()) return "";
    const checks = gm;
    const labels = { perception: t("Perception"), stealth: t("Stealth") };
    const ribbonUp = setting("ribbonEnabled") && setting("ribbonShow") && Boolean(game.combat?.started);
    const docked = Dock.instance?.actor ?? null;
    // Players have one creature in the dock; the GM's changes with every click, and the frames would jump about.
    const skip = docked && !game.user?.isGM && setting("dockShow") && setting("hideDuplicates") ? docked : null;
    const html = partyHtml(partyView(partyMembers(), { activeActor: active, gm, skip, from: tokenFor(docked), fighting: Boolean(game.combat?.started) }), t, { checks, labels, compact: setting("partyCompact"), hidden: setting("partyHideInCombat") && ribbonUp, xp: setting("partyXpMode"), secret: setting("partyChecksSecret"), lock: readLock(), loot: checks ? lootStripButton() : "" });
    this.element?.classList.toggle("docker-locked", readLock());
    return html;
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.keys = attachKeyboard(this.element);
    this.keys.mark();
    this.rows = attachRows(this.element, (row) => {
      const actor = game.actors.get(row.dataset.actor);
      return actor ? { token: tokenFor(actor), actor } : null;
    });
    this.element.addEventListener("click", stripClick);
    this.element.addEventListener("click", (event) => {
      if (!event.target.closest?.("[data-party-lock]")) return;
      try {
        if (readLock()) localStorage.removeItem(lockKey);
        else localStorage.setItem(lockKey, "1");
      } catch {
        // storage unavailable: no lock
      }
      this.scheduleRefresh();
    });
    this.element.addEventListener("contextmenu", stripContext);
    // The DC box keeps its keys to itself (Foundry would otherwise read digits as hotbar keys).
    this.element.addEventListener("keydown", (event) => {
      if (event.target.matches?.(".docker-pc-dc")) event.stopPropagation();
    });
  }

  /**
   * With "beside the dock" on and the dock on screen, the frames hang off its left edge (or sit on it, in the corner),
   * at its size, and can't be dragged; otherwise back to their own spot and size.
   */
  pin() {
    if (!this.rendered || !this.element) return;
    const dock = document.getElementById(`${MODULE_ID}-dock`);
    const area = setting("partyBesideDock") && dock && !dock.hidden ? dockArea(dock) : null;
    const style = this.element.style;
    if (!area) {
      if (!this.pinned) return;
      this.pinned = false;
      this.element.classList.remove("docker-beside-dock");
      this.size?.reapply();
      this.spot?.reapply();
      return;
    }
    this.pinned = true;
    this.element.classList.add("docker-beside-dock", "docker-from-bottom");
    const scale = Number(setting("dockScale")) || 1;
    for (const property of ["zoom", "--docker-zoom"]) style.setProperty(property, String(scale));
    const parts = [...this.element.children].map((part) => part.getBoundingClientRect()).filter((box) => box.width);
    const { width, height } = parts.length ? spanOf(parts) : this.element.getBoundingClientRect();
    const minLeft = parseFloat(document.body.style.getPropertyValue("--docker-left")) || 0;
    const sidebar = document.getElementById("sidebar")?.getBoundingClientRect();
    const maxRight = (sidebar?.left || window.innerWidth) - 8;
    const spot = besideDock(area, { width, height }, { width: window.innerWidth, height: window.innerHeight }, minLeft, maxRight);
    Object.assign(style, { left: `${spot.x / scale}px`, bottom: `${spot.b / scale}px`, right: "auto", top: "auto", transform: "none" });
  }

  /** The DC typed in survives the frames redrawing (an HP change re-renders them). */
  replace(result, content) {
    const old = content.querySelector?.(".docker-pc-dc");
    const dc = old?.value ?? "";
    const typing = Boolean(old) && old === document.activeElement;
    super.replace(result, content);
    const box = content.querySelector?.(".docker-pc-dc");
    if (box && dc) box.value = dc;
    if (typing) box?.focus({ preventScroll: true });
    // Another width: back off the dock's edge by as much.
    if (this.pinned || setting("partyBesideDock")) requestAnimationFrame(() => this.pin());
  }
}

export function registerParty() {
  const party = new Party();
  Party.instance = party;
  const refresh = () => party.scheduleRefresh();
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateCombat", "deleteCombat", "createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, refresh);
  Hooks.on("updateToken", (doc) => {
    if (game.combat?.started) void Promise.resolve(doc.object?.movementAnimationPromise).finally(refresh);
  });
  // The dock follows the selected token a moment later; the frames leave out who it shows.
  Hooks.on("controlToken", () => setTimeout(refresh, 0));
  // A fight over: the GM who asked for it gets the award, filled with what the encounter was worth.
  Hooks.on("deleteCombat", (combat) => {
    const amount = awardOnCombatEnd({ wanted: setting("partyXpOnCombatEnd"), gm: Boolean(game.user?.isGM), mode: setting("partyXpMode"), started: Boolean(combat?.started), encounterXp: encounterRating(combat)?.xp });
    if (amount === null) return;
    // Once the frames have been drawn again without the fight.
    setTimeout(() => void openXpAward(document.querySelector(".docker-pc [data-xp-award-open]"), partyMembers(), { mode: "xp", tr: t, amount, encounter: encounterRating(combat)?.xp ?? null }), 400);
  });
  // Pinned to the dock: follow it wherever it goes, once the page has settled.
  let frame = null;
  const pin = () => {
    frame ??= requestAnimationFrame(() => {
      frame = null;
      party.pin();
    });
  };
  Hooks.on(`${MODULE_ID}.layout`, pin);
  window.addEventListener("resize", pin);
  void party.render({ force: true });
  return party;
}
