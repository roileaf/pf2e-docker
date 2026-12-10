// Pure HTML for the dock. Takes the data from dockData() and the UI state; no Foundry calls,
// except an optional translate function so tests can run without a game.
//
// The bar never moves: ten slots in the middle, the creature left of it, what the moment adds right of it.
// Above it the turn (actions, plan, target, and the conditions and effects at its right), then a strip of tab icons
// and End turn. An open drawer floats above the whole dock, apart from it. Folded, only the turn is left.
import { isNextStep, railOf, slotFace, spellFace } from "../domain/bar.js";
import { signed } from "../foundry/actor-data.js";
import { EDGES } from "./dock-place.js";

// From what a turn needs most to what is mainly for outside a fight, then the user's own macros.
export const TABS = Object.freeze(["strikes", "actions", "spells", "inventory", "skills", "exploration", "macros"]);
const RING = 2 * Math.PI * 54; // a full ring on a 54px radius

/** The Font Awesome icon for each tab in the strip along the dock's top edge. */
export const TAB_ICONS = Object.freeze({
  strikes: "khanda", actions: "bolt", spells: "hat-wizard", inventory: "flask", skills: "dice-d20", exploration: "compass", macros: "code",
});

/** The Font Awesome icon for each defense and each way to move. */
export const STAT_ICONS = Object.freeze({
  ac: "shield", fortitude: "dumbbell", reflex: "wind", will: "fire", perception: "binoculars",
  walk: "person-walking", fly: "dove", burrow: "mound", swim: "water", climb: "mountain",
});

/**
 * Whether the side panel shows. Reactions only matter off your turn: there they stay in view, otherwise they
 * wait behind a toggle. Recovery, initiative and exploring always show while they have something in them.
 */
export function railMode(rail, moment, ui = {}) {
  const count = rail.entries.length;
  if (rail.kind !== "reactions") return { show: count > 0, toggleable: false, count };
  if (!count) return { show: false, toggleable: false, count: 0 };
  if (moment === "wait") return { show: true, toggleable: false, count };
  return { show: Boolean(ui.railOpen), toggleable: true, count };
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// GM-only grade of an NPC statistic against its level (Terrible…Extreme), as a colour and a tooltip.
const mark = (grade, t) => (grade
  ? ` data-scale="${grade.key}" data-tooltip="${esc(`${t(`Scale.${grade.key}`)} · ${signed(grade.ref)}`)}"`
  : "");

export const glyph = (text, extra = "") => (text ? `<span class="action-glyph docker-cost ${extra}">${esc(text)}</span>` : "");
const dataset = (values = {}) => Object.entries(values).map(([k, v]) => ` data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${esc(v)}"`).join("");

/* ---------- pictures ---------- */

// System actions mostly have no picture of their own; these stand in for them, tinted by what they are for.
const ACTION_ICONS = {
  stride: "person-walking", step: "shoe-prints", leap: "person-running", crawl: "worm", stand: "person", "drop-prone": "person-falling",
  fly: "dove", burrow: "mound", mount: "horse", interact: "hand", release: "hand-point-down", sustain: "hourglass-half", dismiss: "ban",
  ready: "stopwatch", delay: "clock-rotate-left", "point-out": "hand-point-right", aid: "handshake-angle", "avert-gaze": "eye-slash",
  "take-cover": "shield-halved", "raise-a-shield": "shield", seek: "eye", "sense-motive": "masks-theater", demoralize: "bullhorn",
  feint: "masks-theater", "create-a-diversion": "hand-sparkles", trip: "person-falling", grapple: "hand-back-fist", shove: "hand",
  disarm: "hand-holding", reposition: "arrows-left-right", escape: "person-running", climb: "mountain", swim: "person-swimming",
  hide: "user-ninja", sneak: "user-ninja", "recall-knowledge": "brain", "tumble-through": "person-running", balance: "scale-balanced",
  "treat-wounds": "kit-medical", "administer-first-aid": "kit-medical", "battle-medicine": "kit-medical", steal: "hand-holding", "command-an-animal": "paw",
};
const TINTS = {
  move: "person-walking shoe-prints person-running worm person person-falling dove mound horse arrows-left-right mountain person-swimming scale-balanced",
  mind: "bullhorn masks-theater hand-sparkles eye eye-slash brain user-ninja paw hand-point-right",
  ward: "shield-halved shield stopwatch clock-rotate-left handshake-angle",
  life: "kit-medical heart-pulse",
};
const tint = (icon) => Object.keys(TINTS).find((key) => TINTS[key].split(" ").includes(icon)) ?? "steel";
const DEFAULT_IMG = /(?:^|\/)(?:icons\/svg\/(?:mystery-man|item-bag)|icons\/sundries\/books\/book-red-exclamation|default-icons\/[^/]+|actions\/(?:OneAction|TwoActions|ThreeActions|FreeAction|Reaction|Passive))\.(?:svg|webp)$/;

const iconTile = (name, extra = "") => `<i class="docker-art docker-card-icon docker-tint-${tint(name)} fa-solid fa-${esc(name)}" ${extra}></i>`;

// Pictures that didn't load this session. The dock redraws often; it must not ask for them every time.
const failed = new Set();

/** Remember that a picture didn't load, and get the icon to show instead. */
export function pictureFailed(src, icon) {
  failed.add(src);
  return iconTile(icon || "bolt");
}

/** An image, or `icon` when the image turned out to be missing. */
const picture = (img, icon, extra = "") => (failed.has(img) ? iconTile(icon, extra) : `<img class="docker-art" src="${esc(img)}" alt="" loading="lazy" data-icon="${esc(icon)}" ${extra}>`);

/** A picture tile: the item's own art, or a tinted icon where there is none. */
function art({ img, icon = null, slug = "" }) {
  const name = icon ?? ACTION_ICONS[slug] ?? "bolt";
  return img && !DEFAULT_IMG.test(img) ? picture(img, name) : iconTile(name);
}

/** A portrait in a ring that shows how hurt it is. */
export function face(src, { ratio = 0, tone = "good", temp = 0 } = {}, extra = "") {
  const arc = (share, cls) => (share > 0 ? `<circle class="docker-ring ${cls}" cx="59" cy="59" r="54" transform="rotate(-90 59 59)" stroke-dasharray="${(RING * Math.min(1, share)).toFixed(1)} 400"/>` : "");
  return `<span class="docker-face"><svg viewBox="0 0 118 118" aria-hidden="true"><circle class="docker-ring-bg" cx="59" cy="59" r="54"/>${arc(ratio, `docker-tone-${tone}`)}${arc(temp, "docker-ring-temp")}</svg><img src="${esc(src)}" alt="" ${extra}></span>`;
}

/* ---------- the creatures one click away, the handle, and the zoom grip ---------- */

function headsRow(data, t) {
  const tabs = (data.heads ?? []).map((h) => `<button type="button" class="docker-head ${h.on ? "docker-on" : ""}" data-action="lookAt" data-uuid="${esc(h.uuid)}" aria-pressed="${h.on}" title="${esc(h.name)}">${face(h.img, h)}<span>${esc(h.name)}</span><b class="docker-tone-text-${h.tone}">${h.hp}</b>${h.now ? `<em>${esc(t("Now"))}</em>` : ""}</button>`).join("");
  return `<div class="docker-heads">${tabs}<span class="docker-grip" title="${esc(t("MoveHint"))}"><i class="fa-solid fa-grip-lines"></i></span><span class="docker-zoom" title="${esc(t("ZoomHint"))}"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></span></div>`;
}

/* ---------- the turn: actions, plan, target ---------- */

function pips(data, t) {
  const e = data.economy;
  // `readOnly`: only the GM may correct PF2e Combater's count.
  if (!e || data.moment === "dying") return "";
  const actions = data.moment === "wait" ? "" : `${Array.from({ length: Math.max(e.budget, 3) }, (_, i) => {
    const state = i >= e.budget ? "docker-lost" : i < e.spent ? "docker-spent" : "";
    return `<a class="docker-act ${state}" data-action="glyph" data-index="${i}">${glyph("1")}</a>`;
  }).join("")}${e.spent > e.budget ? `<a class="docker-over" data-action="glyph" title="${esc(t("OverHint"))}">+${e.spent - e.budget}</a>` : ""}`;
  return `<div class="docker-actions ${e.readOnly ? "docker-readonly" : ""}" title="${esc(t(e.readOnly ? "ActionsCombater" : "ActionsHint"))}">${actions}
      <a class="docker-react ${e.reactionUsed ? "docker-spent" : ""}" data-action="reaction" title="${esc(t("Reaction"))}">${glyph("R")}</a>
    </div>`;
}

/** Which attack comes next. The strikes' bonuses already include its penalty. */
function attackNote(data, t) {
  if (!data.economy || ["wait", "dying"].includes(data.moment)) return "";
  const n = Math.min(2, data.economy.attacks ?? 0);
  return `<span class="docker-map" title="${esc(t("MapHint"))}">${esc(t(`Attack${n + 1}`))}</span>`;
}

function momentText(data, t) {
  // Whose turn it is belongs to the combat tracker; the dock only says so when it can't tell.
  if (data.moment === "wait") return data.acting ? "" : t("Moment.Wait");
  if (data.moment === "init") return t("Moment.Init");
  if (data.moment === "explore") return t("Moment.Explore");
  if (data.moment === "dying") return t("Dying");
  return data.economy || !data.endTurn ? "" : t("Moment.Yours");
}

function dyingPips(life, t) {
  if (!(life?.dying > 0)) return "";
  const dots = Array.from({ length: life.maxDying }, (_, i) => `<i class="docker-dying-pip${i < life.dying ? " docker-on" : ""}"></i>`).join("");
  return `<span class="docker-dying" data-action="condition" data-slug="dying" title="${esc(`${t("Dying")} ${life.dying}/${life.maxDying} · ${t("LifeHint")}`)}">${dots}</span>`;
}

function targetNote(target, t) {
  if (!target) return "";
  return `<div class="docker-aim"><i class="fa-solid fa-crosshairs"></i><b>${esc(target.name)}</b>${target.distance ? `<span>${esc(target.distance)}</span>` : ""}${target.offGuard ? `<span class="docker-good">${esc(t("OffGuard"))}</span>` : ""}${Number.isFinite(target.ac) ? `<span>${esc(t("AC"))} ${target.ac}</span>` : ""}${target.more ? `<span>+${target.more}</span>` : ""}</div>`;
}

/**
 * PF2e Combater's planned turn. A click does what it does in Combater's bar: runs the step, asks for what it
 * still needs, or undoes it once done. `details` (what each step offers) follows a moment after the plan.
 */
function planStrip(steps, details, t) {
  if (!steps?.length) return "";
  const first = steps.find((s) => s.status !== "done");
  return `<div class="docker-plan" aria-label="${esc(t("Plan.Title"))}">${steps.map((s) => {
    const done = s.status === "done";
    const more = details?.steps?.[s.instanceId] ?? null;
    // Details from before the step ran (or was undone) no longer say what a click does.
    const d = more && (more.click === "revert-step") === done ? more : null;
    const state = [done ? "docker-done" : s === first ? "docker-next" : "", d?.needsChoice ? "docker-needs" : "", d?.blocked ? "docker-blocked" : "", s.status === "failed" ? "docker-failed" : ""].filter(Boolean).join(" ");
    const tip = d?.tooltip || [s.label, s.target, t(done ? "Plan.Undo" : "Plan.Run")].filter(Boolean).join("\n");
    const icons = done ? `<i class="docker-step-done fa-solid fa-check"></i><i class="docker-step-undo fa-solid fa-rotate-left"></i>`
      : `${glyph(["F", "1", "2", "3"][s.cost] ?? "")}${d?.needsChoice ? `<i class="fa-solid ${esc(d.icon)}"></i>` : ""}`;
    return `<button type="button" class="docker-plan-step ${state}" data-action="planStep" data-step="${esc(s.instanceId)}" ${done ? "" : `draggable="true"`} title="${esc(tip)}">${icons}<span>${esc(s.label)}</span>${d?.map ? `<small>${esc(d.map)}</small>` : ""}</button>`;
  }).join(`<i class="docker-plan-sep fa-solid fa-chevron-right"></i>`)}</div>`;
}

/** The plan, then Combater's tools for it: Auto-fill, another plan, clear. */
function planRow(data, t) {
  if (data.moment === "dying") return "";
  const tools = data.planTools;
  const steps = planStrip(data.plan, data.planDetails, t);
  const cycle = data.planDetails?.cycle;
  const button = (action, icon, key, text = "") => `<button type="button" class="docker-plan-tool" data-action="${action}" title="${esc(t(`Plan.${key}Hint`))}" aria-label="${esc(t(`Plan.${key}`))}"><i class="fa-solid fa-${icon}"></i>${text ? `<span>${esc(text)}</span>` : ""}</button>`;
  const html = [
    tools?.autoFill ? button("autoFill", "wand-magic-sparkles", "AutoFill", steps ? "" : t("Plan.AutoFill")) : "",
    steps,
    steps && tools?.next ? button("nextPlan", "shuffle", "Next", cycle ? `${cycle.position}/${cycle.total}` : "") : "",
    steps && tools?.clear ? button("clearPlan", "xmark", "Clear") : "",
    tools?.undoClear ? button("undoClear", "rotate-left", "UndoClear") : "",
  ].join("");
  return html && `<div class="docker-plan-row">${html}</div>`;
}

/** End turn, with Combater's Delay and Ready behind a small arrow. */
export function endTurnButton(data, t) {
  const end = data.endTurn ? `<button type="button" class="docker-end-turn" data-action="endTurn">${esc(t("EndTurn"))}</button>` : "";
  if (!data.turnMenu) return end;
  return `<span class="docker-turn-group">${end}<button type="button" class="docker-end-turn docker-turn-more" data-action="turnMenu" title="${esc(t("TurnMenu"))}" aria-label="${esc(t("TurnMenu"))}"><i class="fa-solid fa-caret-up"></i></button></span>`;
}

const foldButton = (folded, t) => `<button type="button" class="docker-collapse" data-action="collapse" title="${esc(t(folded ? "Expand" : "Collapse"))}" aria-label="${esc(t(folded ? "Expand" : "Collapse"))}"><i class="fa-solid fa-chevron-${folded ? "up" : "down"}"></i></button>`;

const portrait = (data, t, title = t("OpenSheet")) => face(data.img, { ratio: data.hp.ratio, tone: data.hp.tone, temp: data.hp.temp ? data.hp.temp / Math.max(1, data.hp.max) : 0 }, `class="docker-sheet-link" data-action="openSheet" title="${esc(title)}"`);

const hitPoints = (data, t) => `<div class="docker-hp">${data.quickHp ? `<button type="button" class="docker-hp-btn" data-action="quickHp" title="${esc(t("QuickHpHint"))}">${data.hp.value}</button>` : `<b>${data.hp.value}</b>`}<small> / <span${mark(data.statScale?.hp, t)}>${data.hp.max}</span></small>${data.hp.temp ? ` <span class="docker-temp">+${data.hp.temp}</span>` : ""}</div>`;

/** Conditions and effects at the right end of the turn row, under the handle. */
function conditionStrip(data, t) {
  const chip = (kind, action, x, key, hint) => `<a class="docker-cond ${kind}" data-action="${action}" ${key} data-hint="${esc(t(hint))}"><img src="${esc(x.img)}" alt="${esc(x.label)}">${x.value ? `<b class="docker-cond-val">${x.value}</b>` : ""}</a>`;
  const conditions = (data.conditions ?? []).map((c) => chip("", "condition", c, `data-slug="${esc(c.slug)}" data-detail="condition:${esc(c.slug)}"`, "ConditionHint")).join("");
  const effects = (data.effects ?? []).map((e) => chip("docker-effect", "effect", e, `data-id="${esc(e.id)}" data-detail="item:${esc(e.id)}"`, "EffectHint")).join("");
  return `<div class="docker-conds">${conditions}${effects}<a class="docker-cond docker-cond-add" data-action="addCondition" title="${esc(t("AddCondition"))}"><i class="fa-solid fa-plus"></i></a></div>`;
}

/** The top row. Folded, it is the whole dock, so it also carries hit points, reactions, recovery and End turn. */
export function statusRow(data, ui, t) {
  const text = momentText(data, t);
  // Off your turn the reactions wait for a trigger: in reach, but not asking to be used.
  const quiet = data.moment === "wait";
  const rail = ui.folded && ["wait", "dying", "init"].includes(data.moment) ? railOf(data, t).entries.slice(0, 4).map((e, i) => (e.dim ? "" : railButton(e, i, t, quiet))).join("") : "";
  const me = ui.folded ? `<div class="docker-fold-me">${portrait(data, t, `${data.name}: ${t("OpenSheet")}`)}${hitPoints(data, t)}</div>` : "";
  const html = `${me}${text ? `<b class="docker-moment">${esc(text)}</b>` : ""}${dyingPips(data.life, t)}${pips(data, t)}${attackNote(data, t)}${planRow(data, t)}${targetNote(data.target, t)}${ui.folded ? `<div class="docker-foldend${quiet ? " docker-fold-quiet" : ""}">${rail}${endTurnButton(data, t)}${foldButton(true, t)}</div>` : conditionStrip(data, t)}`;
  return html && `<div class="docker-status">${html}</div>`;
}

/* ---------- the creature ---------- */

const SAVES = ["fortitude", "reflex", "will"];

/** The card behind the info icon (Foundry shows it as a tooltip): what helps in a fight first, languages last. */
export function infoCard(data, t) {
  const x = data.extras;
  if (!x) return "";
  const row = (cells) => (cells.length ? `<div class="docker-info-row">${cells.join("")}</div>` : "");
  const cell = (label, value, cls = "") => `<span${cls ? ` class="${cls}"` : ""}>${esc(label)} <b>${esc(value)}</b></span>`;
  const line = (cls, label, values) => (values?.length ? `<div class="${cls}">${esc(label)} <b>${values.map(esc).join(", ")}</b></div>` : "");
  const iwr = (kind, key) => line(`docker-iwr-${kind}`, t(key), (x.iwr ?? []).filter((e) => e.kind === kind).map((e) => e.label));
  const defenses = x.defenses ?? [];
  const saves = defenses.filter((d) => SAVES.includes(d.slug));
  // Which save to aim at: a question about monsters, not about your own character.
  const low = data.isNpc && saves.some((d) => d.dc !== saves[0].dc) ? Math.min(...saves.map((d) => d.dc)) : null;
  const short = (d) => (d.slug === "perception" ? t("PerceptionShort") : data.saves?.find((s) => s.slug === d.slug)?.short ?? d.label);
  const dcs = row(saves.map((d) => cell(short(d), d.dc, d.dc === low ? "docker-info-low" : ""))) + row(defenses.filter((d) => !saves.includes(d)).map((d) => cell(short(d), d.dc)));
  const own = row([
    x.classDC ? cell(t("ClassDC"), x.classDC) : "",
    x.spellDC ? cell(t("SpellDC"), x.spellDC) : "",
    x.spellDC && Number.isFinite(x.spellAttack) ? cell(t("SpellAttack"), signed(x.spellAttack)) : "",
  ].filter(Boolean));
  return [
    `<header><b>${esc(String(data.levelLabel ?? "").replace(/-(?=\d)/, "−"))}</b>${x.senses?.length ? ` <span>${x.senses.map(esc).join(", ")}</span>` : ""}</header>`,
    iwr("weakness", "WeakTo"), iwr("resistance", "Resists"), iwr("immunity", "ImmuneTo"),
    dcs && `<section><small>${esc(t(data.isNpc ? "DCsAgainst" : "DCsAgainstYou"))}</small>${dcs}</section>`,
    own && `<section>${own}</section>`,
    line("docker-info-last", t("Languages"), x.languages),
  ].join("");
}

/** Rest, daily preparations, the sheet's toggles, and everything worth looking up behind one icon. */
function tools(data, t) {
  const button = (action, icon, label, hint) => `<button type="button" class="docker-tool" data-action="${action}" data-tooltip="${esc(t(hint))}" aria-label="${esc(t(label))}"><i class="fa-solid fa-${icon}"></i></button>`;
  const life = data.life;
  const info = infoCard(data, t);
  const html = [
    life && !(life.dying > 0) && (data.moment ?? "explore") === "explore" ? button("restNight", "bed", "Rest", "RestHint") + (life.dailies ? button("dailies", "sun", "Dailies", "DailiesHint") : "") : "",
    togglesButton(data.toggles, t),
    info ? `<button type="button" class="docker-tool" data-action="openSheet" data-tooltip="${esc(info)}" data-tooltip-class="docker-info" aria-label="${esc(t("OpenSheet"))}"><i class="fa-solid fa-circle-info"></i></button>` : "",
  ].join("");
  return html && `<div class="docker-tools">${html}</div>`;
}

/** The sheet's checkboxes (roll-option toggles) as one button; the list opens as a menu. */
function togglesButton(toggles = [], t = (key) => key) {
  if (!toggles.length) return "";
  const on = toggles.filter((x) => x.checked);
  const tip = `${t("Toggles")} ${on.length}/${toggles.length}\n${toggles.map((x) => `${x.checked ? "☑" : "☐"} ${x.label}`).join("\n")}`;
  return `<button type="button" class="docker-tool docker-toggles-btn ${on.length ? "docker-on" : ""}" data-action="togglesMenu" title="${esc(tip)}"><i class="fa-${on.length ? "solid fa-square-check" : "regular fa-square"}"></i>${on.length ? `<b>${on.length}</b>` : ""}</button>`;
}

/** Speed for the token's movement action; click to switch to another movement the creature has. */
const statIcon = (key) => `<i class="fa-solid fa-${STAT_ICONS[key] ?? STAT_ICONS.walk}" aria-hidden="true"></i>`;

/** The name an icon stands for, shown in a tag above it while pointed at (tabs and the stat block). */
const peek = (label) => `<span class="docker-peek">${esc(label)}</span>`;

function speedBox(data, t) {
  const m = data.movement;
  if (!m) return `<div class="docker-def" aria-label="${esc(`${t("Speed")} ${data.speed}`)}">${statIcon("walk")}<b>${data.speed}</b>${peek(t("Speed"))}</div>`;
  const label = m.action === "walk" ? t("Speed") : m.label;
  if (!m.canChange) return `<div class="docker-def" aria-label="${esc(`${label} ${m.value}`)}">${statIcon(m.action)}<b>${m.value}</b>${peek(label)}</div>`;
  const list = m.options.map((o) => `${o.label} ${o.value}`).join(" · ");
  return `<button type="button" class="docker-def docker-speed" data-action="movement" title="${esc(`${label}: ${t("MovementHint")}\n${list}`)}" aria-label="${esc(`${label} ${m.value}`)}">${statIcon(m.action)}<b>${m.value}</b>${peek(label)}</button>`;
}

/** The held shield: hardness, HP against its broken threshold, and Raise / Lower. */
export function shieldPanel(sh, t) {
  if (!sh) return "";
  const pct = (n) => (sh.max ? Math.max(0, Math.min(100, (n / sh.max) * 100)) : 0);
  const state = sh.destroyed ? "docker-shield-destroyed" : sh.broken ? "docker-shield-broken" : sh.raised ? "docker-shield-raised" : "";
  const status = sh.destroyed ? t("Shield.Destroyed") : sh.broken ? t("Shield.Broken") : "";
  return `<div class="docker-shield ${state}" data-detail="item:${esc(sh.id)}">
    <i class="fa-solid fa-shield-halved"></i><span title="${esc(`${sh.name} · ${t("Shield.Hardness")}`)}">${esc(t("Shield.HardnessShort"))} <b>${sh.hardness}</b></span>
    ${status ? `<em>${esc(status)}</em>` : `<span class="docker-shield-bar" style="--hp:${pct(sh.hp)}%;--bt:${pct(sh.bt)}%" title="${esc(`${t("Shield.BT")} ${sh.bt}`)}"><i></i><s></s></span>`}
    <span class="docker-shield-count"><input type="number" class="docker-shield-hp" min="0" max="${sh.max}" value="${sh.hp}" title="${esc(t("Shield.HpHint"))}"><small>/${sh.max}</small></span>
    <button type="button" class="docker-shield-raise ${sh.raised ? "docker-on" : ""}" data-action="shieldRaise" data-label="${esc(`${t("Shield.Raise")}: ${sh.name}`)}" ${sh.broken || sh.destroyed ? "disabled" : ""}>${esc(t(sh.raised ? "Shield.Lower" : "Shield.Raise"))}${sh.raised ? "" : glyph("1")}</button>
  </div>`;
}

function stateRow(data, t) {
  if (!data.heroPoints) return "";
  return `<div class="docker-state"><span class="docker-hero-points" title="${esc(t("HeroPointsHint"))}">${esc(t("Hero"))} ${Array.from({ length: data.heroPoints.max }, (_, i) => `<a class="docker-hero-pip ${i < data.heroPoints.value ? "" : "docker-empty"}" data-action="heroPoint" data-index="${i}"></a>`).join("")}</span></div>`;
}

/** What to hit a monster with, and what not to. */
function weaknessRow(data, t) {
  if (!data.isNpc) return "";
  const iwr = data.extras?.iwr ?? [];
  const part = (kind, key) => {
    const labels = iwr.filter((e) => e.kind === kind).map((e) => e.label).join(", ");
    return labels ? `<span class="docker-iwr docker-iwr-${kind}" title="${esc(labels)}">${esc(t(key))} <b>${esc(labels)}</b></span>` : "";
  };
  const html = part("weakness", "WeakTo") + part("resistance", "Resists") + part("immunity", "ImmuneTo");
  return html && `<div class="docker-extras">${html}</div>`;
}

function hero(data, t) {
  const s = data.statScale;
  const stat = (action, slug, icon, label, value, grade) => `<button type="button" class="docker-def" data-action="${action}" ${slug ? `data-slug="${esc(slug)}"` : ""} data-label="${esc(label)}" aria-label="${esc(`${label} ${value}`)}">${statIcon(icon)}<b${mark(grade, t)}>${value}</b>${peek(label)}</button>`;
  return `<div class="docker-hero">
    <div class="docker-hero-top">
      ${portrait(data, t)}
      <div class="docker-ident">
        <div class="docker-name" title="${esc(`${data.name} · ${data.levelLabel}`)}">${esc(data.name)}</div>
        ${hitPoints(data, t)}
      </div>
      ${tools(data, t)}
    </div>
    <div class="docker-defs">
      <div class="docker-def docker-ac ${data.shieldRaised ? "docker-raised" : ""}" aria-label="${esc(`${t("AC")} ${data.ac}`)}">${statIcon("ac")}<b${mark(s?.ac, t)}>${data.ac}</b>${peek(t("AC"))}</div>
      ${data.saves.map((save) => stat("save", save.slug, save.slug, save.label, signed(save.mod), s?.saves?.[save.slug])).join("")}
      ${stat("perception", "", "perception", t("Perception"), signed(data.perception), s?.perception)}
      ${speedBox(data, t)}
    </div>
    ${shieldPanel(data.shield, t)}${weaknessRow(data, t)}${stateRow(data, t)}
  </div>`;
}

/* ---------- the bar and the panel beside it ---------- */

const KIND_ICONS = { skill: "dice-d20", perception: "eye", save: "shield-halved", shieldRaise: "shield", damage: "burst", auxiliary: "hand", reload: "rotate", strikeAny: "khanda", consumable: "flask" };

/** The short line under a name: cost, then the bonus and roll needed, or a word on why not. */
function line(f, t) {
  const roll = f.mod ? `<b>${esc(f.mod)}</b>${f.need ? `<span class="docker-need" data-need="${parseInt(f.need, 10)}">${esc(f.need)}</span>` : ""}` : "";
  const text = f.text ? `<span class="docker-hb-text ${f.good ? "docker-good" : ""}">${esc(f.text)}</span>` : "";
  // "Needs" is followed by the cost it can't pay.
  const short = f.dim && f.text === t("Slot.NeedsActions");
  const cost = f.dim && f.text ? "" : glyph(f.glyph);
  return cost || roll || text ? `<span class="docker-hb-sub">${cost}${roll}${text}${short ? glyph(f.glyph) : ""}</span>` : "";
}

/** What the hover card of a slot shows; empty for rolls and macros, which keep a plain tooltip. */
function detailOf(action, d) {
  if (!d) return "";
  if (["strikeAny", "damage", "auxiliary", "reload"].includes(action)) return `strike:${d.index}`;
  if (action === "basicAction") return `action:${d.slug}`;
  return d.id ? `item:${d.id}` : "";
}

const barPicture = (action, d, f) => art({ img: f.img, icon: f.icon ?? ACTION_ICONS[d?.slug] ?? KIND_ICONS[action] ?? null });

/** Pictures only unless the user asked for the wide tiles with names. */
const iconsOnly = (data) => data.iconsOnly !== false;

/** The ten slots. */
export function slotsHtml(data, t) {
  const slot = (s, i) => {
    const key = data.slotKeys === false ? "" : `<kbd>${(i + 1) % 10}</kbd>`;
    if (!s) return `<a class="docker-hb docker-hb-empty" data-hotbar="${i}" title="${esc(t("HotbarEmpty"))}">${key}<span>${esc(t("DragHere"))}</span></a>`;
    const f = slotFace({ now: s.dataset ?? {}, ...s }, data, t);
    const next = !f.dim && data.moment !== "wait" && isNextStep(f.label, data.plan);
    const detail = detailOf(s.action, s.now);
    const state = [f.dim ? "docker-dim" : "", next ? "docker-next" : "", f.active ? "docker-active" : ""].filter(Boolean).join(" ");
    const sub = [f.mod, f.need, f.text].filter(Boolean).join(" ");
    const slotNote = s.action === "damage" || s.now?.alt !== undefined ? [f.label, sub].filter(Boolean).join(" · ") : sub;
    const hover = detail ? `data-detail="${esc(detail)}" data-rank="${esc(s.now?.rank ?? "")}" data-group="${esc(s.now?.group ?? "")}" data-hint="${esc(t("HotbarHint"))}"${slotNote ? ` data-slot-note="${esc(slotNote)}"` : ""}` : `title="${esc(`${f.label}${sub ? ` · ${sub}` : ""}\n${t("HotbarHint")}`)}"`;
    return `<a class="docker-hb ${state}" data-hotbar="${i}" draggable="true" data-does="${esc(s.action ?? "")}"${s.now?.alt === undefined ? "" : ` data-alt="${esc(s.now.alt)}"`} ${hover} aria-label="${esc(f.label)}">${key}${barPicture(s.action, s.now ?? s.dataset, s.macro && !f.img ? { ...f, icon: "code" } : f)}<span class="docker-hb-name">${esc(f.label)}</span>${line(f, t)}</a>`;
  };
  return `<div class="docker-slots ${iconsOnly(data) ? "docker-icons" : ""} ${["wait", "dying"].includes(data.moment) ? "docker-waiting" : ""}">${data.hotbar.map(slot).join("")}</div>`;
}

function railButton(e, index, t, quiet = false) {
  const detail = detailOf(e.action, e.dataset);
  const key = index !== null && index < 4 ? `<kbd>⇧${index + 1}</kbd>` : "";
  const row = ["exploration", "rollInit", "recovery"].includes(e.action);
  return `<button type="button" class="${row ? "docker-rail-row" : "docker-hb"} ${e.dim ? "docker-dim" : ""} ${e.active ? "docker-active" : ""}" data-action="${e.action}"${dataset(e.dataset)} ${index === null ? "" : `data-rail="${index}"`} ${quiet ? `aria-label="${esc(e.label)}"` : ""} ${detail ? `data-detail="${esc(detail)}"` : `title="${esc(e.label)}"`} ${e.action === "exploration" ? `aria-pressed="${e.active}"` : ""}>${row ? "" : key}${barPicture(e.action, e.dataset, e)}<span class="docker-hb-name">${esc(e.label)}</span>${e.bonus ? `<b>${esc(e.bonus)}</b>` : ""}${line(e, t)}${e.active ? `<i class="docker-rail-on fa-solid fa-check"></i>` : row ? key : ""}</button>`;
}

function railHtml(rail, t) {
  return `<aside class="docker-rail docker-rail-${rail.kind}"><h4>${esc(rail.title)}</h4><div>${rail.entries.map((e, i) => railButton(e, i, t)).join("") || `<p class="docker-empty-note">${esc(t("Rail.None"))}</p>`}</div></aside>`;
}

/* ---------- drawers ---------- */

function variantButtons(variants, index, next, alt = "", grade = "") {
  return `<div class="docker-variants">${variants.map((v) => `<button type="button" ${v.index === 0 ? grade : ""} class="${next !== null && v.index === next ? "docker-next" : ""}" data-action="strike" data-index="${index}" data-variant="${v.index}" data-alt="${alt}" title="${esc(v.title ?? v.label)}">${esc(v.label)}</button>`).join("")}</div>`;
}

// The formula shows on hover, e.g. "1d8+4 slashing".
const formulaTip = (formula) => (formula ? ` data-tooltip="${esc(formula)}" data-tooltip-direction="UP"` : "");

function damageButtons(index, t, alt = "", formulas = null) {
  return `<div class="docker-damage"><button type="button" data-action="damage" data-index="${index}" data-alt="${alt}" data-label="${esc(t("Damage"))}" aria-label="${esc(t("Damage"))}"${formulaTip(formulas?.damage)}>${esc(formulas?.damage ?? t("Damage"))}</button><button type="button" class="docker-crit" data-action="damage" data-index="${index}" data-alt="${alt}" data-critical="1"${formulaTip(formulas?.critical)}>${esc(t("Critical"))}</button></div>`;
}

const auxButtons = (s) => (s.auxiliary ?? []).flatMap((a) => (a.options?.length ? a.options.map((o) => ({ ...a, label: `${a.label}: ${o.label}`, selection: o.value })) : [a]));
const auxButton = (s, a, cls = "docker-aux") => `<button type="button" class="${cls}" data-action="auxiliary" data-index="${s.index}" data-aux="${a.index}" data-selection="${esc(a.selection ?? "")}">${esc(a.label)}${glyph(a.glyph)}</button>`;

/** Loaded count and Reload buttons, or (for reload 0 weapons) which stack to shoot from. */
function ammoTools(s, t, onlyReload = false) {
  const a = s.ammo;
  if (!a) return "";
  if (!a.compatible.length && !a.loaded) return `<span class="docker-ammo docker-ammo-empty">${esc(t("NoAmmo"))}</span>`;
  if (!a.requiresReload) {
    return `<span class="docker-versatile" title="${esc(t("SelectAmmoHint"))}">${a.compatible.map((c) => `<button type="button" class="${c.id === a.selected ? "docker-on" : ""}" data-action="selectAmmo" data-index="${s.index}" data-ammo="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</span>`;
  }
  const loaded = onlyReload ? "" : `<a class="docker-ammo ${a.loaded ? "" : "docker-ammo-empty"}" data-action="ammoLoaded" data-index="${s.index}" title="${esc(t("LoadedHint"))}"><i class="fa-solid fa-gun"></i> ${a.loaded}/${a.capacity}</a>`;
  const reloads = a.loaded >= a.capacity ? [] : a.compatible.map((c) => `<button type="button" class="docker-aux docker-reload" data-action="reload" data-index="${s.index}" data-ammo="${esc(c.id)}">${esc(t("Reload"))}${a.compatible.length > 1 ? `: ${esc(c.label)}` : ""}${glyph(a.glyph)}</button>`);
  return loaded + reloads.join("");
}

/** Behind a strike's arrow: ammunition, other ways to use the weapon, its damage type and grip. */
function strikeChoices(s, next, t) {
  const row = (label, html) => (html ? `<div><span>${esc(label)}</span>${html}</div>` : "");
  const alts = (s.altUsages ?? []).filter((alt) => alt.variants.length).map((alt) => row(alt.label, `<span class="docker-alt">${variantButtons(alt.variants, s.index, next, alt.index)}${alt.hasDamage ? damageButtons(s.index, t, alt.index, alt.formulas) : ""}</span>`)).join("");
  const versatile = (s.versatile ?? []).length
    ? `<span class="docker-versatile">${s.versatile.map((v) => `<button type="button" class="${v.selected ? "docker-on" : ""}" data-action="versatile" data-index="${s.index}" data-value="${esc(v.value)}" title="${esc(t("VersatileHint"))}"><i class="fa-solid fa-${esc(v.glyph)}"></i> ${esc(v.label)}</button>`).join("")}</span>`
    : "";
  return row(t("Choices.Ammo"), ammoTools(s, t)) + alts + row(t("Choices.Type"), versatile) + row(t("Choices.Hands"), auxButtons(s).map((a) => auxButton(s, a)).join(""));
}

function strikes(data, t, ui) {
  if (!data.strikes.length) return `<p class="docker-empty-note">${esc(t("Empty.Strikes"))}</p>`;
  const next = data.economy ? Math.min(2, data.economy.attacks ?? 0) : null;
  return `<div class="docker-strikes">${data.strikes.map((s) => {
    const open = ui.openStrike === s.index;
    const choices = strikeChoices(s, next, t);
    // Opened, it reaches over the rows below (two lines of choices each), and the others fill in around it.
    const tall = open && choices ? 1 + Math.ceil(choices.split("<div><span>").slice(1).length / 2) : 0;
    // A weapon that isn't in hand leads with drawing it; an empty one with loading it.
    const draw = s.ready === false ? auxButtons(s).find((a) => a.annotation === "draw") : null;
    const reload = !draw && s.ammo?.requiresReload && !s.ammo.loaded && s.ammo.compatible.length ? ammoTools(s, t, true) : "";
    const traits = (s.traits ?? []).filter((trait) => trait.slug !== "attack").slice(0, 4).map((trait) => `<span class="docker-trait" ${trait.description ? `data-tooltip="${esc(trait.description)}" data-tooltip-direction="UP"` : ""}>${esc(trait.label ?? trait)}</span>`).join("");
    return `<div class="docker-strike ${s.ready === false ? "docker-unready" : ""} ${open ? "docker-open" : ""}"${tall ? ` style="grid-row: span ${tall}"` : ""}>
    ${picture(s.img, KIND_ICONS.strikeAny, `data-detail="strike:${s.index}"`)}
    <div class="docker-strike-name" data-detail="strike:${s.index}" data-strike-drag="${s.index}"><b>${esc(s.label)}</b><small>${traits}</small></div>
    ${choices ? `<button type="button" class="docker-more" data-action="strikeMore" data-index="${s.index}" aria-expanded="${open}" title="${esc(t("Choices.Hint"))}" aria-label="${esc(t("Choices.Hint"))}"><i class="fa-solid fa-chevron-${open ? "up" : "down"}"></i></button>` : ""}
    <div class="docker-strike-does">${draw ? `${auxButton(s, draw, "docker-go")}${s.formulas?.damage ? `<span class="docker-strike-dmg">${esc(s.formulas.damage)}</span>` : ""}` : `${variantButtons(s.variants, s.index, next, "", mark(s.grade, t))}${reload}${s.hasDamage ? damageButtons(s.index, t, "", s.formulas) : ""}`}</div>
    ${open && choices ? `<div class="docker-strike-tools">${choices}</div>` : ""}
  </div>`;
  }).join("")}</div>`;
}

const BASIC_GROUPS = [
  ["Movement", ["stride", "step", "leap", "crawl", "stand", "drop-prone", "fly", "burrow", "mount"]],
  ["Combat", ["take-cover", "raise-a-shield", "ready", "delay", "aid", "point-out", "avert-gaze"]],
  ["Hands", ["interact", "release", "sustain", "dismiss"]],
];

const card = ({ action, attrs, img, slug = "", name, sub = "", cost = "", cls = "", detail = "" }) => `<button type="button" class="docker-card ${cls}" data-action="${action}" data-detail="${esc(detail)}" ${attrs}>
  ${art({ img, slug })}<span class="docker-card-name"><b>${esc(name)}</b>${sub ? `<small>${sub}</small>` : ""}</span>${cost}</button>`;

/** A group of tiles with its name on the left, so the name costs no line of its own. */
const group = (name, cards, cls = "") => `<div class="docker-group"><div class="docker-group-name">${name}</div><div class="docker-grid ${cls}">${cards.join("")}</div></div>`;

const more = (action, label) => `<button type="button" class="docker-skills-more" data-action="${action}">${esc(label)}</button>`;

function actions(data, t, ui = {}) {
  const ownCard = (a) => card({ action: "itemAction", attrs: `data-id="${esc(a.id)}"`, detail: `item:${a.id}`, img: a.img, name: a.name, sub: a.frequency?.max ? `${a.frequency.value}/${a.frequency.max}` : "", cls: a.frequency?.max && !a.frequency.value ? "docker-expended" : "", cost: glyph(a.glyph) });
  const basicCard = (a) => card({ action: "basicAction", attrs: `data-slug="${esc(a.slug)}"`, detail: `action:${a.slug}`, img: a.img, slug: a.slug, name: a.name, cost: glyph(a.glyph) });
  const section = (title, cards) => (cards.length ? group(`<h4>${esc(title)}</h4>`, cards) : "");

  // Your own actions in one group, the cheapest first: every tile shows its cost.
  const order = ["1", "1 or 2", "1 to 3", "2", "2 or 3", "3", "R", "F"];
  const place = (x) => (x.glyph ? order.indexOf(x.glyph) + 1 || order.length : order.length + 1);
  const own = section(t(data.isNpc ? "Tabs.abilities" : "YourActions"), [...data.actions].sort((x, y) => place(x) - place(y)).map(ownCard));

  // System actions by what they are for.
  // Delay and Ready are in the menu beside End turn when Combater offers it.
  const basic = (data.basicActions ?? []).filter((a) => !data.turnMenuHas || !["delay", "ready"].includes(a.slug));
  const grouped = new Set(BASIC_GROUPS.flatMap(([, slugs]) => slugs));
  const basicSections = BASIC_GROUPS.map(([name, slugs]) => section(t(`Groups.${name}`), basic.filter((a) => slugs.includes(a.slug)).map(basicCard)))
    .concat(section(t("Groups.OtherBasic"), basic.filter((a) => !grouped.has(a.slug)).map(basicCard)));
  // While exploring nobody counts actions: Delay, Crawl and the like wait behind one button.
  if (data.moment !== "explore" || !own || !basic.length) return own + basicSections.join("");
  return `${own}${more("allBasics", `${t(ui.allBasics ? "HideBasics" : "ShowBasics")} (${basic.length})`)}${ui.allBasics ? basicSections.join("") : ""}`;
}

function spells(data, t) {
  if (!data.spells.length) return `<p class="docker-empty-note">${esc(t("Empty.Spells"))}</p>`;
  const several = data.spells.length > 1;
  return data.spells.map((entry) => `${several ? `<h4>${esc(entry.name)}</h4>` : ""}${entry.groups.map((rank) => group(`<b>${esc(rank.label)}</b>${rank.uses ? `<span class="docker-spell-slots" title="${esc(t("SlotsHint"))}">${Array.from({ length: rank.uses.max }, (_, i) => `<a class="docker-slot ${i < rank.uses.value ? "docker-full" : ""}" data-action="spellSlot" data-entry="${esc(entry.id)}" data-kind="${rank.uses.kind}" data-rank="${esc(rank.uses.rank ?? "")}" data-index="${i}" data-value="${rank.uses.value}"></a>`).join("")}</span>` : ""}`, rank.spells.map((s) => {
    const f = spellFace(s, rank, data, t);
    const sub = f.mod ? `<b>${esc(f.mod)}</b>${f.need ? ` <span class="docker-need">${esc(f.need)}</span>` : ""}` : f.text ? `<span class="${f.good ? "docker-good" : ""}">${esc(f.text)}</span>` : "";
    return card({
      action: "spell",
      attrs: `data-entry="${esc(entry.id)}" data-id="${esc(s.id)}" data-rank="${esc(s.rank ?? "")}" data-group="${esc(rank.id)}" data-slot="${s.slot}" data-prepared="${s.prepared ? 1 : ""}" data-expended="${s.expended ? 1 : ""}" ${s.prepared ? `data-hint="${esc(t("PreparedHint"))}"` : ""}`,
      cls: s.expended ? "docker-expended" : "",
      detail: `item:${s.id}`, sub, img: s.img, name: s.name,
      cost: s.cost ? glyph(s.glyph) : s.glyph ? `<span class="docker-cost-text">${esc(s.glyph)}</span>` : "",
    });
  }), "docker-grid-wide")).join("")}`).join("");
}

/** Exploration activities toggle on and off rather than being used. */
function exploration(data, t) {
  const list = data.exploration ?? [];
  if (!list.length) return `<p class="docker-empty-note">${esc(t("Empty.Exploration"))}</p>`;
  return `<div class="docker-grid">${list.map((a) => card({
    action: "exploration", attrs: `data-id="${esc(a.id)}" aria-pressed="${a.active}"`, detail: `item:${a.id}`, img: a.img, name: a.name,
    cls: a.active ? "docker-active" : "", cost: a.active ? `<i class="fa-solid fa-check"></i>` : "",
  })).join("")}</div>`;
}

const RANKS = ["U", "T", "E", "M", "L"];

/** A character's skill is untrained at rank 0; a creature's when its stat block doesn't list it. */
export const isUntrainedSkill = (skill, isNpc) => (isNpc ? skill.trained === false : (skill.rank ?? 0) === 0);
// Attack actions take the multiple attack penalty; the chip shows it once it applies.
const MAP_STEPS = ["", "−5", "−10"];

/** Action chips beside a skill. Exploration and downtime activities have no glyph. */
function skillChips(list = [], statistic, t, mapStep = 0) {
  return list.map((a) => {
    const map = a.attack && mapStep ? `<span class="docker-map-tag" title="${esc(t("MapApplies"))}">${MAP_STEPS[mapStep]}</span>` : "";
    return `<button type="button" class="docker-chip ${a.glyph ? "" : "docker-chip-slow"}" data-action="basicAction" data-slug="${esc(a.slug)}" data-statistic="${esc(statistic)}" data-detail="action:${esc(a.slug)}" ${a.attack ? `data-attack="1" data-hint="${esc(t("AttackChipHint"))}"` : ""}>${esc(a.name)}${glyph(a.glyph)}${map}</button>`;
  }).join("");
}

/** The skill and its bonus on top, its actions one to a line below. */
function skillRow({ action, slug = "", badge, label, mod, actions: list, grade, untrained = false }, t, mapStep) {
  const chips = skillChips(list, slug || "perception", t, mapStep);
  return `<div class="docker-skill-row${untrained ? " docker-skill-untrained" : ""}">
    <button type="button" class="docker-skill" data-action="${action}" data-slug="${esc(slug)}"><span>${badge}${esc(label)}</span><b${mark(grade, t)}>${signed(mod)}</b></button>
    ${chips ? `<div class="docker-chips">${chips}</div>` : ""}
  </div>`;
}

function skills(data, t, ui = {}) {
  const mapStep = data.economy ? Math.min(2, data.economy.attacks ?? 0) : 0;
  // A fight shows what takes actions; one button shows the activities that take minutes or more.
  const fighting = ["turn", "wait"].includes(data.moment);
  const shown = (list = []) => (!fighting || ui.allSkills ? list : list.filter((a) => a.glyph));
  const everything = [data.perceptionActions ?? [], ...data.skills.map((s) => s.actions ?? [])].flat();
  const slow = fighting && everything.some((a) => !a.glyph);
  const row = (s) => skillRow({
    action: "skill", slug: s.slug, mod: s.mod, label: s.label, actions: shown(s.actions), grade: data.statScale?.skills?.[s.slug],
    badge: data.isNpc ? "" : `<i class="docker-prof docker-prof-${RANKS[s.rank] ?? "U"}">${RANKS[s.rank] ?? "U"}</i>`,
    untrained: isUntrainedSkill(s, data.isNpc),
  }, t, mapStep);
  // A creature's stat block lists only what it is good at: the rest start hidden. A character's all show, dimmed.
  const hide = ui.hideUntrained ?? Boolean(data.isNpc);
  const untrained = data.skills.filter((s) => isUntrainedSkill(s, data.isNpc));
  const listed = hide ? data.skills.filter((s) => !untrained.includes(s)) : data.skills;
  const rows = [skillRow({ action: "perception", badge: "", label: t("Perception"), mod: data.perception, actions: shown(data.perceptionActions), grade: data.statScale?.perception }, t, mapStep)]
    .concat(listed.map(row));
  const filter = untrained.length ? `<button type="button" class="docker-skills-filter ${hide ? "docker-on" : ""}" data-action="hideUntrained" aria-pressed="${hide}" aria-label="${esc(`${t("HideUntrainedHint")} (${untrained.length})`)}" title="${esc(t("HideUntrainedHint"))}"><i class="fa-solid fa-${hide ? "eye-slash" : "eye"}"></i> ${esc(t("UntrainedCount").replace("{n}", untrained.length))}</button>` : "";
  const slower = slow ? `<button type="button" class="docker-skills-filter ${ui.allSkills ? "docker-on" : ""}" data-action="allSkills" aria-pressed="${Boolean(ui.allSkills)}"><i class="fa-solid fa-hourglass-half"></i> ${esc(t(ui.allSkills ? "FewerSkillActions" : "AllSkillActions"))}</button>` : "";
  const bar = filter || slower ? `<div class="docker-skills-bar">${filter}${slower}</div>` : "";
  return `${bar}<div class="docker-skills">${rows.join("")}</div>`;
}

function inventory(data, t) {
  if (!data.inventory.length) return `<p class="docker-empty-note">${esc(t("Empty.Inventory"))}</p>`;
  return `<div class="docker-grid docker-grid-wide">${data.inventory.map((i) => card({
    action: "consumable", attrs: `data-id="${esc(i.id)}"`, detail: `item:${i.id}`, img: i.img, name: i.name,
    sub: i.uses ? `${i.uses.value}/${i.uses.max}` : "", cost: `${glyph(i.glyph)}<span class="docker-qty">×${i.quantity}</span>`,
  })).join("")}</div>`;
}

/** This user's macro bar (ui/macros.js), all pages. Foundry's own is hidden while the dock has this tab. */
function macros(data, t) {
  const { pages } = data.macros;
  const tile = (m) => `<button type="button" class="docker-card docker-macro" draggable="true" data-action="macro" data-uuid="${esc(m.uuid)}" data-slot="${m.slot}" title="${esc(`${m.name}\n${t("Macros.Hint")}`)}"><img src="${esc(m.img)}" alt=""><span class="docker-card-name"><b>${esc(m.name)}</b></span></button>`;
  const add = `<button type="button" class="docker-card docker-macro docker-macro-new" data-action="newMacro" title="${esc(t("Macros.NewHint"))}"><i class="fa-solid fa-plus"></i><span class="docker-card-name">${esc(t("Macros.New"))}</span></button>`;
  const last = pages.length - 1;
  const tiles = (p, i) => [...p.macros.map(tile), ...(i >= last ? [add] : [])];
  const groups = (pages.length ? pages : [{ page: 1, macros: [] }]).map((p, i) => (pages.length > 1
    ? group(`<h4>${esc(t("Macros.Page").replace("{n}", p.page))}</h4>`, tiles(p, i))
    : `<div class="docker-grid">${tiles(p, i).join("")}</div>`));
  return groups.join("");
}

const PANES = { strikes, actions, spells, skills, exploration, inventory, macros };
// A tab that can never hold anything for this creature is left out; one that is only empty now stays, closed.
const USABLE = {
  macros: (data) => data.macros,
  spells: (data) => data.caster || data.spells?.length,
  exploration: (data) => !data.isNpc || data.exploration?.length,
};
const tabsOf = (data) => TABS.filter((key) => !USABLE[key] || USABLE[key](data));

/* ---------- the whole dock ---------- */

/** Reactions kept out of the way on your turn: one button with how many there are. */
function railToggle(mode, open, t) {
  if (!mode.toggleable) return "";
  const label = `${t("Rail.Reactions")} (${mode.count})`;
  return `<button type="button" class="docker-strip-btn docker-rail-toggle ${open ? "docker-on" : ""}" data-action="toggleRail" aria-expanded="${open}" title="${esc(label)}" aria-label="${esc(label)}">${glyph("R")}<b>${mode.count}</b></button>`;
}

/** Along the dock's top edge: the drawers as icons that spell out their names under the pointer, then Find, the bar's undo, reactions, fold and End turn. */
function tabStrip(data, tab, empty, mode, ui, t) {
  const name = (key) => t(data.isNpc && key === "actions" ? "Tabs.abilities" : `Tabs.${key}`);
  const icon = (key) => `<i class="fa-solid fa-${TAB_ICONS[key]}" aria-hidden="true"></i>`;
  const tabs = tabsOf(data).map((key) => (empty.has(key)
    ? `<button type="button" class="docker-tab-empty" disabled title="${esc(`${name(key)} · ${t(`Empty.${key[0].toUpperCase()}${key.slice(1)}`)}`)}" aria-label="${esc(name(key))}">${icon(key)}</button>`
    : `<button type="button" class="${key === tab ? "docker-on" : ""}" data-action="dockTab" data-tab="${key}" aria-expanded="${key === tab}" aria-label="${esc(name(key))}">${icon(key)}${peek(name(key))}</button>`)).join("");
  const button = (action, cls, iconName, label, hint = label) => `<button type="button" class="docker-strip-btn ${cls}" data-action="${action}" title="${esc(hint)}" aria-label="${esc(label)}"><i class="fa-solid fa-${iconName}"></i></button>`;
  return `<nav class="docker-tabs">${tabs}<span class="docker-gap"></span>${button("search", "docker-search-open", "magnifying-glass", t("Find"), t("SearchHint"))}${data.barUndo ? button("undoBar", "docker-bar-undo", "rotate-left", t("UndoBar")) : ""}${railToggle(mode, Boolean(ui.railOpen), t)}${foldButton(false, t)}${endTurnButton(data, t)}</nav>`;
}

/**
 * The whole dock. `ui` = { tab (the open drawer, or null), folded, scale, openStrike, hideUntrained, allSkills, allBasics, railOpen }.
 * `t` translates a key under PF2E_DOCKER.Dock.
 */
export function dockHtml(data, ui, t = (key) => key) {
  // A drawer with nothing in it is dimmed and can't be opened.
  const empty = new Set([...(data.spells?.length ? [] : ["spells"]), ...(data.exploration?.length ? [] : ["exploration"])]);
  const tab = !ui.tab ? null : tabsOf(data).includes(ui.tab) && !empty.has(ui.tab) ? ui.tab : "strikes";
  const rail = railOf(data, t);
  const mode = railMode(rail, data.moment, ui);
  const compact = !ui.folded && Boolean(data.hotbar) && iconsOnly(data);
  const classes = [ui.folded ? "docker-folded" : "", data.isNpc ? "docker-npc" : "", data.hotbar ? "" : "docker-no-bar", mode.show ? "" : "docker-no-rail", compact ? "docker-compact" : ""].filter(Boolean).join(" ");
  const handles = Object.keys(EDGES).map((edge) => `<div class="docker-resize" data-edge="${edge}" title="${esc(t("ResizeHint"))}"></div>`).join("");
  const drawer = tab && !ui.folded ? `<div class="docker-drawer">${handles}<div class="docker-pane">${PANES[tab](data, t, ui)}</div></div>` : "";
  const body = ui.folded ? "" : `
    ${tabStrip(data, tab, empty, mode, ui, t)}
    <div class="docker-main">${hero(data, t)}${data.hotbar ? slotsHtml(data, t) : ""}${mode.show ? railHtml(rail, t) : ""}</div>`;
  return `<div class="docker-wrap ${classes}" style="--docker-scale:${Number(ui.scale) || 1}">
    ${drawer}
    <div class="docker-shelf">${headsRow(data, t)}</div>
    <div class="docker-dock">${statusRow(data, ui, t)}${body}</div>
  </div>`;
}
