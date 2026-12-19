// The creature card: should I target this? Distance, what helps, its defenses, and the few things to do with it.
// Tokens, the initiative tracker and the party frames all open this one card. It follows its token, keeps itself
// up to date, and closes with Escape, a click elsewhere or a second click on the same creature.
import { DOCK_TYPES, I18N, MODULE_ID } from "../constants.js";
import { combaterRecallOffer, combaterShowsIntel, onCombaterChange, showCombaterIntel } from "../foundry/combater.js";
import { namesakeNumbers, ringOf, tokensSetNames } from "../foundry/creature.js";
import { applyHp } from "../foundry/gm.js";
import { encounterEntry, targetFacts } from "../foundry/moment.js";
import { recallKnowledge, rollRecoveryAndApply } from "../foundry/use.js";
import { coverFrom, onVisionerChange } from "../foundry/visioner.js";
import { setting } from "../settings.js";
import { dockArea } from "./dock-place.js";
import { esc, tip } from "./dock-view.js";
import { attachKeyboard, focusKey, usingKeyboard } from "./keys.js";
import { focusToken, panTo, seenBy, tokenFor } from "./overlay.js";
import { badgeRects, cardOn, cardPosition, healthText, hitOn, t, targetView, tokenRect } from "./target-card.js";

const SAVES = ["fortitude", "reflex", "will"];
const INTEL_SHOWN = ["weaknesses", "resistances", "immunities", "saves", "perception", "senses"];
const CLICK_SLOP = 5;
const REFRESH_DELAY = 60;
const signed = (n) => (Number(n) >= 0 ? `+${n}` : String(n));

/** Save modifiers learned in Combater's Intel ("Reflex DC 22"); vaguer entries are left as text. */
function learnedSaves(facts) {
  const entry = facts.find((f) => f.id === "saves");
  const mods = {};
  const rest = (entry?.values ?? []).filter((value) => {
    const [, name, dc] = String(value).match(/^(\S+) DC (\d+)$/i) ?? [];
    const slug = name && SAVES.find((s) => s === name.toLowerCase());
    if (slug) mods[slug] = Number(dc) - 10;
    return !slug;
  });
  return { mods, facts: facts.flatMap((f) => (f !== entry ? [f] : rest.length ? [{ ...f, values: rest }] : [])) };
}

/**
 * What the card shows. The caller says what can be done: `recall` (`recallBlocked`: why not any more), `intel` (open
 * what the party learned, once something is), `treat`, `firstAid`, `recover` (its recovery
 * check), `adjust`, `target` (and whether it is `aimed` at), `select`, and for the GM `tools` ({ hidden, defeated,
 * nameShown }) while it is in an encounter. `number` tells creatures of the same name apart.
 */
export function cardView(token, { user, from = null, shared = false, hit = null, cover = null, recall = false, recallBlocked = "", intel: canOpenIntel = false, treat = false, firstAid = false, recover = false, adjust = false, target = false, aimed = false, select = false, ping = false, tools = null, number = null } = {}) {
  const v = targetView(token, { user, from });
  if (!v) return null;
  const { actor } = token;
  const known = v.known || (shared && v.player);
  const facts = targetFacts(token.offScene ? null : from, token, { known }) ?? {};
  const { mods, facts: intel } = learnedSaves(v.intel?.facts ?? []);
  const saves = SAVES.map((slug) => ({ slug, mod: known ? actor.saves?.[slug]?.mod : mods[slug] })).map((s) => ({ ...s, mod: Number.isFinite(s.mod) ? s.mod : null }));
  const all = saves.every((s) => s.mod !== null);
  const low = all ? Math.min(...saves.map((s) => s.mod)) : null;
  const marked = !actor.hasPlayerOwner && all && saves.some((s) => s.mod !== low);
  const dying = dyingOf(actor, v.conditions);
  return {
    ...v,
    number,
    dying,
    conditions: v.conditions.filter((c) => c.slug !== "dying"),
    // Someone dying is unconscious, so always off-guard.
    offGuard: facts.offGuard && from !== token && !dying,
    cover,
    hit,
    defenses: known || v.player ? { ac: facts.ac ?? null, saves: saves.map((s) => ({ ...s, low: marked && s.mod === low })), perception: known ? actor.perception?.mod ?? null : null } : null,
    recallDC: user?.isGM && !actor.hasPlayerOwner ? actor.identificationDCs?.standard?.dc ?? null : null,
    intel,
    recall: recall && v.player,
    recallBlocked,
    // Combater's Intel window: everything learned, strikes and actions too, not only what fits on the card.
    intelOpen: canOpenIntel && Boolean(v.intel?.facts?.length),
    treat, firstAid, recover, adjust, target, aimed, select, ping, tools,
  };
}

/** How close to death: { label ("Dying 3"), max, dc } of the recovery check. Null when it isn't dying. */
function dyingOf(actor, conditions) {
  const condition = conditions.find((c) => c.slug === "dying");
  if (!condition) return null;
  const { max, recoveryDC } = actor.system?.attributes?.dying ?? {};
  return { label: condition.label, max: max ?? null, dc: Number.isFinite(recoveryDC) ? recoveryDC + (condition.value ?? 0) : null };
}

const dyingLine = (d, tr) => (d ? `<div class="docker-tc-dying"><b>${esc(d.label)}</b>${d.max ? `<span>${esc(tr("DiesAt", { value: d.max }))}</span>` : ""}${d.dc ? `<span>${esc(tr("RecoveryDC", { dc: d.dc }))}</span>` : ""}</div>` : "");

function youLine(v, tr) {
  const bits = [
    v.distance ? `<b>${esc(v.distance)}</b>` : "",
    v.offGuard ? `<span class="docker-good">${esc(tr("OffGuard"))}</span>` : "",
    v.cover ? `<span class="docker-tc-warn">${esc(tr(`Cover.${v.cover}`))}</span>` : "",
    v.hit ? `<span ${tip(v.hit.label)}>${esc(tr("Hits"))} <b>${esc(v.hit.need)}</b></span>` : "",
    v.recallDC ? `<span ${tip(tr("RecallDC"))}><i class="fa-solid fa-brain"></i> <b>${v.recallDC}</b></span>` : "",
    // Off-guard is said once, whether it comes from the condition or from flanking.
    ...v.conditions.filter((c) => !(v.offGuard && c.slug === "off-guard")).map((c) => `<span class="docker-tc-cond">${c.img ? `<img src="${esc(c.img)}" alt="">` : ""}${esc(c.label)}</span>`),
  ].join("");
  return bits && `<div class="docker-tc-you">${bits}</div>`;
}

function defenseLine(v, tr) {
  const d = v.defenses;
  if (!d) return "";
  const cell = (label, value, low = false) => `<span${low ? ` class="docker-tc-low" ${tip(tr("LowestSave"))}` : value === null ? ` ${tip(tr("NotLearned"))}` : ""}>${esc(label)}<b>${value === null ? "?" : value}</b></span>`;
  return `<div class="docker-tc-defs">${cell(tr("AC"), d.ac)}${d.saves.map((s) => cell(tr(`Save.${s.slug}`), s.mod === null ? null : signed(s.mod), s.low)).join("")}${d.perception === null ? "" : cell(tr("Perception"), signed(d.perception))}</div>`;
}

function intelLine(facts) {
  const shown = (facts ?? []).filter((f) => INTEL_SHOWN.includes(f.id)).sort((a, b) => INTEL_SHOWN.indexOf(a.id) - INTEL_SHOWN.indexOf(b.id));
  return shown.length ? `<div class="docker-tc-intel"><i class="fa-solid fa-brain"></i>${shown.map((f) => `<span class="docker-intel-${esc(f.id)}">${esc(f.label)} <b>${f.values.map(esc).join(", ")}</b></span>`).join("")}</div>` : "";
}

function buttons(v, tr) {
  const text = (id, icon, key, on = false, main = false, off = "") => `<button type="button" class="${on ? "docker-on" : ""}${main ? "docker-tc-main" : ""}" data-card="${id}"${off ? ` disabled ${tip(off)}` : ""}><i class="fa-solid fa-${icon}"></i>${esc(tr(key))}</button>`;
  const icon = (id, name, key, on = false) => `<button type="button" class="docker-tc-icon${on ? " docker-on" : ""}" data-card="${id}" ${tip(tr(key))} aria-label="${esc(tr(key))}"><i class="fa-solid fa-${name}"></i></button>`;
  const x = v.tools;
  const aid = [v.firstAid ? text("firstAid", "kit-medical", "FirstAid", false, true) : "", v.recover ? text("recover", "heart-pulse", "Recover", false, true) : ""].join("");
  const row = [
    v.target ? (aid ? icon : text)("target", "crosshairs", v.aimed ? "Targeted" : "Aim", v.aimed) : "",
    v.recall ? text("recall", "brain", "Recall", false, false, v.recallBlocked) : "",
    v.intelOpen ? icon("intel", "book-open", "Intel") : "",
    v.treat ? text("treat", "kit-medical", "Treat") : "",
    v.select ? icon("select", "arrow-pointer", "Select") : "",
    v.ping ? icon("ping", "signal-stream", "Ping") : "",
    x ? `<span class="docker-tc-tools">${icon("toggleHidden", x.hidden ? "eye-slash" : "eye", x.hidden ? "Reveal" : "Hide", x.hidden)}${icon("toggleDefeated", "skull", x.defeated ? "Undefeated" : "Defeated", x.defeated)}${x.nameShown === null || x.nameShown === undefined ? "" : icon("toggleName", "signature", x.nameShown ? "HideName" : "RevealName", x.nameShown)}</span>` : "",
  ].join("");
  const adjust = v.adjust ? `<div class="docker-tc-adjust"><input type="number" min="0" placeholder="0" aria-label="${esc(tr("Amount"))}"><button type="button" data-card="damage">${esc(tr("Damage"))}</button><button type="button" data-card="heal">${esc(tr("Heal"))}</button></div>` : "";
  return `${aid ? `<div class="docker-tc-acts">${aid}</div>` : ""}${row ? `<div class="docker-tc-acts">${row}</div>` : ""}${adjust}`;
}

export function cardHtml(v, tr = t) {
  if (!v) return "";
  // Only for who may know the numbers: a state drawn as a bar looks like an amount. Nothing is left of a dying creature's.
  const ring = v.health?.reveal && !v.dying ? ringOf(v.health) : null;
  const level = Number.isFinite(v.level) ? ` <small>${esc(tr("Level", { level: v.level }))}</small>` : "";
  const hidden = v.tools?.nameShown === false ? `<i class="fa-solid fa-signature-slash" ${tip(tr("NameHidden"))}></i> ` : "";
  return `<header><span>${hidden}<b>${esc(v.number ? `${v.name} ${v.number}` : v.name)}</b>${level}</span>${healthText(v.health, tr)}${ring ? `<i class="docker-tc-bar docker-tone-${ring.tone}" style="--ratio:${(ring.ratio * 100).toFixed(0)}%"></i>` : ""}</header>${dyingLine(v.dying, tr)}${youLine(v, tr)}${defenseLine(v, tr)}${intelLine(v.intel)}${buttons(v, tr)}`;
}

/** Where the card goes when a button opened it: above the button, its right edges level, or under it at the top of the screen. */
export function cardAbove(button, card, view) {
  const gap = 8;
  const above = button.top - card.height - gap;
  return { left: Math.max(gap, Math.min(view.width - card.width - gap, button.right - card.width)), top: above >= gap ? above : button.bottom + gap };
}

/** The token a click on the map opens the card for, or null: a drag, another tool, or a creature the dock shows. */
export function clickedToken(token, { button = 0, moved = 0, tool = "select", shift = false } = {}, { dock = false } = {}) {
  if (!token?.actor || button !== 0 || moved > CLICK_SLOP || tool !== "select" || shift) return null;
  // A click selects these for the dock, which then shows more than the card would.
  return dock && token.actor.isOwner && DOCK_TYPES.includes(token.actor.type) ? null : token;
}

let current = null;

/** Opens the card, if it is on. `creature`: { token, actor, combatant }; `anchor`: where it goes without a token. */
export const openCard = (creature, anchor = null) => current?.open(creature, anchor) ?? false;

/** The dock's target: opens its card above `button`, or closes it. */
export function toggleCard(token, button) {
  if (current?.shows(token)) current.close();
  else current?.open({ token }, button, { above: true });
}

/** A creature's card above `button` (a party member in the GM's empty dock), or closed if it shows already. */
export function toggleCreatureCard(creature, button) {
  const actor = creature.token?.actor ?? creature.actor;
  if (current?.element && current.creature?.actor === actor) current.close();
  else current?.open(creature, button, { above: true });
}

/** Says so, as Foundry's own tracker does, when this user can't see the token. */
function unseen(token) {
  if (!token || seenBy(token)) return false;
  ui.notifications.warn("COMBATANT.WarnNonVisibleToken", { localize: true });
  return true;
}

/** Targets a creature from the tracker or the party frames, or stops targeting it; Shift keeps the other targets. */
export function aimAt(token, { shiftKey = false } = {}) {
  if (token && !unseen(token)) token.setTarget(!token.isTargeted, { releaseOthers: !shiftKey });
}

/**
 * A click on a creature in the tracker or the party frames: shows where it is and opens its card. A player's own
 * creature is selected instead, for the dock to show.
 */
export function pickCreature({ token = null, actor = token?.actor, combatant = null }, anchor) {
  if (unseen(token)) return;
  const own = !game.user.isGM && actor?.isOwner;
  if (!own && openCard({ token, actor, combatant }, anchor)) {
    if (token) void panTo(token);
    return;
  }
  // A player's own creature goes to the dock, token or not (selecting can fail with another tool in use).
  const dock = own && setting("dockShow") ? current?.getDock() : null;
  if (dock) {
    dock.show(actor);
    if (token) void panTo(token);
  } else if (token) void focusToken(token);
  else if (own) ui.notifications.info(game.i18n.format(`${I18N}.Warn.NotHere`, { name: actor.name }));
}

export const isCardOpen = (token) => current?.shows(token) ?? false;

export function registerCreatureCard({ getActor, getDock = () => null, onOpen = () => {} }) {
  const card = new CreatureCard({ getActor, getDock, onOpen });
  current = card;
  return card;
}

class CreatureCard {
  constructor({ getActor, getDock, onOpen }) {
    this.getActor = getActor;
    this.onOpen = onOpen;
    this.getDock = getDock;
    this.creature = null;
    this.element = null;
    this.anchor = null;
    this.timer = null;
    // The creature whose card the click under way just closed.
    this.closed = null;
    this.listen();
  }

  shows(token) {
    return Boolean(this.element) && this.creature?.token === token;
  }

  open(creature, anchor = null, { above = false } = {}) {
    if (!cardOn()) return false;
    const actor = creature.token?.actor ?? creature.actor;
    if (!actor) return false;
    const again = this.closed === actor;
    this.close();
    this.closed = null;
    if (again) return true;
    this.creature = { ...creature, actor };
    this.anchor = anchor?.getBoundingClientRect?.() ?? null;
    this.above = above;
    // Opened by keyboard, the card takes the focus, and gives it back to the row when it closes.
    this.back = anchor && usingKeyboard() ? { list: anchor.closest(".docker-overlay"), key: focusKey(anchor) } : null;
    this.onOpen();
    this.draw();
    return true;
  }

  close() {
    clearTimeout(this.timer);
    const focused = Boolean(this.element?.contains(document.activeElement));
    this.element?.remove();
    this.element = null;
    this.creature = null;
    if (focused && this.back?.key) this.back.list?.querySelector(this.back.key)?.focus();
    this.back = null;
  }

  /** The token, or a stand-in for a creature that has none here. */
  get token() {
    const { token, actor, combatant } = this.creature;
    if (token && !token.destroyed) return token;
    return { actor, offScene: true, name: combatant?.name ?? actor.name, document: combatant?.token ?? { playersCanSeeName: true } };
  }

  draw() {
    if (!this.creature) return;
    const { token } = this;
    const { user } = game;
    const { actor } = token;
    const here = !token.offScene;
    if (here && !token.visible) {
      this.close();
      return;
    }
    const own = this.getActor();
    const from = tokenFor(own);
    const combatant = this.creature.combatant ?? encounterEntry(actor);
    const ally = actor !== own && (actor.hasPlayerOwner || actor.alliance === "party");
    const canAct = Boolean(this.getDock()?.actor);
    const gm = user.isGM && setting("encounterInfoEnabled") && setting("encounterInfoShow");
    const hp = actor.system?.attributes?.hp;
    const dying = Boolean(actor.hasCondition?.("dying"));
    const offer = here && own ? combaterRecallOffer(own, token) : null;
    const view = cardView(token, {
      user, from,
      shared: setting("rollNeededShared"),
      hit: here ? hitOn(from, token, { user }) : null,
      cover: here ? coverFrom(from, token) : null,
      // Your character recalls whether or not the dock shows it; there is always more to learn.
      recall: here && Boolean(own),
      recallBlocked: offer?.blocked ? offer.hint : "",
      intel: here && combaterShowsIntel(),
      firstAid: canAct && here && ally && dying && Boolean(own?.skills?.medicine),
      recover: dying && actor.isOwner && typeof actor.rollRecovery === "function",
      number: combatant ? namesakeNumbers(game.combat, user, { tokenNames: tokensSetNames() }).get(combatant.id) ?? null : null,
      treat: canAct && here && ally && !dying && !game.combat?.started && own?.skills?.medicine?.rank > 0 && hp?.value < hp?.max,
      adjust: here && actor.isOwner && Boolean(hp?.max),
      target: here && token !== from,
      aimed: user.targets.has(token),
      select: here && actor.isOwner && !token.controlled,
      ping: here && Boolean(combatant),
      tools: gm && combatant ? { hidden: Boolean(combatant.hidden), defeated: Boolean(combatant.isDefeated ?? combatant.defeated), nameShown: actor.hasPlayerOwner || !game.pf2e?.settings?.tokens?.nameVisibility ? null : combatant.playersCanSeeName !== false } : null,
    });
    // A redraw while an amount is typed keeps it.
    const old = this.element?.querySelector("input");
    const typed = old ? { value: old.value, focused: old === document.activeElement } : null;
    const held = this.element && this.keys?.held();
    const opening = !this.element;
    if (opening) {
      this.element = document.createElement("aside");
      this.element.className = `${MODULE_ID} docker-target`;
      this.element.addEventListener("click", (event) => void this.act(event));
      this.element.addEventListener("keydown", (event) => this.key(event));
      this.keys = attachKeyboard(this.element);
      document.body.append(this.element);
    }
    this.element.innerHTML = cardHtml(view, (key, data) => t(key, data));
    const input = typed && this.element.querySelector("input");
    if (input) {
      input.value = typed.value;
      if (typed.focused) input.focus();
    }
    this.place();
    if (held) this.keys.restore(held);
    else if (opening && this.back) this.element.querySelector("button")?.focus();
  }

  place() {
    if (!this.element) return;
    const { token } = this;
    if (this.above && this.anchor) {
      const { left, top } = cardAbove(this.anchor, this.element.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
      this.element.style.left = `${left}px`;
      this.element.style.top = `${top}px`;
      return;
    }
    const at = token.offScene ? this.anchor && { left: this.anchor.left, right: this.anchor.right, top: this.anchor.bottom + 8 } : tokenRect(token);
    const dockElement = this.getDock()?.element;
    const dock = dockElement && dockArea(dockElement);
    // Above the dock, as long as the dock is at the bottom.
    const height = dock?.height && dock.top > window.innerHeight / 2 ? dock.top : window.innerHeight;
    const { left, top } = cardPosition(at || { left: 80, right: 80, top: 80 }, this.element.getBoundingClientRect(), { width: window.innerWidth, height }, token.offScene ? [] : badgeRects());
    this.element.style.left = `${left}px`;
    this.element.style.top = `${top}px`;
  }

  refresh() {
    if (!this.element) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.draw(), REFRESH_DELAY);
  }

  key(event) {
    if (!event.target.matches("input")) return;
    // Foundry would otherwise read the digits as hotbar keys.
    if (event.key !== "Escape") event.stopPropagation();
    if (event.key === "Enter") void this.adjust(event.shiftKey ? -1 : 1);
  }

  async adjust(sign) {
    const input = this.element?.querySelector("input");
    const amount = Math.abs(Math.trunc(Number(input?.value)));
    if (!amount) return;
    input.value = "";
    await applyHp([this.token], amount * sign, "");
  }

  async act(event) {
    const button = event.target.closest("[data-card]");
    if (!button || !this.creature) return;
    const { token } = this;
    const combatant = this.creature.combatant ?? encounterEntry(token.actor);
    const aim = () => token.setTarget(true, { releaseOthers: true });
    const use = (slug, data = {}) => this.getDock()?.runAction("basicAction", { slug, ...data }, event, button);
    switch (button.dataset.card) {
      case "target": token.setTarget(!token.isTargeted, { releaseOthers: !event.shiftKey }); break;
      // Aimed first, so the roll and the GM know who it is about.
      case "recall":
        aim();
        if (this.getDock()?.actor) use("recall-knowledge");
        else await recallKnowledge(this.getActor());
        break;
      case "intel": this.close(); await showCombaterIntel(token); return;
      case "treat": aim(); use("treat-wounds", { statistic: "medicine" }); break;
      case "firstAid": aim(); use("administer-first-aid", { statistic: "medicine", variant: "stabilize" }); break;
      case "recover": await rollRecoveryAndApply(token.actor, event); break;
      case "select": this.close(); await focusToken(token); return;
      case "ping": void canvas.ping(token.center); break;
      case "damage": await this.adjust(1); break;
      case "heal": await this.adjust(-1); break;
      case "toggleHidden": await combatant?.update({ hidden: !combatant.hidden }); break;
      case "toggleDefeated": await (combatant?.toggleDefeated ? combatant.toggleDefeated() : combatant?.update({ defeated: !combatant.defeated })); break;
      case "toggleName": await combatant?.toggleNameVisibility?.(); break;
      default: return;
    }
    this.refresh();
  }

  listen() {
    let press = null;
    document.addEventListener("pointerdown", (event) => {
      const inside = this.element?.contains(event.target);
      this.closed = null;
      const onMap = event.target?.id === "board";
      press = onMap ? { x: event.clientX, y: event.clientY, token: canvas.tokens?.hover ?? null } : null;
      if (!this.element || inside || event.button !== 0) return;
      // Using the dock or a menu it opened doesn't put the card away.
      if (event.target.closest?.(`#${MODULE_ID}-dock, .docker-menu, .docker-detail`)) return;
      const { actor } = this.creature;
      this.close();
      this.closed = actor;
    }, { capture: true });
    document.addEventListener("pointerup", (event) => {
      if (!press) return;
      const { x, y, token } = press;
      press = null;
      const found = clickedToken(token, { button: event.button, moved: Math.hypot(event.clientX - x, event.clientY - y), tool: canvas.tokens?.active ? game.activeTool ?? "select" : "none", shift: event.shiftKey }, { dock: Boolean(this.getDock()) && setting("dockShow") });
      if (found) this.open({ token: found });
    }, { capture: true });
    document.addEventListener("dblclick", (event) => {
      if (!this.element?.contains(event.target)) this.close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.element || document.querySelector(".docker-menu")) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }, { capture: true });

    const refresh = () => this.refresh();
    for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant", "controlToken"]) Hooks.on(hook, refresh);
    Hooks.on("targetToken", (user) => {
      if (user === game.user) refresh();
    });
    Hooks.on("updateToken", (doc) => {
      if (this.element) void Promise.resolve(doc.object?.movementAnimationPromise).finally(refresh);
    });
    Hooks.on("canvasPan", () => this.place());
    Hooks.on("canvasTearDown", () => this.close());
    Hooks.on("deleteToken", (doc) => {
      if (this.creature?.token?.document === doc) this.close();
    });
    onCombaterChange(refresh);
    onVisionerChange(refresh);
  }
}
