// Pure HTML for the dock. Takes the data from dockData() and the UI state; no Foundry calls,
// except an optional translate function so tests can run without a game.
//
// The bar never moves: ten slots in the middle, the creature left of it, what the moment adds right of it.
// Above it the turn (actions, plan, target), below it the drawers and End turn. Folded, only the turn is left.
import { exploreShown, isNextStep, oddsOf, ownActions, railOf, slotFace, spellFace } from "../domain/bar.js";
import { timeLeft } from "../domain/duration.js";
import { lostActions } from "../domain/economy.js";
import { shortLeft } from "../domain/medicine.js";
import { stepNames } from "../domain/plan.js";
import { filterSkill, hasAbilities, isUntrained, pickedFilter, skillGroups } from "../domain/skills.js";
import { pickedView, spellViews } from "../domain/spell-views.js";
import { readyingIndex } from "../domain/weapon.js";
import { signed } from "../foundry/actor-data.js";
import { gearFilterHtml, gearNone } from "./gear-filter.js";
import { adjustmentKey, allianceKey, nextAdjustment, nextAlliance } from "../domain/sides.js";

// From what a turn needs most to what is mainly for outside a fight, then the user's own macros.
export const TABS = Object.freeze(["strikes", "actions", "spells", "inventory", "skills", "exploration", "macros", "journals"]);
const RING = 2 * Math.PI * 54; // a full ring on a 54px radius

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Plain text for Foundry's tooltip, which reads HTML: names stay text and lines break. */
export const tipHtml = (text) => esc(text).replaceAll("\n", "<br>");

/** The attribute for a hover text. Never the browser's own, which opens late and on top of Foundry's. */
export const tip = (text) => `data-tooltip="${esc(tipHtml(text))}"`;

/** The same for something without words on it, named for a screen reader too. */
export const tipName = (text) => `${tip(text)} aria-label="${esc(text)}"`;

/** A name for a narrow tile: words of 8 letters or more get soft hyphens between syllables, away from their ends. */
export function breakable(name) {
  return esc(String(name ?? "").replace(/\p{L}{8,}/gu, (word) => word.slice(0, 4)
    + word.slice(4, -3).replace(/([aeiouy][^aeiouy]?)(?=[^aeiouy])/gi, "$1\u00ad") + word.slice(-3)));
}

/** "docker-hb-long" for a name whose longest word only fits a small tile in smaller letters; a longer one is hyphenated. */
export function longName(name) {
  const longest = Math.max(0, ...(String(name ?? "").match(/\p{L}+/gu) ?? []).map((word) => word.length));
  return longest >= 8 && longest <= 11 ? "docker-hb-long" : "";
}

// GM-only grade of an NPC statistic against its level (Terrible…Extreme), as a colour and a tooltip.
const gradeText = (grade, t) => `${t(`Scale.${grade.key}`)} · ${signed(grade.ref)}`;
const mark = (grade, t) => (grade ? ` data-scale="${grade.key}" ${tip(gradeText(grade, t))}` : "");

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
const DEFAULT_IMG = /(?:^|\/)(?:icons\/svg\/(?:mystery-man|item-bag)|default-icons\/[^/]+|actions\/(?:OneAction|TwoActions|ThreeActions|FreeAction|Reaction|Passive))\.(?:svg|webp)$/;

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

export const NO_FACE = "icons/svg/mystery-man.svg";
const MOVING = /\.(?:webm|mp4|m4v|ogv|ogg|mov)(?:[?#]|$)/i;

/** The first picture an `<img>` can show: not a wildcard (random) token path, not a video. */
export const stillImage = (...srcs) => srcs.find((src) => typeof src === "string" && src && !src.includes("*") && !MOVING.test(src)) ?? NO_FACE;

/** A portrait in a ring that shows how hurt it is. */
export function face(src, { ratio = 0, tone = "good", temp = 0, color = null } = {}, extra = "") {
  const arc = (share, cls, paint = "") => (share > 0 ? `<circle class="docker-ring ${cls}" cx="59" cy="59" r="54" transform="rotate(-90 59 59)" stroke-dasharray="${(RING * Math.min(1, share)).toFixed(1)} 400"${paint}/>` : "");
  // A health state's own colour, as set by the GM (already a checked "#rrggbb").
  const paint = color ? ` style="stroke: ${esc(color)}"` : "";
  return `<span class="docker-face"><svg viewBox="0 0 118 118" aria-hidden="true"><circle class="docker-ring-bg" cx="59" cy="59" r="54"/>${arc(ratio, `docker-tone-${tone}`, paint)}${arc(temp, "docker-ring-temp")}</svg><img src="${esc(src)}" alt="" ${extra}></span>`;
}

/* ---------- the creatures one click away, and the handle ---------- */

/** On the dock's top edge: the tabs and the handle. Creatures to switch to sit in a row of their own above, so the tabs keep the width. */
function headsRow(data, tabs, t) {
  const heads = (data.heads ?? []).map((h) => `<button type="button" class="docker-head ${h.on ? "docker-on" : ""}" data-action="lookAt" data-uuid="${esc(h.uuid)}" aria-pressed="${h.on}">${face(h.img, h)}<span>${esc(h.name)}</span><b class="docker-tone-text-${h.tone}">${h.hp}</b>${h.now ? `<em>${esc(t("Now"))}</em>` : ""}</button>`).join("");
  // One of several selected creatures: the way back to all of them.
  const back = data.crowdSize ? `<button type="button" class="docker-head docker-crowd-back" data-action="crowdBack" ${tip(t("Crowd.Back"))}><i class="fa-solid fa-users"></i><span>${esc(t("Crowd.Selected").replace("{count}", data.crowdSize))}</span></button>` : "";
  return `${groupsRow(data.groups)}${heads || back ? `<div class="docker-faces">${back}${heads}</div>` : ""}<div class="docker-heads">${tabs}${data.readied ?? ""}<span class="docker-grip"><i class="fa-solid fa-grip-lines"></i><i class="fa-solid fa-lock" ${tip(t("LockedHint"))}></i></span><span class="docker-zoom"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></span></div>`;
}

/** Control groups: a chip each, with its key, name, which of them the dock shows, and how hurt they are. */
export function groupsRow(groups = []) {
  const chips = groups.map((g) => {
    const count = g.place ? `${g.place}/${g.count}` : g.count > 1 && !g.name.includes("×") ? `×${g.count}` : "";
    const hp = g.ratio === null ? "" : `<i class="docker-cgroup-hp docker-tone-text-${esc(g.tone)}" style="--hp:${Math.round(g.ratio * 100)}%"></i>`;
    return `<button type="button" class="docker-cgroup${g.on ? " docker-on" : ""}" data-action="pickGroup" data-group="${esc(g.n)}" aria-pressed="${g.on}" ${g.hint ? tip(g.hint) : ""}><b>${esc(g.n)}</b><span>${esc(g.name)}</span>${count ? `<small>${count}</small>` : ""}${hp}</button>`;
  }).join("");
  return chips ? `<div class="docker-cgroups">${chips}</div>` : "";
}

/* ---------- RP Frame's scene ---------- */

/** m:ss since a time, for the speaker's turn on the GM's strip. */
export function sinceText(since, now = Date.now()) {
  const total = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** The talking queue under the tabs, while a scene runs or someone asks for one. RP Frame's banner hides meanwhile. */
function rpStrip(rp, t) {
  if (!rp || rp.idle) return "";
  const button = (action, icon, label, on = false, cls = "") => `<button type="button" class="docker-rp-btn${on ? " docker-on" : ""}${cls}" data-action="${action}" aria-pressed="${on}"><i class="fa-solid fa-${icon}"></i><span>${esc(t(label))}</span></button>`;
  // RP Frame's pills: the place, then the first name; gold waiting, red urgent, blue hold on.
  const state = (q) => (q.urgent ? " docker-rp-chip-urgent" : q.hold ? " docker-rp-chip-hold" : "");
  const inner = (q) => `<span class="docker-rp-pos">${q.place}</span>${first(q)}${q.hold ? `<i class="fa-solid fa-pause"></i>` : ""}`;
  const hint = (q) => [q.name, q.urgent ? t("RP.Urgent") : q.hold ? t("RP.HoldOn") : ""].filter(Boolean).join(" · ");
  const first = (q) => `<span class="docker-rp-name">${esc(String(q.name).split(/\s+/)[0])}</span>`;
  const queue = rp.queue.length
    ? `<span class="docker-rp-queue">${rp.queue.map((q) => (rp.isGM
      ? `<button type="button" class="docker-rp-chip${state(q)}" data-action="rpChoose" data-user="${esc(q.id)}" ${tip(`${hint(q)}\n${t("RP.ChooseHint")}`)} aria-label="${esc(q.name)}">${inner(q)}</button>`
      : `<span class="docker-rp-chip${state(q)}" ${tip(hint(q))} aria-label="${esc(q.name)}">${inner(q)}</span>`)).join("")}</span>`
    : "";
  let text;
  let note = "";
  let buttons;
  if (!rp.active) {
    text = rp.isGM ? t("RP.Asking").replace("{n}", rp.asking) : t(rp.me === "waiting" ? "RP.YouAsked" : "RP.SomeoneAsks");
    buttons = rp.isGM ? button("rpStart", "play", "RP.Start", false, " docker-rp-main") + button("rpEnd", "xmark", "RP.Dismiss") : button("rpJoin", rp.me === "waiting" ? "right-from-bracket" : "hand-point-up", rp.me === "waiting" ? "RP.Leave" : "RP.Join");
  } else {
    text = !rp.speaker ? t("RP.Started") : rp.me === "speaking" ? t("RP.YouSpeak") : t("RP.Speaks").replace("{name}", rp.speaker.name);
    if (rp.isGM) {
      note = rp.since ? `<span class="docker-rp-timer" data-since="${rp.since}">${sinceText(rp.since)}</span>` : "";
      buttons = button("rpNext", "forward", "RP.Next", false, " docker-rp-main") + button("rpEnd", "stop", "RP.End");
    } else if (rp.me === "speaking") {
      note = rp.next ? `<span class="docker-rp-note">${esc(t("RP.NextUp").replace("{name}", rp.next))}</span>` : "";
      buttons = button("rpDelay", "forward", "RP.Delay") + button("rpFinish", "check", "RP.Finish", false, " docker-rp-main");
    } else if (rp.me === "waiting") {
      note = `<span class="docker-rp-note">${esc(rp.place === 1 ? t("RP.YoureNext") : t("RP.Place").replace("{n}", rp.place))}</span>`;
      buttons = (rp.canTake ? button("rpTake", "microphone", "RP.Take", false, " docker-rp-main") : "") + button("rpUrgent", "bolt", "RP.Urgent", rp.urgent) + button("rpHold", "hand", "RP.HoldOn", rp.hold) + button("rpJoin", "right-from-bracket", "RP.Leave");
    } else buttons = button("rpJoin", "hand-point-up", "RP.Join");
  }
  // Without the GM nothing goes through: say so instead of the usual note.
  if (rp.offline) note = `<span class="docker-rp-note docker-rp-offline-note">${esc(t("RP.WaitingGm"))}</span>`;
  const who = rp.speaker ? `<img class="docker-rp-speaker" src="${esc(rp.speaker.img)}" alt="">` : `<i class="fa-solid fa-comments"></i>`;
  return `<div class="docker-rp${rp.active ? "" : " docker-rp-asking"}${rp.offline ? " docker-rp-offline" : ""}" role="status"><span class="docker-rp-who">${who}<span class="docker-rp-text">${esc(text)}</span>${note}</span>${queue}<span class="docker-rp-btns">${buttons}</span></div>`;
}

/** Your place in the queue on your portrait, or a microphone while you speak. */
function rpMark(rp, t) {
  if (!rp || rp.idle || rp.isGM) return "";
  if (rp.me === "speaking") return `<span class="docker-rp-place docker-rp-speaking" ${tipName(t("RP.YouSpeak"))}><i class="fa-solid fa-microphone"></i></span>`;
  if (rp.me !== "waiting" || !rp.place) return "";
  return `<span class="docker-rp-place">${rp.place}</span>`;
}

/** A portrait with that mark on it. */
const withRpMark = (html, rp, t) => html.replace(/<\/span>$/, `${rpMark(rp, t)}</span>`);

/* ---------- the turn: actions, plan, target ---------- */

function pips(data, t) {
  const e = data.economy;
  // `readOnly`: only the GM may correct PF2e Combater's count, the actions on the creature's turn and the reaction at any time. A minion starts with two actions (`base`) and has no reaction.
  if (!e || data.moment === "dying") return "";
  const actions = data.moment === "wait" ? "" : `${Array.from({ length: Math.max(e.budget, e.base ?? 3) }, (_, i) => {
    const state = i >= e.budget ? "docker-lost" : i < e.spent ? "docker-spent" : "";
    return `<a class="docker-act ${state}" data-action="glyph" data-index="${i}">${glyph("1")}</a>`;
  }).join("")}${e.spent > e.budget ? `<a class="docker-over" data-action="glyph" ${tip(t("OverHint"))}>+${e.spent - e.budget}</a>` : ""}`;
  return `<div class="docker-actions ${e.readOnly ? "docker-readonly" : ""}" ${e.readOnly ? tip(t("ActionsCombater")) : ""}>${actions}
      ${e.noReaction ? "" : `<a class="docker-react${e.reactionUsed || e.reactionOff ? " docker-spent" : ""}${e.reactionReadOnly ? " docker-readonly" : ""}" data-action="reaction" ${tip(e.reactionBlocked || t(e.reactionReadOnly ? "ReactionCombater" : "Reaction"))}>${glyph("R")}</a>`}
    </div>`;
}

/** Whose turn an eidolon or a minion acts in. */
function bondNote(data, t) {
  if (!data.bond || !["turn", "wait"].includes(data.moment)) return "";
  const hint = t(data.bond.kind === "eidolon" ? "Bond.Eidolon" : "Bond.Minion").replace("{name}", data.bond.owner);
  return `<span class="docker-bond" ${tip(hint)}><i class="fa-solid fa-link"></i> ${esc(data.bond.owner)}</span>`;
}

/** The multiple attack penalty on the next attack. The strikes' bonuses already include it. */
function attackNote(data, t) {
  if (!data.economy || ["wait", "dying"].includes(data.moment)) return "";
  return `<span class="docker-map" ${tip(t("MapHint"))}>${esc(t(["MapNone", "MapSecond", "MapThird"][Math.min(2, data.economy.attacks ?? 0)]))}</span>`;
}

function momentText(data, t) {
  if (data.moment === "wait" && data.waiting) return data.waiting.label;
  if (data.notBegun) return t("Moment.NotBegun");
  if (data.moment === "wait") {
    if (!data.acting) return data.upNext ? "" : t("Moment.Wait");
    // The initiative tracker already says it.
    return data.trackerShown ? "" : t("Moment.Turn").replace("{name}", data.acting);
  }
  if (data.moment === "init") return t("Moment.Init");
  if (data.moment === "explore") return t("Moment.Explore");
  if (data.moment === "dying") return t("Dying");
  return data.economy || !data.endTurn ? "" : t("Moment.Yours");
}

/** Said to whoever acts after this turn, so they can plan: a click opens their Strikes. */
const nextNote = (data, t) => (data.moment === "wait" && data.upNext ? `<button type="button" class="docker-upnext" data-action="openStrikes" ${tip(t("Moment.NextOpen"))}><i class="fa-solid fa-forward-step" inert></i> ${esc(t(data.isNpc ? "Moment.NextNpc" : "Moment.Next"))}</button>` : "");

/** Why a turn has fewer actions than usual. An eidolon's turn is its summoner's, whose conditions aren't shown here. */
function lostNote(data, t) {
  const base = data.economy?.base ?? 3;
  const lost = data.moment === "turn" && data.bond?.kind !== "eidolon" ? lostActions(data.conditions, data.economy?.paid) : null;
  if (!lost) return "";
  const key = lost.value >= base && !(data.economy?.budget > 0) ? "LostAll" : lost.value === 1 ? "LostOne" : "LostSome";
  return `<b class="docker-lost-note" ${tip(t(lost.paid ? "LostPaid" : lost.slug === "stunned" ? "LostStunned" : "LostSlowed"))}>${esc(t(key).replace("{name}", lost.paid ? lost.label : `${lost.label} ${lost.value}`).replace("{n}", Math.min(base, lost.value)))}</b>`;
}

function dyingPips(life, t) {
  if (!(life?.dying > 0)) return "";
  const dots = Array.from({ length: life.maxDying }, (_, i) => `<i class="docker-dying-pip${i < life.dying ? " docker-on" : ""}"></i>`).join("");
  return `<span class="docker-dying" data-action="condition" data-slug="dying" ${tip(`${t("Dying")} ${life.dying}/${life.maxDying} · ${t("LifeHint")}`)}>${dots}</span>`;
}

function targetNote(target, t) {
  if (!target) return "";
  const note = targetName(target, t);
  if (!target.recall) return note;
  const { blocked } = target.recall;
  return `<div class="docker-aim-group">${note}<button type="button" class="docker-aim-recall" data-action="targetRecall"${blocked ? " disabled" : ""} ${tip(blocked || t("TargetRecall"))} aria-label="${esc(t("TargetRecall"))}: ${esc(target.name)}"><i class="fa-solid fa-brain"></i></button></div>`;
}

function targetName(target, t) {
  const name = `<i class="fa-solid fa-crosshairs"></i><b>${esc(target.name)}</b>`;
  const offGuard = target.offGuard ? `<span class="docker-good">${esc(t("OffGuard"))}</span>` : "";
  const more = target.more ? `<span>+${target.more}</span>` : "";
  // The creature card has the rest. Without it, the line says what it can.
  if (target.card) return `<button type="button" class="docker-aim docker-aim-card" data-action="targetCard" ${tip(target.name)}>${name}${offGuard}${more}<i class="fa-solid fa-circle-info"></i></button>`;
  return `<div class="docker-aim">${name}${target.distance ? `<span>${esc(target.distance)}</span>` : ""}${offGuard}${Number.isFinite(target.ac) ? `<span>${esc(t("AC"))} ${target.ac}</span>` : ""}${more}</div>`;
}

/**
 * PF2e Combater's planned turn. A click does what it does in Combater's bar: runs the step, asks for what it
 * still needs, or undoes it once done. `details` (what each step offers) follows a moment after the plan.
 */
function planStrip(steps, details, t, ahead = false) {
  if (!steps?.length) return "";
  // Ahead of its turn nothing runs yet, so no step is the next one.
  const first = ahead ? null : steps.find((s) => s.status !== "done");
  const names = stepNames(steps);
  return `<div class="docker-plan${steps.length > 3 ? " docker-plan-long" : ""}" aria-label="${esc(t("Plan.Title"))}">${steps.map((s, at) => {
    const done = s.status === "done";
    const more = details?.steps?.[s.instanceId] ?? null;
    // Details from before the step ran (or was undone) no longer say what a click does.
    const d = more && (more.click === "revert-step") === done ? more : null;
    const state = [names[at].part ? "docker-part" : "", done ? "docker-done" : s === first ? "docker-next" : "", d?.needsChoice ? "docker-needs" : "", d?.blocked ? "docker-blocked" : "", s.status === "failed" ? "docker-failed" : ""].filter(Boolean).join(" ");
    const hint = d?.tooltip || [s.label, s.target, t(done ? "Plan.Undo" : ahead ? "Plan.AheadHint" : "Plan.Run")].filter(Boolean).join("\n");
    const icons = done ? `<i class="docker-step-done fa-solid fa-check"></i><i class="docker-step-undo fa-solid fa-rotate-left"></i>`
      : `${glyph(["F", "1", "2", "3"][s.cost] ?? "")}${d?.needsChoice ? `<i class="fa-solid ${esc(d.icon)}"></i>` : ""}`;
    return `<button type="button" class="docker-plan-step ${state}" data-action="planStep" data-step="${esc(s.instanceId)}" aria-label="${esc(s.label)}" ${done ? "" : `draggable="true"`} ${tip(hint)}>${icons}<span>${esc(names[at].name)}</span>${d?.map ? `<small>${esc(d.map)}</small>` : ""}</button>`;
  }).join(`<i class="docker-plan-sep fa-solid fa-chevron-right"></i>`)}</div>`;
}

/** The plan, then Combater's tools for it: Auto-fill and the tactic it plans by, another plan, clear. */
function planRow(data, t) {
  if (data.moment === "dying") return "";
  const tools = data.planTools;
  const ahead = data.planAhead ?? null;
  const steps = planStrip(data.plan, data.planDetails, t, Boolean(ahead));
  const cycle = data.planDetails?.cycle;
  const button = (action, icon, key, text = "") => `<button type="button" class="docker-plan-tool" data-action="${action}" ${tip(t(`Plan.${key}Hint`))} aria-label="${esc(t(`Plan.${key}`))}"><i class="fa-solid fa-${icon}"></i>${text ? `<span>${esc(text)}</span>` : ""}</button>`;
  // Planned before its turn comes, for the actions it will have then.
  const total = ahead?.total ?? 0;
  const tag = ahead ? `<span class="docker-plan-ahead" ${tip(t("Plan.AheadTagHint"))}>${esc(t("Plan.Ahead"))}${total ? (total <= 3 ? glyph(String(total)) : `<b>${total}</b>`) : ""}</span>` : "";
  const html = [
    tools?.autoFill ? button("autoFill", "wand-magic-sparkles", "AutoFill", steps ? "" : t("Plan.AutoFill")) : "",
    tools?.autoFill && data.tactic ? `<button type="button" class="docker-plan-tool docker-tactic" data-action="tactic" ${tip(`${data.tactic.tooltip}\n${t("Plan.TacticHint")}`)} aria-label="${esc(`${t("Plan.Tactic")}: ${data.tactic.label}`)}"><i class="fa-solid fa-chess-knight"></i><span>${esc(data.tactic.label)}</span></button>` : "",
    steps,
    steps && tools?.next ? button("nextPlan", "shuffle", "Next", cycle ? `${cycle.position}/${cycle.total}` : "") : "",
    steps && tools?.clear ? button("clearPlan", "xmark", "Clear") : "",
    tools?.undoClear ? button("undoClear", "rotate-left", "UndoClear") : "",
  ].join("");
  return html && `<div class="docker-plan-row${steps ? " docker-planned" : ""}${ahead ? " docker-ahead" : ""}">${tag}${html}</div>`;
}

/** End turn, with Combater's Delay and Ready behind a small arrow. While delaying, Jump in stands in its place. */
export function endTurnButton(data, t) {
  const back = data.waiting?.rejoin;
  if (back) return `<button type="button" class="docker-end-turn docker-jump-in" data-action="jumpIn" ${tip(back.hint || back.label)}>${esc(back.label)}</button>`;
  const end = data.endTurn ? `<button type="button" class="docker-end-turn" data-action="endTurn">${esc(t("EndTurn"))}</button>` : "";
  if (!data.turnMenu) return end;
  return `<span class="docker-turn-group">${end}<button type="button" class="docker-end-turn docker-turn-more" data-action="turnMenu" ${tip(t("TurnMenu"))} aria-label="${esc(t("TurnMenu"))}"><i class="fa-solid fa-caret-up"></i></button></span>`;
}

const foldButton = (folded, t) => `<button type="button" class="docker-collapse" data-action="collapse" aria-label="${esc(t(folded ? "Expand" : "Collapse"))}"><i class="fa-solid fa-chevron-${folded ? "up" : "down"}"></i></button>`;

const portrait = (data, t, title = t("OpenSheet")) => face(data.img, { ratio: data.hp.ratio, tone: data.hp.tone, temp: data.hp.temp ? data.hp.temp / Math.max(1, data.hp.max) : 0 }, `class="docker-sheet-link" data-action="openSheet" ${tip(data.showsImages ? `${title}\n${t("ShowImageHint")}` : title)}`);

const hitPoints = (data, t) => `<div class="docker-hp">${data.quickHp ? `<button type="button" class="docker-hp-btn" data-action="quickHp" aria-label="${esc(t("QuickHpHint"))}">${data.hp.value}</button>` : `<b>${data.hp.value}</b>`}<small> / <span${mark(data.statScale?.hp, t)}>${data.hp.max}</span></small>${data.hp.temp ? ` <span class="docker-temp">+${data.hp.temp}</span>` : ""}</div>`;

/** Wounded and doomed: how much closer to death the next fall is. Open, the conditions show them. */
const woundsNote = (life, t) => [["wounded", "WoundedShort"], ["doomed", "DoomedShort"]].filter(([slug]) => life?.[slug] > 0)
  .map(([slug, key]) => `<span class="docker-wounds" data-detail="condition:${slug}">${esc(t(key))} <b>${life[slug]}</b></span>`).join("");

/** The top row: the turn, what is on the creature, the target, End turn. Folded, it is the whole dock, so it also carries hit points, reactions and recovery. */
export function statusRow(data, ui, t) {
  const text = momentText(data, t);
  // Off your turn the reactions wait for a trigger: in reach, but not asking to be used.
  const rail = ui.folded && ["wait", "dying", "init"].includes(data.moment) ? railOf(data, t).entries.slice(0, 4).map((e, i) => (e.dim ? "" : railButton(e, i))).join("") : "";
  const me = ui.folded ? `<div class="docker-fold-me">${withRpMark(portrait(data, t, `${data.name}: ${t("OpenSheet")}`), data.rp, t)}${hitPoints(data, t)}${woundsNote(data.life, t)}</div>` : "";
  // Tools without a plan stay with End turn: when the line is full they go to the next one together, and the target stays.
  const plan = planRow(data, t);
  const loose = Boolean(plan) && !data.plan?.length && !ui.folded;
  return `<div class="docker-status">${me}${text ? `<b class="docker-moment">${esc(text)}</b>` : ""}${nextNote(data, t)}${dyingPips(data.life, t)}${bondNote(data, t)}${pips(data, t)}${lostNote(data, t)}${attackNote(data, t)}${loose ? "" : plan}${ui.folded ? `${targetNote(data.target, t)}<div class="docker-foldend">${rail}${endTurnButton(data, t)}${foldButton(true, t)}</div>` : `${stateChips(data, t)}<div class="docker-end">${targetNote(data.target, t)}${loose ? `<div class="docker-end-tools">${plan}${endTurnButton(data, t)}</div>` : endTurnButton(data, t)}</div>`}</div>`;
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

// This many of the icons fit on one line beside the name and the hit points.
const TOOLS_ABREAST = 3;
// The line under the name, in pixels: its length where the dock is narrowest, an icon (and one closer to the next), and what the hit points take.
const HP_LINE = { room: 177, icon: 24, close: 20, value: 9.5, max: 6.5, slash: 17, temp: 7.7, plus: 11.5 };

/** How `count` icons fit on one line with the hit points: "wide", "close", or "" for not at all. */
export function toolsBesideHp(hp, count) {
  const { room, icon, close, value, max, slash, temp, plus } = HP_LINE;
  const length = (n) => String(n ?? "").length;
  const left = room - (length(hp.value) * value + slash + length(hp.max) * max + (hp.temp ? plus + length(hp.temp) * temp : 0));
  return count * icon <= left ? "wide" : count * close <= left ? "close" : "";
}

/**
 * Rest, daily preparations, the sheet's toggles, and everything worth looking up behind one icon. More than fit beside the
 * name stand on the hit points' line, or beside long hit points in two short rows: what changes the creature over what
 * tells about it. Above hero points there is one row, closer together.
 */
function tools(data, t) {
  const button = (action, icon, label, hint) => `<button type="button" class="docker-tool" data-action="${action}" data-tooltip="${esc(t(hint))}" aria-label="${esc(t(label))}"><i class="fa-solid fa-${icon}"></i></button>`;
  const life = data.life;
  const info = infoCard(data, t);
  const changes = [
    life && !(life.dying > 0) && (data.moment ?? "explore") === "explore" ? button("restNight", "bed", "Rest", "RestHint") + (life.dailies ? button("dailies", "sun", "Dailies", "DailiesHint") : "") : "",
    sideButtons(data.sides, t),
    togglesButton(data.toggles, t),
  ].join("");
  const tells = [
    data.editsIntel ? button("editIntel", "brain", "EditIntel", "EditIntelHint") : "",
    info ? `<button type="button" class="docker-tool" data-action="openSheet" data-tooltip="${esc(info)}" data-tooltip-class="docker-info" aria-label="${esc(t("OpenSheet"))}"><i class="fa-solid fa-circle-info"></i></button>` : "",
  ].join("");
  const count = (changes + tells).split("<button").length - 1;
  if (!count) return "";
  const beside = count > TOOLS_ABREAST && !data.heroPoints ? toolsBesideHp(data.hp, count) : "";
  if (beside) return `<div class="docker-tools docker-tools-line${beside === "close" ? " docker-tools-close" : ""}">${changes}${tells}</div>`;
  if (count > TOOLS_ABREAST && changes && tells && !data.heroPoints) return `<div class="docker-tools docker-tools-rows"><span>${changes}</span><span>${tells}</span></div>`;
  return `<div class="docker-tools${count > TOOLS_ABREAST + 1 ? " docker-tools-close" : ""}">${changes}${tells}</div>`;
}

export const SIDE_ICONS = { party: "user-group", neutral: "handshake", opposition: "hand-fist" };
export const ADJUST_ICONS = { normal: "equals", elite: "angles-up", weak: "angles-down" };
/** The GM's switches for an NPC: its side (ally, neutral, enemy), then elite, weak or normal. Shift-click goes back. */
function sideButtons(sides, t) {
  if (!sides) return "";
  const side = allianceKey(sides.alliance);
  const adjust = adjustmentKey(sides.adjustment);
  const hint = (now, next, key) => `${t(`${key}.${now}`)} · ${t("CycleClick")} ${t(`${key}.${next}`)}\n${t("CycleBack")}`;
  const button = (action, cls, icon, tipText) => `<button type="button" class="docker-tool ${cls}" data-action="${action}" ${tipName(tipText)}><i class="fa-solid fa-${icon}"></i></button>`;
  return button("cycleAlliance", `docker-side docker-side-${side}`, SIDE_ICONS[side], hint(side, allianceKey(nextAlliance(sides.alliance)), "Side"))
    + button("cycleAdjustment", `docker-adjust docker-adjust-${adjust}`, ADJUST_ICONS[adjust], hint(adjust, adjustmentKey(nextAdjustment(sides.adjustment)), "Adjust"));
}

/** The sheet's checkboxes (roll-option toggles) as one button; the list opens as a menu. */
function togglesButton(toggles = [], t = (key) => key) {
  if (!toggles.length) return "";
  const on = toggles.filter((x) => x.checked);
  const list = `${t("Toggles")} ${on.length}/${toggles.length}\n${toggles.map((x) => `${x.checked ? "☑" : "☐"} ${x.label}`).join("\n")}`;
  return `<button type="button" class="docker-tool docker-toggles-btn ${on.length ? "docker-on" : ""}" data-action="togglesMenu" ${tipName(list)}><i class="fa-${on.length ? "solid fa-square-check" : "regular fa-square"}"></i>${on.length ? `<b>${on.length}</b>` : ""}</button>`;
}

/** Speed for the token's movement action; click to switch to another movement the creature has. */
function speedBox(data, t) {
  const m = data.movement;
  if (!m) return `<div class="docker-def"><span>${esc(t("Speed"))}</span><b>${data.speed}</b></div>`;
  const label = m.action === "walk" ? t("Speed") : m.label;
  if (!m.canChange) return `<div class="docker-def"><span>${esc(label)}</span><b>${m.value}</b></div>`;
  const list = m.options.map((o) => `${o.label} ${o.value}`).join(" · ");
  return `<button type="button" class="docker-def docker-speed" data-action="movement" ${tip(list)}><span>${esc(label)}</span><b>${m.value}</b></button>`;
}

/** The held shield: hardness, HP against its broken threshold, and Raise / Lower. `mends`: there is time to repair it. */
export function shieldPanel(sh, t, mends = false) {
  if (!sh) return "";
  const pct = (n) => (sh.max ? Math.max(0, Math.min(100, (n / sh.max) * 100)) : 0);
  const state = sh.destroyed ? "docker-shield-destroyed" : sh.broken ? "docker-shield-broken" : sh.raised ? "docker-shield-raised" : "";
  const status = sh.destroyed ? t("Shield.Destroyed") : sh.broken ? t("Shield.Broken") : "";
  const damaged = mends && !sh.destroyed && sh.hp < sh.max;
  const mend = `data-action="repair" data-id="${esc(sh.id)}"`;
  const raise = `<button type="button" class="docker-shield-raise ${sh.raised ? "docker-on" : ""}" data-action="shieldRaise" data-label="${esc(`${t("Shield.Raise")}: ${sh.name}`)}" ${sh.broken || sh.destroyed ? "disabled" : ""}>${esc(t(sh.raised ? "Shield.Lower" : "Shield.Raise"))}${sh.raised ? "" : glyph("1")}</button>`;
  // Broken, it can't be raised: repairing takes the button's place.
  const does = damaged && sh.broken ? `<button type="button" class="docker-shield-raise docker-mend" ${mend}><i class="fa-solid fa-hammer"></i>${esc(t("Repair"))}</button>`
    : `${damaged ? `<button type="button" class="docker-gear-btn docker-mend" ${mend} ${tipName(`${t("Repair")}: ${sh.name}`)}><i class="fa-solid fa-hammer"></i></button>` : ""}${raise}`;
  return `<div class="docker-shield ${state}" data-detail="item:${esc(sh.id)}">
    <i class="fa-solid fa-shield-halved"></i><span ${tip(`${sh.name} · ${t("Shield.Hardness")}`)}>${esc(t("Shield.HardnessShort"))} <b>${sh.hardness}</b></span>
    ${status ? `<em>${esc(status)}</em>` : `<span class="docker-shield-bar" style="--hp:${pct(sh.hp)}%;--bt:${pct(sh.bt)}%" ${tip(`${t("Shield.BT")} ${sh.bt}`)}><i></i><s></s></span>`}
    <span class="docker-shield-count"><input type="number" class="docker-shield-hp" min="0" max="${sh.max}" value="${sh.hp}" ${tipName(t("Shield.HpHint"))}><small>/${sh.max}</small></span>
    ${does}
  </div>`;
}

/** Hero points (or mythic points), in the corner beside the hit points. */
function heroPoints(data, t) {
  const mythic = data.heroPoints?.key === "mythicPoints";
  return data.heroPoints ? `<span class="docker-hero-points">${esc(t(mythic ? "Mythic" : "Hero"))} ${Array.from({ length: data.heroPoints.max }, (_, i) => `<a class="docker-hero-pip ${i < data.heroPoints.value ? "" : "docker-empty"}" data-action="heroPoint" data-index="${i}"></a>`).join("")}</span>` : "";
}

// As many as fit as dots; more are a number.
const RESOURCE_DOTS = 5;

/** Counters from rule elements: dots like the hero points, or how many are left. A click takes one. */
export function resourceRow(list = [], t) {
  const one = ({ slug, label, value, max }) => {
    const left = max <= RESOURCE_DOTS
      ? `<span class="docker-resource-dots">${Array.from({ length: max }, (_, i) => `<i class="docker-hero-pip ${i < value ? "" : "docker-empty"}"></i>`).join("")}</span>`
      : `<span><b>${value}</b> / ${max}</span>`;
    return `<button type="button" class="docker-resource" data-action="resource" data-slug="${esc(slug)}" ${tipName(`${label}: ${value} / ${max}\n${t("ResourceHint")}`)}><span class="docker-resource-name">${esc(label)}</span>${left}</button>`;
  };
  return list.length ? `<div class="docker-resources">${list.map(one).join("")}</div>` : "";
}

/** Everything on the creature: conditions, then effects with the time they have left. */
function stateChips(data, t) {
  const fighting = (data.moment ?? "explore") !== "explore";
  const left = (x) => timeLeft(x.remaining ?? NaN, fighting);
  const words = (key, time) => t(`${key}.${time.unit}`).replace("{n}", time.n);
  const hintOf = (x, hint) => [left(x) && words("LeftLong", left(x)), t(hint)].filter(Boolean).join("\n");
  const leftBadge = (time) => (time ? `<b class="docker-cond-left ${time.last ? "docker-last" : ""}">${esc(words("Left", time))}</b>` : "");
  const chip = (kind, action, x, key, hint) => `<a class="docker-cond ${kind}" data-action="${action}" ${key} data-hint="${esc(hintOf(x, hint))}"><img src="${esc(x.img)}" alt="${esc(x.label)}">${x.value ? `<b class="docker-cond-val">${x.value}</b>` : ""}${leftBadge(left(x))}</a>`;
  const conditions = data.conditions.map((c) => chip("", "condition", c, `data-slug="${esc(c.slug)}" data-detail="condition:${esc(c.slug)}"`, "ConditionHint")).join("");
  const effects = (data.effects ?? []).map((e) => chip("docker-effect", "effect", e, `data-id="${esc(e.id)}" data-detail="item:${esc(e.id)}"`, "EffectHint")).join("");
  return `<div class="docker-conds" role="group" aria-label="${esc(t("EffectsRow"))}">${conditions}${effects}<a class="docker-cond docker-cond-add" data-action="addCondition" ${tipName(t("AddCondition"))}><i class="fa-solid fa-plus"></i></a></div>`;
}

/** Poisons, diseases and curses, with PF2e Afflictioner: the stage, and when the next save is. */
export function afflictionRow(list = [], t) {
  const one = (a) => {
    const stage = t(a.first ? "Affliction.First" : a.onset ? "Affliction.Onset" : "Affliction.Stage").replace("{n}", a.stage).replace("{all}", a.stages);
    const next = a.next === "due" ? t("Affliction.Due") : a.next ? t(`Affliction.${a.onset ? "Begins" : "Next"}.${a.next.unit}`).replace("{n}", a.next.n) : "";
    return `<button type="button" class="docker-affliction ${a.next === "due" ? "docker-due" : ""}" data-action="affliction" data-id="${esc(a.id)}" ${a.does ? tip(a.does) : ""}><i class="fa-solid fa-${a.type === "poison" ? "skull-crossbones" : a.type === "curse" ? "hand-sparkles" : "biohazard"}"></i><b>${esc(a.name ?? t("Affliction.Unnamed"))}</b> ${esc(stage)}${next ? ` · <span>${esc(next)}</span>` : ""}</button>`;
  };
  return list.length ? `<div class="docker-afflictions">${list.map(one).join("")}</div>` : "";
}

/** What to hit a monster with, and what not to. */
function weaknessRow(data, t) {
  if (!data.isNpc) return "";
  const iwr = data.extras?.iwr ?? [];
  const part = (kind, key) => {
    const labels = iwr.filter((e) => e.kind === kind).map((e) => e.label).join(", ");
    return labels ? `<span class="docker-iwr docker-iwr-${kind}" ${tip(labels)}>${esc(t(key))} <b>${esc(labels)}</b></span>` : "";
  };
  const html = part("weakness", "WeakTo") + part("resistance", "Resists") + part("immunity", "ImmuneTo");
  return html && `<div class="docker-extras">${html}</div>`;
}

function hero(data, t) {
  const s = data.statScale;
  const stat = (action, slug, label, short, value, grade) => `<button type="button" class="docker-def" data-action="${action}" ${slug ? `data-slug="${esc(slug)}"` : ""} ${tip(label)}><span>${esc(short)}</span><b${mark(grade, t)}>${value}</b></button>`;
  return `<div class="docker-hero docker-h-${data.hp.tone ?? "good"}">
    <div class="docker-hero-top">
      ${withRpMark(portrait(data, t), data.rp, t)}
      <div class="docker-ident">
        <div class="docker-name">${esc(data.name)}</div>
        ${hitPoints(data, t)}
      </div>
      <div class="docker-corner">${tools(data, t)}${heroPoints(data, t)}</div>
    </div>
    <div class="docker-defs">
      <div class="docker-def docker-ac ${data.shieldRaised ? "docker-raised" : ""}"><span>${esc(t("AC"))}</span><b${mark(s?.ac, t)}>${data.ac}</b></div>
      ${data.saves.map((save) => stat("save", save.slug, save.label, save.short ?? save.label, signed(save.mod), s?.saves?.[save.slug])).join("")}
      ${stat("perception", "", t("Perception"), t("PerceptionShort"), signed(data.perception), s?.perception)}
      ${speedBox(data, t)}
    </div>
    ${shieldPanel(data.shield, t, data.moment === "explore")}${resourceRow(data.resources, t)}${afflictionRow(data.afflictions, t)}${weaknessRow(data, t)}
  </div>`;
}

/* ---------- the bar and the panel beside it ---------- */

const KIND_ICONS = {
  skill: "dice-d20", save: "shield-halved", damage: "burst", auxiliary: "hand", reload: "rotate", strikeAny: "khanda", blastAny: "burst", consumable: "flask",
  blastDamage: "burst", versatile: "burst", selectAmmo: "gun", toggle: "square-check", rollInit: "dice-d20", carry: "suitcase", invest: "gem",
};
// Those of controls there is only one of.
const OWN_ICONS = {
  perception: "eye", shieldRaise: "shield", endTurn: "forward-step", turnMenu: "hourglass-half", autoFill: "wand-magic-sparkles", nextPlan: "shuffle", clearPlan: "xmark",
  recovery: "heart-pulse", restNight: "bed", dailies: "sun", targetCard: "crosshairs", targetRecall: "brain", addCondition: "plus", togglesMenu: "list-check",
  movement: "person-walking", quickHp: "heart", openSheet: "id-card", search: "magnifying-glass",
  rpJoin: "hand-point-up", rpUrgent: "bolt", rpHold: "hand", rpFinish: "check", rpDelay: "forward",
};

// The tab a slot belongs to, whose colour it takes.
const KIND_OF = { strikeAny: "strikes", blastAny: "strikes", blastDamage: "strikes", versatile: "strikes", selectAmmo: "strikes", carry: "inventory", invest: "inventory", damage: "strikes", auxiliary: "strikes", reload: "strikes", spell: "spells", consumable: "inventory", skill: "skills", perception: "skills", save: "skills", exploration: "exploration" };
const kindOf = (s) => (s.macro || s.doc ? "macros" : KIND_OF[s.action] ?? (s.dataset?.statistic ? "skills" : "actions"));

/** The roll that succeeds, coloured by its odds. */
const needHtml = (need) => (need ? `<span class="docker-need" data-need="${parseInt(need, 10)}" data-odds="${oddsOf(need)}">${esc(need)}</span>` : "");

/** The short line under a name: cost, then the bonus and roll needed, or a word on why not. */
function line(f) {
  // A recharging ability: the rounds left are what matters.
  if (f.wait) return `<span class="docker-hb-sub docker-hb-wait"><i class="fa-solid fa-hourglass-half" inert></i>${f.wait}</span>`;
  const roll = f.mod ? `<b>${esc(f.mod)}</b>${needHtml(f.need)}` : "";
  const text = f.text ? `<span class="docker-hb-text ${f.good ? "docker-good" : ""}">${esc(f.brief ?? f.text)}</span>` : "";
  const cost = f.dim && f.text && !f.pays && !f.short ? "" : glyph(f.glyph);
  return cost || roll || text ? `<span class="docker-hb-sub">${cost}${roll}${text}</span>` : "";
}

/** What the hover card of a slot shows; empty for rolls and macros, which keep a plain tooltip. */
function detailOf(action, d) {
  if (!d) return "";
  if (["strikeAny", "damage", "auxiliary", "reload"].includes(action)) return `strike:${d.index}`;
  if (action === "basicAction") return `action:${d.slug}`;
  return d.id ? `item:${d.id}` : "";
}

const barPicture = (action, d, f) => art({ img: f.img, icon: f.icon ?? ACTION_ICONS[d?.slug] ?? OWN_ICONS[action] ?? KIND_ICONS[action] ?? null });

const ownPicture = (f) => Boolean(f.img && !DEFAULT_IMG.test(f.img) && !failed.has(f.img));

// A strike's kind: a sword for melee, a bow for ranged.
export const KIND_MARKS = { melee: "sword", ranged: "bow-arrow", thrown: "reply" };

/** A strike slot's picture: its art with a small mark in the corner, or the mark itself where it has none. */
function strikePicture(f) {
  const mark = KIND_MARKS[f.kind];
  if (ownPicture(f)) return `${art({ img: f.img })}<span class="docker-hb-kind docker-kind-${f.kind}"><i class="fa-solid fa-${mark}"></i></span>`;
  return `<i class="docker-art docker-card-icon docker-kind-${f.kind} fa-solid fa-${mark}"></i>`;
}

/** What tells a slot's picture apart from the others; null for a stock picture or an icon many things share. */
function pictureKey(action, d, f) {
  // A blast from near and one from afar have the same picture: their mark tells them apart.
  if (ownPicture(f)) return f.way ? `${f.img}|${f.kind}` : f.img;
  if (KIND_MARKS[f.kind]) return `kind:${f.kind}`;
  return f.icon ?? ACTION_ICONS[d?.slug] ?? OWN_ICONS[action] ?? null;
}

const BAR_MODE_ORDER = ["explore", "combat", "downtime"];
export const BAR_MODE_ICONS = { explore: "compass", combat: "swords", downtime: "mug-hot" };

/** Tabs on the dock's top edge, by the grip, one per mode, the one on show lit: a click shows that mode's bar. */
function modesHtml(pages, t) {
  if (!pages) return "";
  const shown = pages.mode ?? "explore";
  return `<nav class="docker-tabs docker-mode-tabs">${BAR_MODE_ORDER.map((mode) => `<button type="button" class="docker-bar-mode docker-mode-${mode}${mode === shown ? " docker-on" : ""}" data-action="barMode" data-mode="${mode}" aria-pressed="${mode === shown}" ${tip(t(`BarMode.${mode}`))} aria-label="${esc(t(`BarMode.${mode}`))}"><i class="fa-solid fa-${BAR_MODE_ICONS[mode]}"></i></button>`).join("")}</nav>`;
}

/** Down its right edge, the pages: the one on show with arrows either side, and a plus for one more. */
function pagesHtml(pages, t) {
  if (!pages) return "";
  const button = (i, text, hint, on = false) => `<button type="button" class="docker-page${on ? " docker-on" : ""}" data-action="barPage" data-page="${i}" aria-pressed="${on}" ${tip(hint.replace("{n}", i + 1))} aria-label="${esc(t("Page.Name").replace("{n}", i + 1))}">${text}</button>`;
  // One button for the pages: the one on show, a click for the next, round and round (right-click goes back).
  const next = (pages.page + 1) % pages.count;
  const back = (pages.page - 1 + pages.count) % pages.count;
  const arrow = (to, icon, hint) => `<button type="button" class="docker-page-arrow" data-action="barPage" data-page="${to}" aria-label="${esc(t(hint))}"><i class="fa-solid fa-chevron-${icon}"></i></button>`;
  const numbers = pages.count > 1 ? `${arrow(back, "up", "Page.Back")}<button type="button" class="docker-page docker-page-turn" data-action="barPage" data-page="${next}" ${tip(t("Page.Turn").replace("{n}", pages.page + 1).replace("{count}", pages.count))} aria-label="${esc(t("Page.Name").replace("{n}", pages.page + 1))}">${pages.page + 1}</button>${arrow(next, "down", "Page.Next")}` : "";
  return `<div class="docker-pages">${numbers}${pages.more ? button(pages.count, `<i class="fa-solid fa-plus"></i>`, t("Page.New")) : ""}</div>`;
}

/**
 * One page of ten slots. They show a picture with the cost and the roll needed, and the name on hover. A slot whose picture
 * doesn't tell it apart shows its name instead.
 */
export function slotsHtml(data, t) {
  const faces = data.hotbar.map((s) => s && slotFace({ now: s.dataset ?? {}, ...s }, data, t));
  const keys = data.hotbar.map((s, i) => s && pictureKey(s.action, s.now ?? s.dataset, faces[i]));
  const named = (i) => !keys[i] || keys.indexOf(keys[i]) !== keys.lastIndexOf(keys[i]);
  const layout = data.iconsOnly ? "docker-compact docker-icons" : data.slotNames ? "docker-names" : "docker-compact";
  const from = (data.pages?.page ?? 0) * 10;
  const slot = (s, i) => {
    const key = data.slotKeys === false ? "" : `<kbd>${(i + 1) % 10}</kbd>`;
    if (!s) return `<a class="docker-hb docker-hb-empty" data-hotbar="${from + i}">${key}<span>${esc(t("DragHere"))}</span></a>`;
    const f = faces[i];
    const next = !f.dim && data.moment !== "wait" && isNextStep(f.label, data.plan);
    const detail = detailOf(s.action, s.now);
    // The reason also goes into the hover: a small slot has little room for it, and "no actions left" is on all of them.
    const why = f.dim ? f.why ?? f.text : "";
    // Pictures only: the roll is on the hover too.
    const roll = data.iconsOnly && !f.dim ? [f.mod, f.need, f.text].filter(Boolean).join(" · ") : "";
    // Only why it can't be used: the clicks are on the wiki.
    const hint = why || "";
    const state = [f.dim ? "docker-dim" : "", f.wait ? "docker-recharging" : "", f.short ? "docker-short" : "", why && why === t("Slot.NoActions") ? "docker-spent-out" : "", next ? "docker-next" : "", f.active ? "docker-active" : "", !data.iconsOnly && named(i) ? `docker-hb-named ${longName(f.label)}`.trim() : ""].filter(Boolean).join(" ");
    const name = f.way ? `${f.label} · ${f.way}` : f.label;
    const hover = detail ? `data-detail="${esc(detail)}" data-rank="${esc(s.now?.rank ?? "")}" data-group="${esc(s.now?.group ?? "")}" data-hint="${esc(hint)}"` : tip([name, f.does, roll, hint].filter(Boolean).join("\n"));
    return `<a class="docker-hb docker-k-${kindOf(s)} ${state}" data-hotbar="${from + i}" draggable="true" data-does="${esc(s.action ?? "")}"${s.now?.alt === undefined ? "" : ` data-alt="${esc(s.now.alt)}"`} ${hover} aria-label="${esc(name)}">${key}${KIND_MARKS[f.kind] ? strikePicture(f) : barPicture(s.action, s.now ?? s.dataset, (s.macro || s.doc) && !f.img ? { ...f, icon: s.doc ? "book-open" : "code" } : f)}<span class="docker-hb-name">${breakable(f.label)}</span>${f.count && !f.dim ? `<span class="docker-hb-count">${esc(f.count)}</span>` : ""}${line(f)}</a>`;
  };
  return `<div class="docker-slots ${layout} ${["wait", "dying"].includes(data.moment) ? "docker-waiting" : ""}${data.pages ? " docker-paged" : ""}">${data.hotbar.map(slot).join("")}${pagesHtml(data.pages, t)}</div>`;
}

function railButton(e, index) {
  const detail = detailOf(e.action, e.dataset);
  const key = index !== null && index < 4 ? `<kbd>⇧${index + 1}</kbd>` : "";
  const row = ["exploration", "rollInit", "recovery"].includes(e.action);
  return `<button type="button" class="${row ? "docker-rail-row" : "docker-hb"} ${e.dim ? "docker-dim" : ""} ${e.active ? "docker-active" : ""}" data-action="${e.action}"${dataset(e.dataset)} ${index === null ? "" : `data-rail="${index}"`} ${detail ? `data-detail="${esc(detail)}"` : `${tip(e.label)}`} ${e.action === "exploration" ? `aria-pressed="${e.active}"` : ""}>${row ? "" : key}${barPicture(e.action, e.dataset, e)}<span class="docker-hb-name">${row ? esc(e.label) : breakable(e.label)}</span>${e.bonus ? `<b>${esc(e.bonus)}</b>` : ""}${line(e)}${e.active ? `<i class="docker-rail-on fa-solid fa-check"></i>` : row ? key : ""}</button>`;
}

function railHtml(data, t) {
  const rail = railOf(data, t);
  if (!rail.entries.length) return "";
  return `<aside class="docker-rail docker-rail-${rail.kind} docker-k-${rail.kind === "explore" ? "exploration" : "reactions"}"><h4>${esc(rail.title)}</h4><div>${rail.entries.map((e, i) => railButton(e, i)).join("")}</div></aside>`;
}

/* ---------- drawers ---------- */

/** `cost`: the actions an area attack takes, shown on its button; an ordinary Strike takes one and shows none. */
function variantButtons(variants, index, next, t, alt = "", grade = null, cost = null) {
  const graded = (v) => (v.index === 0 ? grade : null);
  const hint = (v) => [v.title ?? v.label, graded(v) && gradeText(grade, t)].filter(Boolean).join("\n");
  return `<div class="docker-variants">${variants.map((v) => `<button type="button" ${graded(v) ? `data-scale="${grade.key}"` : ""} class="${next !== null && v.index === next ? "docker-next" : ""}" data-action="strike" data-index="${index}" data-variant="${v.index}" data-alt="${alt}" ${tip(hint(v))}>${esc(v.label)}${glyph(cost ? String(cost) : "")}</button>`).join("")}</div>`;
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
    return `<span class="docker-versatile">${a.compatible.map((c) => `<button type="button" class="${c.id === a.selected ? "docker-on" : ""}" data-action="selectAmmo" data-index="${s.index}" data-ammo="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</span>`;
  }
  const loaded = onlyReload ? "" : `<a class="docker-ammo ${a.loaded ? "" : "docker-ammo-empty"}" data-action="ammoLoaded" data-index="${s.index}" ${tip(t("LoadedHint"))}><i class="fa-solid fa-gun"></i> ${a.loaded}/${a.capacity}</a>`;
  const reloads = a.loaded >= a.capacity ? [] : a.compatible.map((c) => `<button type="button" class="docker-aux docker-reload" data-action="reload" data-index="${s.index}" data-ammo="${esc(c.id)}">${esc(t("Reload"))}${a.compatible.length > 1 ? `: ${esc(c.label)}` : ""}${glyph(a.glyph)}</button>`);
  return loaded + reloads.join("");
}

/** Behind a strike's arrow: ammunition, other ways to use the weapon, its damage type and grip. */
function strikeChoices(s, next, t) {
  const row = (label, html) => (html ? `<div><span>${esc(label)}</span>${html}</div>` : "");
  const alts = (s.altUsages ?? []).filter((alt) => alt.variants.length).map((alt) => row(alt.label, `<span class="docker-alt">${variantButtons(alt.variants, s.index, alt.area ? null : next, t, alt.index, null, alt.area?.cost)}${alt.hasDamage ? damageButtons(s.index, t, alt.index, alt.formulas) : ""}</span>`)).join("");
  const versatile = (s.versatile ?? []).length
    ? `<span class="docker-versatile">${s.versatile.map((v) => `<button type="button" class="${v.selected ? "docker-on" : ""}" data-action="versatile" data-index="${s.index}" data-value="${esc(v.value)}"><i class="fa-solid fa-${esc(v.glyph)}"></i> ${esc(v.label)}</button>`).join("")}</span>`
    : "";
  // Reloading is in the row for ammunition.
  const hands = auxButtons(s).filter((a) => !(s.ammo && a.annotation === "reload"));
  return row(t("Choices.Ammo"), ammoTools(s, t)) + alts + row(t("Choices.Type"), versatile) + row(t("Choices.Hands"), hands.map((a) => auxButton(s, a)).join(""));
}

/** Lines a row reaches over when it is open: its choices stand two to a line. */
const rowSpan = (choices) => 1 + Math.ceil(choices.split("<div><span>").slice(1).length / 2);

const moreButton = (key, open, t) => `<button type="button" class="docker-more" data-action="strikeMore" data-index="${esc(key)}" aria-expanded="${open}" aria-label="${esc(t("Choices.Hint"))}"><i class="fa-solid fa-chevron-${open ? "up" : "down"}"></i></button>`;

/** An elemental blast: a line for each way to use it, how many actions it takes under its name, and its damage type and infusions behind the arrow. */
function blastRow(b, next, t, ui) {
  const open = ui.openStrike === `blast:${b.element}`;
  const element = `data-element="${esc(b.element)}"`;
  const line = (way) => {
    const melee = way.ranged ? "" : "1";
    const at = `${element} data-melee="${melee}"`;
    const kind = way.ranged ? "ranged" : "melee";
    const f = way.formulas ?? {};
    const reach = way.reach ? `<small>${way.reach} ${esc(t("Range.Unit"))}</small>` : "";
    const full = way.ranged && b.range ? tip(b.range) : "";
    return `<div class="docker-blast-way"><span class="docker-blast-kind docker-kind-${kind}" data-blast-drag="${esc(b.element)}" data-melee="${melee}" ${full}><i class="fa-solid fa-${KIND_MARKS[kind]}"></i><b>${esc(way.label)}</b>${reach}</span>
      <div class="docker-variants">${way.variants.map((v) => `<button type="button" class="${v.index === next ? "docker-next" : ""}" data-action="blast" ${at} data-variant="${v.index}" ${v.title ? tip(v.title) : ""}>${esc(v.label)}</button>`).join("")}</div><div class="docker-damage"><button type="button" data-action="blastDamage" ${at} aria-label="${esc(t("Damage"))}"${formulaTip(f.damage)}>${esc(f.damage ?? t("Damage"))}</button><button type="button" class="docker-crit" data-action="blastDamage" ${at} data-critical="1"${formulaTip(f.critical)}>${esc(t("Critical"))}</button></div></div>`;
  };
  const row = (label, html) => (html ? `<div><span>${esc(label)}</span>${html}</div>` : "");
  const pick = (buttons) => (buttons.length > 1 ? `<span class="docker-versatile">${buttons.join("")}</span>` : "");
  // The sheet's own choices for a blast: how many actions, and what an infusion adds.
  const toggle = (x, text, name = "") => `<button type="button" class="${x.selected ? "docker-on" : ""}" data-action="blastToggle" data-domain="${esc(x.domain)}" data-option="${esc(x.option)}" data-item="${esc(x.item)}" data-value="${esc(x.value)}"${name ? ` aria-label="${esc(name)}"` : ""}>${text}</button>`;
  const choices = b.ready ? row(t("Choices.Type"), pick(b.types.map((x) => `<button type="button" class="${x.selected ? "docker-on" : ""}" data-action="blastType" ${element} data-value="${esc(x.value)}">${x.icon ? `<i class="fa-solid fa-${esc(x.icon)}"></i> ` : ""}${esc(x.label)}</button>`)))
    + (b.infusions ?? []).map((x) => row(x.label, pick(x.options.map((o) => toggle(o, esc(o.label)))))).join("")
    + (b.infuser ? row(t("Choices.Infusion"), `<button type="button" class="docker-aux" data-action="infuse" data-id="${esc(b.infuser.id)}">${esc(b.infuser.label)}${glyph("F")}</button>`) : "") : "";
  const costs = b.ready && b.costs.length > 1 ? `<span class="docker-versatile docker-blast-cost" role="group" aria-label="${esc(t("Choices.Actions"))}">${b.costs.map((c) => toggle(c, glyph(c.value), c.value)).join("")}</span>` : glyph(b.glyph);
  const channel = b.channel ? `<button type="button" class="docker-go" data-action="itemAction" data-id="${esc(b.channel.id)}">${esc(b.channel.label)}${glyph("1")}</button>` : `<span class="docker-strike-dmg">${esc(t("Slot.ChannelFirst"))}</span>`;
  return `<div class="docker-strike docker-blast ${b.ready ? "" : "docker-unready"} ${open ? "docker-open" : ""}"${open && choices ? ` style="grid-row: span ${rowSpan(choices)}"` : ""}>
    ${picture(b.img, KIND_ICONS.blastAny)}
    <div class="docker-strike-name" data-blast-drag="${esc(b.element)}"><b>${esc(b.label)}</b><small>${costs}</small></div>
    ${choices ? moreButton(`blast:${b.element}`, open, t) : ""}
    <div class="docker-strike-does">${b.ready ? b.ways.map(line).join("") : channel}</div>
    ${open && choices ? `<div class="docker-strike-tools">${choices}</div>` : ""}
  </div>`;
}

function strikes(data, t, ui) {
  const blasts = data.blasts ?? [];
  if (!data.strikes.length && !blasts.length) return `<p class="docker-empty-note">${esc(t("Empty.Strikes"))}</p>`;
  const next = data.economy ? Math.min(2, data.economy.attacks ?? 0) : null;
  return `<div class="docker-strikes">${blasts.map((b) => blastRow(b, next, t, ui)).join("")}${data.strikes.map((s) => {
    const open = ui.openStrike === s.index;
    const choices = strikeChoices(s, next, t);
    // Opened, it reaches over the rows below, and the others fill in around it.
    const tall = open && choices ? rowSpan(choices) : 0;
    // A weapon that isn't in hand leads with drawing it; an empty one with loading it.
    const draw = s.ready === false ? s.auxiliary?.[readyingIndex(s.auxiliary, s.hands)] : null;
    const reload = !draw && s.ammo?.requiresReload && !s.ammo.loaded && s.ammo.compatible.length ? ammoTools(s, t, true) : "";
    const traits = [...(s.weaponTraits ?? []), ...(s.traits ?? [])].filter((trait, at, all) => trait.slug !== "attack" && all.findIndex(({ slug }) => slug === trait.slug) === at).slice(0, 4).map((trait) => `<span class="docker-trait" ${trait.description ? `data-tooltip="${esc(trait.description)}" data-tooltip-direction="UP"` : ""}>${esc(trait.label ?? trait)}</span>`).join("");
    return `<div class="docker-strike ${s.ready === false || s.expired ? "docker-unready" : ""} ${open ? "docker-open" : ""}"${tall ? ` style="grid-row: span ${tall}"` : ""}>
    ${picture(s.img, KIND_ICONS.strikeAny, `data-detail="strike:${s.index}"`)}
    <div class="docker-strike-name" data-detail="strike:${s.index}" data-strike-drag="${s.index}"><b>${esc(s.label)}</b><small>${s.expired ? `<span class="docker-expired">${esc(t("Alchemy.Expired"))}</span>` : ""}${traits}</small></div>
    ${choices ? moreButton(s.index, open, t) : ""}
    <div class="docker-strike-does">${draw ? `${auxButton(s, draw, "docker-go")}${s.formulas?.damage ? `<span class="docker-strike-dmg">${esc(s.formulas.damage)}</span>` : ""}` : `${variantButtons(s.variants, s.index, s.area ? null : next, t, "", s.grade, s.area?.cost)}${reload}${s.hasDamage ? damageButtons(s.index, t, "", s.formulas) : ""}`}</div>
    ${open && choices ? `<div class="docker-strike-tools">${choices}</div>` : ""}
  </div>`;
  }).join("")}</div>`;
}

const BASIC_GROUPS = [
  ["Movement", ["stride", "step", "leap", "crawl", "stand", "drop-prone", "fly", "burrow", "mount"]],
  ["Combat", ["take-cover", "raise-a-shield", "ready", "delay", "aid", "point-out", "avert-gaze"]],
  ["Hands", ["interact", "release", "sustain", "dismiss"]],
];

const card = ({ action, attrs, img, icon = null, slug = "", name, sub = "", cost = "", cls = "", detail = "" }) => `<button type="button" class="docker-card ${cls}" data-action="${action}" data-detail="${esc(detail)}" ${attrs}>
  ${art({ img, icon, slug })}<span class="docker-card-name"><b>${sub ? esc(name) : breakable(name)}</b>${sub ? `<small>${sub}</small>` : ""}</span>${cost}</button>`;

/** A group of tiles with its name on the left, so the name costs no line of its own. */
const group = (name, cards, cls = "") => `<div class="docker-group"><div class="docker-group-name">${name}</div><div class="docker-grid ${cls}">${cards.join("")}</div></div>`;

const more = (action, label) => `<button type="button" class="docker-skills-more" data-action="${action}">${esc(label)}</button>`;

/** PF2e Toolbelt's Hero Actions: a card each, then drawing, discarding, trading and (for the GM) giving. */
function heroSection(hero, t, section) {
  if (!hero) return "";
  const why = hero.noPoint ? t("HeroActions.NoPoint") : hero.discard ? t("HeroActions.MustDiscard") : "";
  const hint = [why, t("HeroActions.Hint")].filter(Boolean).join("\n");
  const cards = hero.actions.map((a) => card({
    action: "heroAction", attrs: `data-uuid="${esc(a.uuid)}" data-hint="${esc(hint)}"`, detail: `hero:${a.uuid}`, icon: "diamond", name: a.name, cls: hero.usable ? "" : "docker-expended",
  }));
  const tool = (action, icon, label) => card({ action, attrs: "", icon, name: label, cls: "docker-hero-tool" });
  if (hero.actions.length) cards.push(tool("heroHand", "layer-group", t("HeroActions.Hand")));
  if (hero.draw) cards.push(tool("heroDraw", "plus", `${t("HeroActions.Draw")} (${hero.draw})`));
  if (hero.discard) cards.push(tool("heroDiscard", "trash", `${t("HeroActions.Discard")} (${hero.discard})`));
  if (hero.canTrade) cards.push(tool("heroTrade", "right-left", t("HeroActions.Trade")));
  if (hero.isGM) cards.push(tool("heroGive", "gift", t("HeroActions.Give")));
  return section(t("HeroActions.Title"), cards);
}

const fill = (text, values) => Object.entries(values).reduce((out, [key, value]) => out.replaceAll(`{${key}}`, value), text);

/**
 * Battle Medicine and Treat Wounds: what the target is to it (on the card, greyed when it can't take it), and who is
 * immune (the hover's Immune block, details.js). `m`: battleStatus. `kind`: "Battle" or "Treat".
 */
function medicineMarks(m, t, kind) {
  if (!m) return { attrs: "", sub: "", out: false };
  const left = (seconds) => {
    const time = shortLeft(seconds);
    return time ? fill(t(time.unit === "h" ? "BattleLeftH" : "BattleLeftMin"), { n: time.n }) : "";
  };
  const target = m.target;
  const sub = target ? fill(t(!target.immune ? "BattleCan" : target.can ? "BattleMedic" : "BattleImmuneTo"), { time: left(target.left) }).trim() : "";
  const note = !m.immune.length ? t(`${kind}Nobody`) : m.medic ? t("BattleMedicNote") : "";
  const immune = JSON.stringify(m.immune.map((p) => ({ name: p.name, img: p.img, time: left(p.left) })));
  return { attrs: ` data-medic-note="${esc(note)}" data-medic-immune="${esc(immune)}"`, sub, out: Boolean(target && !target.can) };
}

function actions(data, t, ui = {}) {
  const battle = (a) => medicineMarks(a.medicine, t, "Battle");
  const treat = (a) => medicineMarks(a.slug === "treat-wounds" ? data.treatWounds : null, t, "Treat");
  const ownCard = (a) => card({ action: "itemAction", attrs: `data-id="${esc(a.id)}"${battle(a).attrs}`, detail: `item:${a.id}`, img: a.img, name: a.name, sub: battle(a).sub ? esc(battle(a).sub) : a.recharge ? `<em class="docker-warn-text">${esc(fill(t(a.recharge.left === 1 ? "Slot.Round" : "Slot.Rounds"), { n: a.recharge.left }))}</em>` : a.frequency?.max ? `${a.frequency.value}/${a.frequency.max}` : "", cls: a.recharge || (a.frequency?.max && !a.frequency.value) || battle(a).out ? "docker-expended" : "", cost: glyph(a.glyph) });
  const basicCard = (a) => {
    const marks = treat(a);
    return card({ action: "basicAction", attrs: `data-slug="${esc(a.slug)}"${marks.attrs}`, detail: `action:${a.slug}`, img: a.img, slug: a.slug, name: a.name, sub: esc(marks.sub), cls: marks.out ? "docker-expended" : "", cost: glyph(a.glyph) });
  };
  const section = (title, cards) => (cards.length ? group(`<h4>${esc(title)}</h4>`, cards) : "");

  // Your own actions in one group, the cheapest first: every tile shows its cost.
  const order = ["1", "1 or 2", "1 to 3", "2", "2 or 3", "3", "R", "F"];
  const place = (x) => (x.glyph ? order.indexOf(x.glyph) + 1 || order.length : order.length + 1);
  // Reactions are beside the bar, except while that panel shows something else.
  const elsewhere = railOf(data, t).kind === "reactions";
  const passiveCard = (p) => card({ action: "itemAction", attrs: `data-id="${esc(p.id)}"`, detail: `item:${p.id}`, img: p.img, name: p.name, sub: p.radius ? `${p.radius} ft` : "", cls: `docker-passive${p.aura ? " docker-aura" : ""}` });
  // Always on: under the actions, so the tab still shows what a monster can do at a glance.
  const own = section(t(hasAbilities(data) ? "Tabs.abilities" : "YourActions"), ownActions(data).filter((a) => !elsewhere || a.glyph !== "R").sort((x, y) => place(x) - place(y)).map(ownCard))
    + section(t("Groups.Passives"), (data.passives ?? []).map(passiveCard))
    + heroSection(data.heroActions, t, section);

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

const PREP_KINDS = ["prepared", "flexible", "spontaneous", "innate", "focus"];

/** "Prepared · DC 21 · Attack +11": how a spellcasting entry casts, from entryStats(). `t` reads Dock words. */
export function entryLabel({ kind, dc, mod }, t) {
  return [PREP_KINDS.includes(kind) ? t(`Details.Prep.${kind}`) : "", Number.isFinite(dc) ? `${t("Details.DC")} ${dc}` : "", Number.isFinite(mod) ? `${t("Details.Attack")} ${signed(mod)}` : ""]
    .filter(Boolean).join(" · ");
}

function spells(data, t, ui = {}) {
  const view = pickedView(ui.spellView, data);
  if (view?.key === "activations") return activations(view.list, data, t);
  if (!view) return `<p class="docker-empty-note">${esc(t("Empty.Spells"))}</p>`;
  // Every entry is named, the only one too: a spell's DC is its entry's.
  const heading = (entry) => { const facts = entryLabel(entry, t); return `<h4 class="docker-spell-entry">${esc(entry.name)}${facts ? `<small>${esc(facts)}</small>` : ""}</h4>`; };
  return view.list.map((entry) => `${heading(entry)}${entry.groups.map((rank) => group(`<b>${esc(rank.label)}</b>${rank.uses ? `<span class="docker-spell-slots">${Array.from({ length: rank.uses.max }, (_, i) => `<a class="docker-slot ${i < rank.uses.value ? "docker-full" : ""}" data-action="spellSlot" data-entry="${esc(entry.id)}" data-kind="${rank.uses.kind}" data-rank="${esc(rank.uses.rank ?? "")}" data-index="${i}" data-value="${rank.uses.value}"></a>`).join("")}</span>${rank.uses.kind === "focus" && rank.uses.value < rank.uses.max && data.moment === "explore" ? `<button type="button" class="docker-refocus" data-action="refocus" ${tip(t("RefocusHint"))}><i class="fa-solid fa-spa"></i>${esc(t("Refocus"))}</button>` : ""}` : ""}`, rank.spells.map((s) => {
    const f = spellFace(s, rank, data, t);
    const plain = s.uses && !s.save && !f.dim; // the bar's "1 left", which the count beside it says
    const does = f.mod ? `<b>${esc(f.mod)}</b> ${needHtml(f.need)}` : f.text && !plain ? `<span class="${f.good ? "docker-good" : ""}">${esc(f.text)}</span>` : "";
    const sub = [does, s.uses ? `<span class="docker-uses">${s.uses.value}/${s.uses.max}</span>` : ""].filter(Boolean).join(" · ");
    return card({
      action: "spell",
      attrs: `data-entry="${esc(entry.id)}" data-id="${esc(s.id)}" data-rank="${esc(s.rank ?? "")}" data-group="${esc(rank.id)}" data-slot="${s.slot}" data-prepared="${s.prepared ? 1 : ""}" data-expended="${s.expended ? 1 : ""}"`,
      cls: s.expended ? "docker-expended" : "",
      detail: `item:${s.id}`, sub, img: s.img, name: s.name,
      cost: s.cost ? glyph(s.glyph) : s.glyph ? `<span class="docker-cost-text">${esc(s.glyph)}</span>` : "",
    });
  }), "docker-grid-wide")).join("")}`).join("");
}

const ACTIVATION_KINDS = ["scroll", "wand", "spell-gem"];

/**
 * Spells to cast from an item: a click casts it, which uses the scroll up or the wand for today; one that isn't in hand
 * is drawn first. The card on hover is the spell's, and says which item it is from.
 */
function activations(list, data, t) {
  // One DC for all, as a rule: said once. Otherwise each spell's card has its own.
  const [first] = list;
  const facts = list.every(({ stats }) => stats?.dc === first.stats?.dc && stats?.mod === first.stats?.mod) ? entryLabel({ ...first.stats }, t) : "";
  const cards = (kind) => list.filter((a) => (ACTIVATION_KINDS.includes(a.kind) ? a.kind : "other") === kind).map((a) => {
    const f = spellFace(a, null, data, t);
    // Its roll can wait until it is in hand: the line has no room for both.
    const does = a.used ? esc(t("Slot.Used")) : !a.held ? "" : f.mod ? `<b>${esc(f.mod)}</b> ${needHtml(f.need)}` : a.save ? `<span class="${f.good ? "docker-good" : ""}">${esc(f.text)}</span>` : "";
    const left = a.uses ? `${a.uses.value}/${a.uses.max}` : a.quantity > 1 ? `×${a.quantity}` : "";
    const sub = [a.held ? "" : `<span class="docker-draw">${esc(t("Activations.Draw"))}</span>`, does, a.rank ? esc(t("Activations.Rank").replace("{n}", a.rank)) : "", left ? `<span class="docker-uses">${left}</span>` : ""].filter(Boolean).join(" · ");
    return card({
      action: "consumable",
      attrs: `data-id="${esc(a.id)}"${a.held ? "" : ` data-draw="1" data-hint="${esc(t("Activations.DrawHint"))}"`}`,
      cls: a.used ? "docker-expended" : "", detail: `cast:${a.id}`, sub, img: a.img, name: a.name,
      cost: a.cost ? glyph(a.glyph) : a.glyph ? `<span class="docker-cost-text">${esc(a.glyph)}</span>` : "",
    });
  });
  return `<h4 class="docker-spell-entry">${esc(t("SpellViews.activations"))}${facts ? `<small>${esc(facts)}</small>` : ""}</h4>${[...ACTIVATION_KINDS, "other"].map((kind) => [kind, cards(kind)]).filter(([, found]) => found.length)
    .map(([kind, found]) => group(`<b>${esc(t(`Activations.${kind}`))}</b>`, found, "docker-grid-wide")).join("")}`;
}

/** A tab's own tabs, on the row where the Skills tab has its filters. */
const viewTabs = (kind, action, views, now) => `<div class="docker-skill-picks docker-k-${kind} docker-views">${views.map(([key, name]) => `<button type="button" class="docker-skill-pick" data-action="${action}" data-group="${key}" aria-pressed="${key === now}">${esc(name)}</button>`).join("")}</div>`;

/** The Inventory tab's, for a creature with Quick Alchemy. */
const gearTabs = (data, t, ui) => (data.alchemy ? viewTabs("inventory", "gearView", ["items", "alchemy"].map((key) => [key, t(`GearViews.${key}`)]), ui.gearView === "alchemy" ? "alchemy" : "items") : "");

/** The Spells tab's; none when there is only one. */
function spellTabs(data, t, ui) {
  const views = spellViews(data);
  if (views.length < 2) return "";
  const now = pickedView(ui.spellView, data).key;
  return viewTabs("spells", "spellView", views.map(({ key }) => [key, t(`SpellViews.${key}`)]), now);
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
// Attack actions take the multiple attack penalty; the chip shows it once it applies.
const MAP_STEPS = ["", "−5", "−10"];

/** One thing a skill is for: its cost, then the roll needed against the target, or the bonus while that isn't known. */
function skillAction(a, labels, t, data = {}) {
  const marks = medicineMarks(a.slug === "treat-wounds" ? data.treatWounds : null, t, "Treat");
  const penalty = a.map ? `<span class="docker-map-tag" ${tip(t("MapApplies"))}>${MAP_STEPS[a.map]}</span>` : "";
  const cls = `${a.untrained ? " docker-untrained" : ""}${a.hidden ? " docker-hidden-act" : ""}${marks.out ? " docker-medic-out" : ""}`;
  const hint = [a.statistic ? `${labels.get(a.statistic)} ${a.mod}` : "", t("SkillActHint")].filter(Boolean).join(" · ");
  return `<button type="button" class="docker-chip docker-skill-act${cls}" data-action="basicAction" data-slug="${esc(a.slug)}"${a.statistic ? ` data-statistic="${esc(a.statistic)}"` : ""} data-detail="action:${esc(a.slug)}"${a.attack ? ` data-attack="1"` : ""} data-label="${esc(a.name)}" data-hint="${esc(hint)}"${marks.attrs}><span class="docker-chip-name">${esc(a.name)}</span>${glyph(a.glyph)}${penalty}${marks.sub ? `<small class="docker-medic-tag">${esc(marks.sub)}</small>` : ""}${a.mod ? `<b>${needHtml(a.need) || esc(a.mod)}</b>` : ""}</button>`;
}

/**
 * The skills on one line, the best first: a click on the name filters the list, anywhere else rolls. What doesn't fit
 * waits behind the button at its end (fitSkills in ui/skill-tab.js), with the untrained ones.
 */
function skillStrip(data, t, ui, by) {
  if (ui.hideSkillStrip) return `<button type="button" class="docker-skill-unfold" data-action="skillStrip"><i class="fa-solid fa-caret-down"></i> ${esc(t("ShowSkillStrip"))}</button>`;
  const abilities = hasAbilities(data);
  const open = Boolean(abilities ? ui.untrained : ui.showUntrained);
  const best = (list) => [...list].sort((a, b) => b.mod - a.mod);
  const other = best(data.skills.filter((s) => isUntrained(s, data)));
  const named = (key, name) => tip(t(key).replace("{name}", name));
  const chip = ({ action = "skill", slug, label, mod, grade, rank = null, untrained = false }) => {
    const on = by === slug;
    const cls = `${rank === null ? "" : ` docker-rank-${RANKS[rank] ?? "U"}`}${untrained ? " docker-untrained" : ""}${on ? " docker-on" : ""}`;
    return `<span class="docker-skill${cls}" data-action="${action}" data-slug="${esc(slug)}" data-label="${esc(label)}"><button type="button" class="docker-skill-by" data-action="skillBy" data-skill="${esc(slug)}" aria-pressed="${on}" ${on ? "" : named("SkillOnly", label)}>${esc(label)}</button><b${mark(grade, t) || ` ${named("SkillRoll", label)}`}>${signed(mod)}</b></span>`;
  };
  const ofSkill = (s) => chip({ slug: s.slug, label: s.label, mod: s.mod, rank: abilities ? null : s.rank ?? 0, untrained: isUntrained(s, data), grade: data.statScale?.skills?.[s.slug] });
  const line = [
    chip({ action: "perception", slug: "perception", label: t("Perception"), mod: data.perception, grade: data.statScale?.perception }),
    ...best(data.skills.filter((s) => !isUntrained(s, data))).map(ofSkill),
    ...other.filter((s) => open || s.slug === by).map(ofSkill),
  ].join("");
  const rest = `<button type="button" class="docker-skill-rest" data-action="untrained" data-more="${other.length}" aria-expanded="${open}"${open || other.length ? "" : " hidden"} ${open ? "" : tip(t("ShowRestSkills"))}>${open ? esc(t("ShowFewerSkills")) : `+${other.length}`}</button>`;
  return `<div class="docker-skill-strip${open ? " docker-open" : ""}"><div class="docker-skill-line">${line}</div>${rest}<button type="button" class="docker-skill-away" data-action="skillStrip" ${tipName(t("HideSkillStrip"))}><i class="fa-solid fa-caret-up"></i></button></div>`;
}

/**
 * The skills on top, then what they are for (domain/skills.js): every group from a new line in its own colour, or only
 * what the tab is filtered to.
 */
function skills(data, t, ui = {}) {
  const filter = pickedFilter(ui.skillPick, data);
  const by = filterSkill(filter);
  const { groups } = skillGroups(data, { all: ui.allSkills, az: ui.skillsAz, skill: by });
  const labels = new Map([["perception", t("Perception")], ...data.skills.map((s) => [s.slug, s.label])]);
  const on = groups.filter((g) => by || !filter || g.key === filter);
  const waiting = on.reduce((sum, g) => sum + g.folded, 0);
  const mod = by === "perception" ? data.perception : data.skills.find((s) => s.slug === by)?.mod;
  const first = by ? `<button type="button" class="docker-chip docker-skill-first" data-action="${by === "perception" ? "perception" : "skill"}" data-slug="${esc(by)}" data-label="${esc(labels.get(by))}"><span class="docker-chip-name">${esc(t("SkillRoll").replace("{name}", labels.get(by)))}</span><b>${signed(mod)}</b></button>` : "";
  const list = [
    first,
    ...on.filter((g) => g.actions.length).map((g) => `<div class="docker-skill-group docker-sg-${g.key}" data-group="${g.key}">${g.actions.map((a) => skillAction(a, labels, t, data)).join("")}</div>`),
    waiting ? more("allSkills", ui.allSkills ? t("ShowFewerSkills") : `${t("ShowMoreSkills")} (${waiting})`) : "",
    data.skillLayout ? more("skillsReset", t("SkillsReset")) : "",
  ].join("");
  return `<div class="docker-skills">${skillStrip(data, t, ui, by)}<div class="docker-skill-acts${filter ? "" : " docker-every"}">${list}</div></div>`;
}

/** The groups' names to filter by, on a row between the window and the tabs: there they neither scroll nor move. An action can be dropped on one. */
function skillFilters(data, t, ui) {
  const filter = pickedFilter(ui.skillPick, data);
  const names = skillGroups(data).groups.map(({ key }) => `<button type="button" class="docker-skill-pick docker-skill-group docker-sg-${key}" data-action="skillGroup" data-group="${key}" aria-pressed="${key === filter}">${esc(t(`SkillGroups.${key}`))}</button>`).join("");
  return names ? `<div class="docker-skill-picks docker-k-skills">${names}</div>` : "";
}

/** Coins, bulk against the limit and invested items, above the gear. */
function purse({ coins, bulk, invested, givesCoins }, t, more = "") {
  const part = (cls, hint, html) => `<span class="${cls}" ${tip(hint)}>${html}</span>`;
  const of = (key, value, max) => `${esc(t(`Gear.${key}`))} <b>${esc(value)}</b> / ${max}`;
  const money = (html) => (givesCoins ? `<button type="button" class="docker-coins" data-action="giveCoins" ${tip(t("Gear.GiveCoins"))}>${html}</button>` : part("docker-coins", t("Gear.Coins"), html));
  const html = [
    coins.length ? money(`<i class="fa-solid fa-coins"></i>${coins.map((c) => `<b>${amount(c.value)}</b> ${esc(t(`Gear.Unit.${c.unit}`))}`).join(" ")}`) : "",
    bulk ? part(bulk.over ? "docker-bad" : bulk.encumbered ? "docker-warn" : "", t(bulk.over ? "Gear.OverHint" : bulk.encumbered ? "Gear.EncumberedHint" : "Gear.BulkHint").replace("{limit}", bulk.limit).replace("{max}", bulk.max), of("Bulk", bulk.value, bulk.limit)) : "",
    invested ? part(invested.over ? "docker-bad" : "", t("Gear.InvestedHint"), of("Invested", invested.value, invested.max)) : "",
  ].join("");
  return html || more ? `<div class="docker-purse">${html}${more}</div>` : "";
}

const CARRY_ICONS = { worn: "shirt", stowed: "box", dropped: "grip-lines", implanted: "plug" };
/** Held in one hand, or in two: a second fist beside the first (docker.css). */
export const heldIcon = (hands) => (hands === 2 ? "hand-back-fist docker-two-hands" : "hand-back-fist");
const carryIcon = (i) => (i.carry === "held" ? heldIcon(i.hands) : CARRY_ICONS[i.carry] ?? "shirt");

/** One thing carried: a click uses a consumable and moves anything else; the small buttons stand beside it. */
function gearItem(i, group, t) {
  const sub = [i.expired ? `<span class="docker-bad">${esc(t("Alchemy.Expired"))}</span>` : "", i.broken ? `<span class="docker-bad">${esc(t("Gear.Broken"))}</span>` : "", i.hp ? `<span class="${i.broken ? "docker-bad" : "docker-warn"}">${esc(t("Gear.Hp").replace("{n}", i.hp.value).replace("{max}", i.hp.max))}</span>` : "", i.carry === "held" ? esc(t(i.hands === 2 ? "Gear.TwoHands" : "Gear.OneHand")) : "", i.uses ? `${i.uses.value}/${i.uses.max}` : ""].filter(Boolean).join(" · ");
  // Bulk beside the amount, so a long name still fits in two rows and the picture stays whole.
  // On the weight when it fits there (L, 1, 4L); a longer one, a container's, beside it.
  const on = String(i.bulk ?? "").length <= 2;
  const label = `aria-label="${esc(`${t("Gear.Bulk")} ${i.bulk}`)}"`;
  // With an amount, a badge on its corner; alone, on a small weight (beside it when too long for it).
  const bulk = !i.bulk ? ""
    : i.countable ? `<span class="docker-bulk docker-bulk-badge" ${label}>${esc(i.bulk)}</span>`
      : `<span class="docker-bulk${on ? " docker-bulk-on" : ""}" ${label}><i class="fa-solid fa-weight-hanging"></i>${on ? `<b>${esc(i.bulk)}</b>` : esc(i.bulk)}</span>`;
  const id = `data-id="${esc(i.id)}"`;
  const main = card({ action: i.usable ? "consumable" : "carry", attrs: id, detail: `item:${i.id}`, img: i.img, icon: i.usable ? KIND_ICONS.consumable : "suitcase", name: i.name, sub, cls: i.usable && !i.quantity ? "docker-expended" : "", cost: glyph(i.glyph) });
  const invest = i.invested === null ? "" : `<button type="button" class="docker-gear-btn ${i.invested ? "docker-on" : ""}" data-action="invest" ${id} aria-pressed="${i.invested}" ${tip(t(i.invested ? "Gear.Uninvest" : "Gear.Invest"))} aria-label="${esc(t(i.invested ? "Gear.Uninvest" : "Gear.Invest"))}: ${esc(i.name)}"><i class="fa-${i.invested ? "solid" : "regular"} fa-gem"></i></button>`;
  const quantity = i.countable ? `<input type="number" class="docker-qty-input" min="0" step="1" value="${i.quantity}" ${id} aria-label="${esc(t("Details.Quantity"))}: ${esc(i.name)}">` : "";
  const mend = i.mend ? `<button type="button" class="docker-gear-btn docker-mend" data-action="repair" ${id} ${tip(t("Repair"))} aria-label="${esc(t("Repair"))}: ${esc(i.name)}"><i class="fa-solid fa-hammer"></i></button>` : "";
  const identify = i.identify ? `<button type="button" class="docker-gear-btn docker-identify" data-action="identify" ${id} ${tip(t("Gear.Identify"))} aria-label="${esc(t("Gear.Identify"))}: ${esc(i.name)}"><i class="fa-solid fa-magnifying-glass"></i></button>` : "";
  // Everything else opens the same menu with a click on its name; for a consumable this is the way there.
  const move = i.usable ? `<button type="button" class="docker-gear-btn" data-action="carry" ${id} ${tip(t("Gear.Move"))} aria-label="${esc(t("Gear.Move"))}: ${esc(i.name)}"><i class="fa-solid fa-${group.kind === "container" ? "box" : carryIcon(i)}"></i></button>` : "";
  // Without an amount the bulk keeps the same corner, as if one were there.
  const amount = quantity || bulk ? `<span class="docker-amount${quantity ? "" : " docker-no-qty"}">${quantity}${bulk}</span>` : "";
  return `<div class="docker-item" data-name="${esc(i.name)}" data-kind="${esc(i.kind ?? "")}"${i.unknown ? " data-unknown" : ""}>${main}${mend}${identify}${invest}${amount}${move}</div>`;
}

/** A number the way the language writes it. Some language modules use codes the browser doesn't accept. */
function amount(value) {
  try {
    return value.toLocaleString(globalThis.game?.i18n?.lang ?? "en");
  } catch {
    return value.toLocaleString("en");
  }
}

/** Everything carried, by where it is; or what Quick Alchemy can make. */
function inventory(data, t, ui = {}) {
  if (data.alchemy && ui.gearView === "alchemy") return alchemy(data.alchemy, t);
  const gear = data.gear;
  const top = purse(gear, t, gearFilterHtml(gear.groups, t));
  if (!gear.groups.length) return `${top}<p class="docker-empty-note">${esc(t("Empty.Inventory"))}</p>`;
  // A group is as many columns wide as it has things, so small ones share a row.
  const groups = gear.groups.map((g) => `<section class="docker-gear-group" style="--n: ${Math.max(1, g.items.length)}"><header><h4>${esc(g.name ?? t(`Gear.Place.${g.kind}`))}</h4>${g.capacity ? `<small>${esc(g.capacity)}</small>` : ""}</header>${g.items.map((i) => gearItem(i, g, t)).join("")}</section>`);
  return `${top}<div class="docker-gear">${groups.join("")}</div>${gearNone(t)}`;
}

/**
 * Quick Alchemy: a click makes one, for a vial and an action. What was made is on top, to use from here; a bomb is
 * thrown from the Strikes tab.
 */
function alchemy(a, t) {
  if (!a.groups) return "";
  const { vials } = a;
  const count = vials ? `<span class="${vials.value ? "" : "docker-warn"}"><i class="fa-solid fa-flask"></i>${esc(vials.label)} <b>${vials.value}</b> / ${vials.max}</span>` : "";
  const second = a.second === null ? "" : `<button type="button" class="docker-brew-btn" data-action="brewSecond" aria-pressed="${a.second}" ${tip(t("Alchemy.SecondHint"))}><i class="fa-solid fa-clone"></i>${esc(t("Alchemy.Second"))}</button>`;
  const clear = a.expired ? `<button type="button" class="docker-brew-btn" data-action="brewClear" ${tip(t("Alchemy.ClearHint"))}><i class="fa-solid fa-trash"></i>${esc(t("Alchemy.Clear").replace("{n}", a.expired))}</button>` : "";
  const top = `<div class="docker-purse docker-brew-top">${count}<span>${esc(t("Alchemy.Level").replace("{n}", a.level))}</span>${second}${clear}</div>`;
  const heading = (key) => `<b>${esc(t(`Alchemy.${key}`))}</b>`;
  // The second of a Double Brew is part of the action already taken.
  const cost = (g) => (a.second ? "" : glyph(g));
  const thrown = (i) => card({ action: "dockTab", attrs: 'data-tab="strikes"', detail: `item:${i.id}`, img: i.img, icon: "bomb", name: i.name, sub: i.expired ? `<span class="docker-bad">${esc(t("Alchemy.Expired"))}</span>` : esc(t("Alchemy.Throw")) });
  const made = a.made.length ? group(heading("Made"), a.made.map((i) => (i.weapon ? thrown(i) : gearItem(i, { kind: "held" }, t))), "docker-grid-wide") : "";
  const free = a.vial ? group(heading("Free"), [card({ action: "brewVial", attrs: `data-by="${esc(a.vial.by)}"`, detail: `formula:${a.vial.uuid}`, img: a.vial.img, icon: "flask", name: t("Alchemy.QuickVial"), sub: esc(t("Alchemy.QuickVialSub")), cost: cost(a.vial.glyph) })], "docker-grid-wide") : "";
  const groups = a.groups.map(({ kind, items }) => group(heading(`Kind.${kind}`), items.map((f) => card({
    action: "brew", attrs: `data-by="${esc(f.by)}" data-uuid="${esc(f.uuid)}"`, detail: `formula:${f.uuid}`, img: f.img, icon: "flask", name: f.name,
    sub: esc([t("Alchemy.ItemLevel").replace("{n}", f.level), f.batch > 1 ? `×${f.batch}` : ""].filter(Boolean).join(" · ")), cost: cost(f.glyph), cls: f.none ? "docker-expended" : "",
  })), "docker-grid-wide")).join("");
  return `${top}${made}${free}${groups || `<p class="docker-empty-note">${esc(t("Alchemy.Empty"))}</p>`}`;
}

/**
 * This user's macro bar (ui/macros.js), all pages. Foundry's own is hidden while the dock has this tab. The free
 * slots and empty pages are drawn in their places but only show while a macro is dragged over the tab, to drop on.
 */
function macros(data, t) {
  const pages = data.macros.pages.length ? data.macros.pages : [{ page: 1, macros: [], free: [] }];
  const tile = (m) => [m.slot, `<button type="button" class="docker-card docker-macro" draggable="true" data-action="macro" data-uuid="${esc(m.uuid)}" data-slot="${m.slot}"><img src="${esc(m.img)}" alt=""><span class="docker-card-name"><b>${breakable(m.name)}</b></span></button>`];
  const spot = (slot) => [slot, `<div class="docker-macro-slot" data-slot="${slot}"></div>`];
  const add = `<button type="button" class="docker-card docker-macro docker-macro-new" data-action="newMacro"><i class="fa-solid fa-plus"></i><span class="docker-card-name">${esc(t("Macros.New"))}</span></button>`;
  const filled = pages.filter((p) => p.macros.length);
  const last = filled.at(-1)?.page ?? pages[0].page;
  // One page in use needs no heading, until the others show while dragging.
  const solo = filled.length <= 1;
  // No macros yet: say how to get one, with the button in plain sight. The spare pages stay, to drop on.
  const empty = filled.length ? "" : `<div class="docker-macro-empty"><p><b>${esc(t("Macros.Empty"))}</b> ${esc(t("Macros.EmptyHint"))}</p><button type="button" class="docker-macro-start" data-action="newMacro"><i class="fa-solid fa-plus"></i>${esc(t("Macros.New"))}</button></div>`;
  return empty + pages.map((p) => {
    const cards = [...p.macros.map(tile), ...(p.free ?? []).map(spot)].sort((x, y) => x[0] - y[0]).map(([, html]) => html);
    const cls = p.macros.length ? (solo ? " docker-macro-solo" : "") : " docker-macro-spare";
    return `<div class="docker-group${cls}"><div class="docker-group-name"><h4>${esc(t("Macros.Page").replace("{n}", p.page))}</h4></div><div class="docker-grid">${[...cards, ...(p.page === last ? [add] : [])].join("")}</div></div>`;
  }).join("");
}

/**
 * The GM's journals (foundry/journals.js journalTab): a search over every journal and page, this scene's journal, the
 * pinned ones (dropped here from the sidebar) and the ones opened lately. Results fill in as you type, without a redraw.
 */
export function journals(data, t) {
  const j = data.journals;
  const tile = (c, where) => card({
    action: "journal", attrs: `data-uuid="${esc(c.uuid)}" data-where="${where}" draggable="true"`, icon: c.page ? "file-lines" : "book-open", name: c.name, sub: c.sub ? esc(c.sub) : "", cls: "docker-journal",
  });
  const head = (key) => `<h4>${esc(t(`Journals.${key}`))}</h4>`;
  const link = j.canLink ? `<button type="button" class="docker-card docker-journal docker-journal-link" data-action="journalLink">${iconTile("link")}<span class="docker-card-name"><b>${esc(t(j.scene.length ? "Journals.Change" : "Journals.Link"))}</b></span></button>` : "";
  const scene = `<div class="docker-group docker-journal-scene"><div class="docker-group-name">${head("Scene")}</div><div class="docker-grid">${j.scene.map((c) => tile(c, "scene")).join("")}${link}</div></div>`;
  // The scene journal's pictures: pointed at, one shows larger; a click opens it, right-click shows it to the players.
  const images = j.images?.length ? `<div class="docker-group docker-journal-images"><div class="docker-group-name">${head("Images")}</div><div class="docker-journal-thumbs">${j.images.map((im) => `<button type="button" class="docker-journal-thumb" data-action="journalImage" data-src="${esc(im.src)}" data-name="${esc(im.title)}" data-page="${esc(im.page)}" aria-label="${esc(im.title || t("Journals.Image"))}"><img src="${esc(im.src)}" alt="" loading="lazy" decoding="async" draggable="false"></button>`).join("")}</div></div>` : "";
  const pins = `<div class="docker-group docker-journal-pins" data-journal-drop><div class="docker-group-name">${head("Pinned")}</div><div class="docker-grid">${j.pinned.map((c) => tile(c, "pin")).join("") || `<p class="docker-empty-note">${esc(t("Journals.DropHere"))}</p>`}</div></div>`;
  const recent = j.recent.length ? group(head("Recent"), j.recent.map((c) => tile(c, "recent"))) : "";
  return `<div class="docker-journal-find"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="docker-journal-search" placeholder="${esc(t("Journals.Search"))}" aria-label="${esc(t("Journals.Search"))}" autocomplete="off"></div>
    <div class="docker-journal-results" hidden></div><div class="docker-journal-lists">${scene}${images}${pins}${recent}</div>`;
}

/** Search results as rows: the name, then where it is (its journal for a page, else its folders). Pure. */
export function journalRowsHtml(items, t, active = 0) {
  if (!items.length) return `<p class="docker-empty-note">${esc(t("Journals.NoMatch"))}</p>`;
  return items.map((it, i) => `<button type="button" class="docker-journal-row${i === active ? " docker-on" : ""}" data-action="journal" data-uuid="${esc(it.uuid)}" data-where="find" draggable="true"><i class="fa-solid fa-${it.kind === "page" ? "file-lines" : "book-open"}"></i><b>${esc(it.name)}</b><small>${esc(it.kind === "page" ? it.entry : it.path)}</small></button>`).join("");
}

const PANES = { strikes, actions, spells, skills, exploration, inventory, macros, journals };
// A tab this creature has no use for is left out; a caster's or an explorer's that is only empty now stays, closed.
const USABLE = {
  macros: (data) => data.macros,
  journals: (data) => data.journals,
  spells: (data) => data.caster || data.spells?.length || data.activations?.length,
  exploration: (data) => exploreShown(data) && (!hasAbilities(data) || data.exploration?.length),
  // Familiars neither strike nor carry gear; a creature with no strike or blast has nothing to show there.
  strikes: (data) => !data.isFamiliar && Boolean(data.strikes?.length || data.blasts?.length),
  inventory: (data) => !data.isFamiliar && Boolean(data.gear?.groups.length || data.gear?.coins.length || data.alchemy),
};
const tabsOf = (data, order) => orderTabs(TABS.filter((key) => !USABLE[key] || USABLE[key](data)), order);

/** `keys` in the user's saved order. A tab the order doesn't name stays after the one it follows by default. */
export function orderTabs(keys, saved = []) {
  const order = (Array.isArray(saved) ? saved : []).filter((key) => TABS.includes(key));
  if (!order.length) return keys;
  const rank = new Map();
  let last = -1;
  for (const key of TABS) {
    const at = order.indexOf(key);
    last = at >= 0 ? at : last + 0.001;
    rank.set(key, last);
  }
  return keys.toSorted((left, right) => rank.get(left) - rank.get(right));
}

/** The order to save after a drag: the tabs shown take their new places, the ones not shown now keep theirs. */
export function reorderedTabs(saved, shown) {
  const queue = [...shown];
  return orderTabs([...TABS], saved).map((key) => (shown.includes(key) ? queue.shift() : key));
}

/* ---------- the whole dock ---------- */

/** The tabs on the dock's top edge, in words; their panel opens right above them. Then Find, undo and folding. */
function tabsRow(data, tab, empty, t) {
  const tabs = tabsOf(data, data.tabOrder).map((key) => {
    const name = esc(t(hasAbilities(data) && key === "actions" ? "Tabs.abilities" : `Tabs.${key}`));
    return empty.has(key)
      ? `<button type="button" class="docker-tab-empty" disabled ${tip(t(`Empty.${key[0].toUpperCase()}${key.slice(1)}`))} data-key="${key}">${name}</button>`
      : `<button type="button" class="docker-k-${key}${key === tab ? " docker-on" : ""}" data-action="dockTab" data-tab="${key}" aria-expanded="${key === tab}" data-key="${key}">${name}</button>`;
  }).join("");
  // Shown only when the names don't all fit: the last tabs move into it (see tab-fit.js).
  const more = `<button type="button" class="docker-tabs-more" data-action="tabsMore" aria-haspopup="menu">${esc(t("Tabs.more"))}<i class="fa-solid fa-caret-down"></i></button>`;
  return `<nav class="docker-tabs">${tabs}${more}
      <button type="button" class="docker-search-open" data-action="search" ${tip(t("SearchHint"))} aria-label="${esc(t("Find"))}"><i class="fa-solid fa-magnifying-glass"></i></button>
      ${data.barUndo ? `<button type="button" class="docker-bar-undo" data-action="undoBar" ${tip(t("UndoBar"))} aria-label="${esc(t("UndoBar"))}"><i class="fa-solid fa-rotate-left"></i></button>` : ""}
      ${foldButton(false, t)}
    </nav>`;
}

/**
 * The whole dock. `ui` = { tab (the open drawer, or null), folded, scale, openStrike, untrained, showUntrained, allSkills, skillsAz, skillPick, hideSkillStrip, allBasics, spellView, gearView }.
 * `t` translates a key under PF2E_DOCKER.Dock.
 */
export function dockHtml(data, ui, t = (key) => key) {
  // A drawer with nothing in it is dimmed and can't be opened.
  const empty = new Set([...(data.spells?.length || data.activations?.length ? [] : ["spells"]), ...(data.exploration?.length ? [] : ["exploration"])]);
  const tab = !ui.tab || (ui.tab === "exploration" && !exploreShown(data)) ? null : tabsOf(data, data.tabOrder).includes(ui.tab) && !empty.has(ui.tab) ? ui.tab : tabsOf(data).includes("strikes") ? "strikes" : "actions";
  const classes = [ui.folded ? "docker-folded" : "", data.isNpc ? "docker-npc" : "", data.hotbar ? "" : "docker-no-bar"].filter(Boolean).join(" ");
  const drawer = tab && !ui.folded ? `<div class="docker-drawer docker-k-${tab}">${["n", "e", "w", "ne", "nw"].map((edge) => `<div class="docker-resize" data-edge="${edge}"></div>`).join("")}<div class="docker-pane">${PANES[tab](data, t, ui)}</div></div>` : "";
  const filters = !drawer ? "" : tab === "skills" ? skillFilters(data, t, ui) : tab === "spells" ? spellTabs(data, t, ui) : tab === "inventory" ? gearTabs(data, t, ui) : "";
  const rail = ui.folded ? "" : railHtml(data, t);
  const body = ui.folded ? "" : `
    <div class="docker-main${rail ? "" : " docker-no-rail"}">${hero(data, t)}${data.hotbar ? slotsHtml(data, t) : ""}${rail}</div>`;
  return `<div class="docker-wrap ${classes}" style="--docker-scale:${Number(ui.scale) || 1}">
    ${drawer}${filters}${headsRow(data, ui.folded ? "" : tabsRow(data, tab, empty, t) + modesHtml(data.pages, t), t)}${rpStrip(data.rp, t)}
    <div class="docker-dock docker-m-${data.moment ?? "explore"}">${statusRow(data, ui, t)}${body}</div>
  </div>`;
}

/**
 * The dock kept open with no creature in it (a GM without a token of their own): the user's macros, and a word on
 * how to fill it. `ui` = { tab, scale }.
 */
const PICK_CONDITIONS = 3;

/**
 * What a party member's button in the empty dock says besides name and hit points, and its hover text. `look`:
 * "lines" (AC, Perception and conditions under the portrait), "cards" (saves and exploration activity too) or
 * "portraits" (nothing). `card`, for its tooltip, has what isn't written out, and the conditions by name.
 */
export function pickFacts({ name = "", stats = null, conditions = [], activity = "", hint = "" }, look, t = (key) => key) {
  const known = (keys) => keys.filter((key) => stats?.[key] !== null && stats?.[key] !== undefined);
  const value = (key) => (key === "ac" ? String(stats[key]) : signed(stats[key]));
  const line = (keys) => {
    const has = known(keys);
    return has.length ? `<span class="docker-pick-stats">${has.map((key) => `<span><i>${esc(t(`Pick.Short.${key}`))}</i> ${value(key)}</span>`).join("")}</span>` : "";
  };
  const row = (keys) => {
    const has = known(keys);
    return has.length ? `<div class="docker-info-row">${has.map((key) => `<span>${esc(t(`Pick.${key}`))} <b>${value(key)}</b></span>`).join("")}</div>` : "";
  };
  const base = ["ac", "perception"];
  const saves = ["fortitude", "reflex", "will"];
  const written = look !== "portraits";
  const cards = look === "cards";
  const rest = conditions.length - PICK_CONDITIONS;
  const icons = written && conditions.length ? `<span class="docker-pick-conds">${conditions.slice(0, PICK_CONDITIONS).map((c) => `<img src="${esc(c.img)}" alt="${esc(c.label)}">`).join("")}${rest > 0 ? `<b>+${rest}</b>` : ""}</span>` : "";
  const facts = [
    !written && row(base),
    !cards && row(saves),
    // Also on a card, where a long one is cut off.
    activity && `<div>${esc(t("Pick.Exploring"))}: <b>${esc(activity)}</b></div>`,
    conditions.length && `<div class="docker-info-conds">${conditions.map((c) => `<span><img src="${esc(c.img)}" alt="">${esc(c.label)}</span>`).join("")}</div>`,
    hint && `<div class="docker-info-last">${esc(hint)}</div>`,
  ].filter(Boolean).join("");
  return {
    html: `${written ? line(base) : ""}${cards ? line(saves) : ""}${cards && activity ? `<small class="docker-pick-activity">${esc(activity)}</small>` : ""}${icons}`,
    card: facts && `<header><b>${esc(name)}</b></header>${facts}`,
  };
}

export function emptyDockHtml(data, ui, t = (key) => key) {
  // The GM's party, to fill the dock with a click: each one's portrait, the first word of the name and the hit points;
  // a dimmed portrait when only some are on the scene and they aren't. Without numbers to read, the portrait's edge takes the colour of their health.
  const portrait = (img, ring, hp) => `<span class="docker-pick-portrait${hp ? "" : ` docker-pick-tone-${esc(ring?.tone ?? "good")}`}"><img src="${esc(img)}" alt=""></span>`;
  const look = ["cards", "portraits"].includes(data.partyLook) ? data.partyLook : "lines";
  const someHere = (data.party ?? []).some((member) => !member.away);
  const members = (data.party ?? []).map((member) => {
    const { id, name, img, ring, away, hp } = member;
    const { html, card } = pickFacts(member, look, t);
    const who = `<small>${esc(String(name).split(/\s+/)[0])}</small>${hp ? `<b class="docker-pick-hp docker-tone-text-${esc(hp.tone)}">${hp.value}/${hp.max}</b>` : ""}`;
    const text = look === "cards" ? `<span class="docker-pick-info"><span class="docker-pick-who">${who}</span>${html}</span>` : `${who}${html}`;
    return `<button type="button" class="docker-pick-pm${away && someHere ? " docker-pick-away" : ""}" data-action="pickMember" data-actor="${esc(id)}" ${card ? `data-tooltip="${esc(card)}" data-tooltip-class="docker-info" data-tooltip-direction="UP"` : `aria-label="${esc(name)}"`}>${portrait(img, ring, hp)}${text}</button>`;
  }).join("");
  const pick = members ? `<span class="docker-pick${look === "cards" ? " docker-pick-cards" : ""}">${members}</span>` : "";
  return shellHtml(data, ui, `<div class="docker-dock docker-m-explore"><div class="docker-status"><span class="docker-empty-left"><span class="docker-empty-note"><i class="fa-solid fa-arrow-pointer"></i>${esc(t(pick ? "NoCreaturePick" : "NoCreature"))}</span>${data.partyStrip ?? ""}</span>${pick}</div></div>`, t);
}

/** The dock around `body` when it isn't one creature's: the user's own tabs with their drawer, the handle, the RP strip. */
export function shellHtml(data, ui, body, t = (key) => key) {
  const kinds = ["macros", "journals"].filter((key) => data[key]);
  const tab = kinds.includes(ui.tab) ? ui.tab : null;
  const drawer = tab ? `<div class="docker-drawer docker-k-${tab}">${["n", "e", "w", "ne", "nw"].map((edge) => `<div class="docker-resize" data-edge="${edge}"></div>`).join("")}<div class="docker-pane">${PANES[tab](data, t)}</div></div>` : "";
  const tabs = kinds.length ? `<nav class="docker-tabs">${kinds.map((key) => `<button type="button" class="docker-k-${key}${tab === key ? " docker-on" : ""}" data-action="dockTab" data-tab="${key}" aria-expanded="${tab === key}">${esc(t(`Tabs.${key}`))}</button>`).join("")}</nav>` : "";
  return `<div class="docker-wrap docker-unfilled" style="--docker-scale:${Number(ui.scale) || 1}">
    ${drawer}${headsRow({ groups: data.groups, readied: data.readied }, tabs, t)}${rpStrip(data.rp, t)}
    ${body}
  </div>`;
}
