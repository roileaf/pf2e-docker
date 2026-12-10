// Pure HTML for the dock. Takes the data from dockData() and the UI state; no Foundry calls,
// except an optional translate function so tests can run without a game.
import { signed } from "../foundry/actor-data.js";

export const TABS = Object.freeze(["strikes", "actions", "spells", "skills", "exploration", "inventory"]);
const RING = 2 * Math.PI * 54 * 0.75; // a 270° arc on a 54px radius

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// GM-only grade of an NPC statistic against its level (Terrible…Extreme), as a colour and a tooltip.
const mark = (grade, t) => (grade
  ? ` data-scale="${grade.key}" data-tooltip="${esc(`${t(`Scale.${grade.key}`)} · ${signed(grade.ref)}`)}"`
  : "");

const glyph = (text, extra = "") => (text ? `<span class="action-glyph docker-cost ${extra}">${esc(text)}</span>` : "");

function hero(data, t) {
  const filled = RING * data.hp.ratio;
  const tempArc = data.hp.temp ? Math.min(RING, (RING * data.hp.temp) / Math.max(1, data.hp.max)) : 0;
  return `<div class="docker-hero">
    <div class="docker-hero-top">
    <div class="docker-portrait">
      <svg viewBox="0 0 118 118" aria-hidden="true">
        <circle class="docker-ring-bg" cx="59" cy="59" r="54"/>
        <circle class="docker-ring docker-tone-${data.hp.tone}" cx="59" cy="59" r="54" transform="rotate(135 59 59)" stroke-dasharray="${filled.toFixed(1)} 400"/>
        ${tempArc ? `<circle class="docker-ring docker-ring-temp" cx="59" cy="59" r="54" transform="rotate(45 59 59)" stroke-dasharray="${tempArc.toFixed(1)} 400"/>` : ""}
      </svg>
      <img src="${esc(data.img)}" alt="" class="docker-sheet-link" data-action="openSheet" title="${esc(t("OpenSheet"))}">
    </div>
    <div class="docker-ident">
      <div class="docker-name" title="${esc(data.name)}">${esc(data.name)}</div>
      <span class="docker-level" title="${esc(data.levelLabel)}">${esc(data.levelLabel)}</span>
      <div class="docker-hp">${data.quickHp ? `<button type="button" class="docker-hp-btn" data-action="quickHp" title="${esc(t("QuickHpHint"))}">${data.hp.value}</button>` : `<b>${data.hp.value}</b>`}<small> / <span${mark(data.statScale?.hp, t)}>${data.hp.max}</span></small>${data.hp.temp ? ` <span class="docker-temp">+${data.hp.temp}</span>` : ""}${data.life && !(data.life.dying > 0) ? lifeMarks(data.life, t) : ""}</div>
    </div>
    ${heroTools(data, t)}
    </div>
    <div class="docker-defs">
      <div class="docker-def docker-ac ${data.shieldRaised ? "docker-raised" : ""}"><span>${t("AC")}</span><b${mark(data.statScale?.ac, t)}>${data.ac}</b></div>
      <button type="button" class="docker-def" data-action="perception"><span title="${esc(t("Perception"))}">${t("PerceptionShort")}</span><b${mark(data.statScale?.perception, t)}>${signed(data.perception)}</b></button>
      ${speedBox(data, t)}
    </div>
    <div class="docker-saves">${data.saves.map((save) => `<button type="button" data-action="save" data-slug="${esc(save.slug)}" title="${esc(save.label)}">${esc(save.short)} <b${mark(data.statScale?.saves?.[save.slug], t)}>${signed(save.mod)}</b></button>`).join("")}</div>
    ${shieldPanel(data.shield, t)}
    ${extrasPanel(data.extras, t)}
    ${lifePanel(data.life, t)}
  </div>`;
}

/** A narrow column of buttons at the hero's right edge: Rest, Daily prep, and the sheet's toggles. */
function heroTools(data, t) {
  const life = data.life;
  const rest = life && !(life.dying > 0)
    ? `<button type="button" class="docker-tool" data-action="restNight" data-tooltip="${esc(t("RestHint"))}" aria-label="${esc(t("Rest"))}"><i class="fa-solid fa-bed"></i></button>${life.dailies ? `<button type="button" class="docker-tool" data-action="dailies" data-tooltip="${esc(t("DailiesHint"))}" aria-label="${esc(t("Dailies"))}"><i class="fa-solid fa-sun"></i></button>` : ""}`
    : "";
  const tools = rest + togglesButton(data.toggles, t);
  return tools ? `<div class="docker-tools">${tools}</div>` : "";
}

/** The sheet's checkboxes (roll-option toggles) as one button; the list opens as a menu. */
function togglesButton(toggles = [], t = (key) => key) {
  if (!toggles.length) return "";
  const on = toggles.filter((x) => x.checked);
  const tip = `${t("Toggles")} ${on.length}/${toggles.length}\n${toggles.map((x) => `${x.checked ? "☑" : "☐"} ${x.label}`).join("\n")}`;
  return `<button type="button" class="docker-tool docker-toggles-btn ${on.length ? "docker-on" : ""}" data-action="togglesMenu" title="${esc(tip)}"><i class="fa-${on.length ? "solid fa-square-check" : "regular fa-square"}"></i>${on.length ? `<b>${on.length}</b>` : ""}</button>`;
}

const lifeMarks = (life, t) => [
  life.wounded ? `<span class="docker-life-mark" data-action="condition" data-slug="wounded" title="${esc(t("Wounded"))} · ${esc(t("LifeHint"))}">${esc(t("WoundedShort"))} <b>${life.wounded}</b></span>` : "",
  life.doomed ? `<span class="docker-life-mark" data-action="condition" data-slug="doomed" title="${esc(t("Doomed"))} · ${esc(t("LifeHint"))}">${esc(t("DoomedShort"))} <b>${life.doomed}</b></span>` : "",
].join("");

/** Class and spell DCs, then immunities, weaknesses and resistances: what you look up mid-fight. */
/** Dying: pips and the recovery check. Otherwise Rest for the Night and Daily Preparations, with wounded/doomed. */
function lifePanel(life, t) {
  // Only while dying does this get a row of its own; otherwise wounded/doomed sit by the HP.
  if (!life || !(life.dying > 0)) return "";
  const pips = Array.from({ length: life.maxDying }, (_, i) => `<i class="docker-dying-pip${i < life.dying ? " docker-on" : ""}"></i>`).join("");
  return `<div class="docker-life docker-life-dying"><span class="docker-dying" data-action="condition" data-slug="dying" title="${esc(t("Dying"))} ${life.dying}/${life.maxDying} · ${esc(t("LifeHint"))}"><i class="fa-solid fa-skull"></i> ${pips}</span>${lifeMarks(life, t)}<button type="button" data-action="recovery" title="${esc(t("RecoveryHint"))}"><i class="fa-solid fa-heart-pulse"></i> ${esc(t("Recovery"))}</button></div>`;
}

function extrasPanel(x, t) {
  if (!x) return "";
  const dcs = [
    x.classDC ? `<span title="${esc(t("ClassDC"))}">${t("ClassDCShort")} <b>${x.classDC}</b></span>` : "",
    x.spellDC ? `<span title="${esc(t("SpellDC"))}">${t("SpellShort")} <b>${x.spellDC}</b>${x.spellAttack !== null ? ` <b>${signed(x.spellAttack)}</b>` : ""}</span>` : "",
  ].join("");
  const iwr = x.iwr.map((e) => `<span class="docker-iwr docker-iwr-${e.kind}" title="${esc(t(`Iwr.${e.kind}`))}">${esc(e.label)}</span>`).join("");
  const tip = (title, lines) => esc(`<b>${esc(title)}</b><br>${lines.map(esc).join("<br>")}`);
  const info = [
    x.defenses?.length ? `<i class="docker-x-icon fa-solid fa-shield-halved" data-tooltip="${tip(t("DefenseDCs"), x.defenses.map((d) => `${d.label} DC ${d.dc}`))}"></i>` : "",
    x.senses?.length ? `<i class="docker-x-icon fa-solid fa-eye" data-tooltip="${tip(t("Senses"), x.senses)}"></i>` : "",
    x.languages?.length ? `<i class="docker-x-icon fa-solid fa-comment" data-tooltip="${tip(t("Languages"), x.languages)}"></i>` : "",
  ].join("");
  if (!dcs && !iwr && !info) return "";
  return `<div class="docker-extras">${dcs || info ? `<div class="docker-extras-dcs">${dcs}${info ? `<span class="docker-x-info">${info}</span>` : ""}</div>` : ""}${iwr ? `<div class="docker-extras-iwr">${iwr}</div>` : ""}</div>`;
}

/** Speed for the token's movement action; click to switch to another movement the creature has. */
function speedBox(data, t) {
  const m = data.movement;
  if (!m) return `<div class="docker-def"><span>${t("Speed")}</span><b>${data.speed}</b></div>`;
  const label = m.action === "walk" ? t("Speed") : m.label;
  if (!m.canChange) return `<div class="docker-def"><span>${esc(label)}</span><b>${m.value}</b></div>`;
  const list = m.options.map((o) => `${o.label} ${o.value}`).join(" · ");
  return `<button type="button" class="docker-def docker-speed" data-action="movement" title="${esc(`${t("MovementHint")}
${list}`)}"><span>${esc(label)} <i class="fa-solid fa-rotate"></i></span><b>${m.value}</b></button>`;
}

/** The held shield: AC bonus, hardness, HP against its broken threshold, and Raise / Lower. */
export function shieldPanel(sh, t) {
  if (!sh) return "";
  const pct = (n) => (sh.max ? Math.max(0, Math.min(100, (n / sh.max) * 100)) : 0);
  const state = sh.destroyed ? "docker-shield-destroyed" : sh.broken ? "docker-shield-broken" : sh.raised ? "docker-shield-raised" : "";
  const status = sh.destroyed ? t("Shield.Destroyed") : sh.broken ? t("Shield.Broken") : "";
  return `<div class="docker-shield ${state}" data-detail="item:${esc(sh.id)}">
    <div class="docker-shield-head"><img src="${esc(sh.img)}" alt=""><b>${esc(sh.name)}</b>
      <button type="button" class="docker-shield-raise" data-action="shieldRaise" ${sh.broken || sh.destroyed ? "disabled" : ""} title="${esc(sh.raised ? t("Shield.Lower") : t("Shield.Raise"))}"><i class="fa-solid fa-${sh.raised ? "shield" : "shield-halved"}"></i>${sh.raised ? "" : `<span class="action-glyph docker-cost">1</span>`}</button></div>
    <div class="docker-shield-stats">
      <span title="${esc(t("Shield.AcHint"))}">+${sh.ac}</span><span title="${esc(t("Shield.Hardness"))}">H${sh.hardness}</span>
      ${status ? `<em>${status}</em>` : `<span class="docker-shield-bar" style="--hp:${pct(sh.hp)}%;--bt:${pct(sh.bt)}%" title="${esc(`${t("Shield.BT")} ${sh.bt}`)}"><i></i><s></s></span>`}
      <input type="number" class="docker-shield-hp" min="0" max="${sh.max}" value="${sh.hp}" title="${esc(t("Shield.HpHint"))}"><small>/${sh.max}</small>
    </div>
  </div>`;
}

function economy(data, t) {
  const e = data.economy;
  // `elsewhere`: PF2e Combater's window shows the glyphs; `readOnly`: only the GM may correct its count.
  const pips = e && !e.elsewhere
    ? `<div class="docker-actions ${e.readOnly ? "docker-readonly" : ""}" title="${esc(t(e.readOnly ? "ActionsCombater" : "ActionsHint"))}">${Array.from({ length: Math.max(e.budget, 3) }, (_, i) => {
      const state = i >= e.budget ? "docker-lost" : i < e.spent ? "docker-spent" : "";
      return `<a class="docker-act ${state}" data-action="glyph" data-index="${i}">${glyph("1")}</a>`;
    }).join("")}${e.spent > e.budget ? `<a class="docker-over" data-action="glyph" title="${esc(t("OverHint"))}">+${e.spent - e.budget}</a>` : ""}
      <a class="docker-react ${e.reactionUsed ? "docker-spent" : ""}" data-action="reaction" title="${esc(t("Reaction"))}">${glyph("R")}</a>
    </div>`
    : "";
  const glyphs = e
    ? `${pips}<div class="docker-map" title="${esc(t("MapHint"))}">${[t("Attack1"), t("Attack2"), t("Attack3")].map((label, i) => `<span class="${Math.min(2, e.attacks) === i ? "docker-on" : ""}">${label}</span>`).join("")}</div>`
    : "";
  const resources = [
    data.heroPoints ? `<span class="docker-hero-points" title="${esc(t("HeroPointsHint"))}">${t("Hero")} ${Array.from({ length: data.heroPoints.max }, (_, i) => `<a class="docker-hero-pip ${i < data.heroPoints.value ? "" : "docker-empty"}" data-action="heroPoint" data-index="${i}"></a>`).join("")}</span>` : "",
  ].join("");
  const conditions = data.conditions.map((c) => `<a class="docker-cond" data-action="condition" data-slug="${esc(c.slug)}" data-detail="condition:${esc(c.slug)}" data-hint="${esc(t("ConditionHint"))}">
      <img src="${esc(c.img)}" alt="${esc(c.label)}">${c.value ? `<b class="docker-cond-val">${c.value}</b>` : ""}</a>`).join("");
  const effects = (data.effects ?? []).map((e) => `<a class="docker-cond docker-effect" data-action="effect" data-id="${esc(e.id)}" data-detail="item:${esc(e.id)}" data-hint="${esc(t("EffectHint"))}">
      <img src="${esc(e.img)}" alt="${esc(e.label)}">${e.value ? `<b class="docker-cond-val">${e.value}</b>` : ""}</a>`).join("");
  const add = `<a class="docker-cond docker-cond-add" data-action="addCondition" title="${esc(t("AddCondition"))}"><i class="fa-solid fa-plus"></i></a>`;
  return `<div class="docker-econ">${glyphs}<div class="docker-res">${resources}</div><div class="docker-conds">${conditions}${effects}${add}</div></div>`;
}

function variantButtons(variants, index, next, alt = "", grade = "") {
  return `<div class="docker-variants">${variants.map((v) => `<button type="button" ${v.index === 0 ? grade : ""} class="${next !== null && v.index === next ? "docker-next" : ""}" data-action="strike" data-index="${index}" data-variant="${v.index}" data-alt="${alt}" title="${esc(v.title ?? v.label)}">${esc(v.label)}</button>`).join("")}</div>`;
}

// The formula shows on hover, e.g. "1d8+4 slashing".
const formulaTip = (formula) => (formula ? ` data-tooltip="${esc(formula)}" data-tooltip-direction="UP"` : "");

function damageButtons(index, t, alt = "", formulas = null) {
  return `<div class="docker-damage"><button type="button" data-action="damage" data-index="${index}" data-alt="${alt}"${formulaTip(formulas?.damage)}>${t("Damage")}</button><button type="button" class="docker-crit" data-action="damage" data-index="${index}" data-alt="${alt}" data-critical="1"${formulaTip(formulas?.critical)}>${t("Critical")}</button></div>`;
}

/** The weapon's own buttons under a strike: alternate usages, versatile damage, and Draw/Sheathe/Drop/grip. */
function strikeTools(s, next, t) {
  const alts = (s.altUsages ?? []).filter((alt) => alt.variants.length).map((alt) => `<span class="docker-alt"><span class="docker-alt-label">${esc(alt.label)}</span>${variantButtons(alt.variants, s.index, next, alt.index)}${alt.hasDamage ? damageButtons(s.index, t, alt.index, alt.formulas) : ""}</span>`);
  const versatile = (s.versatile ?? []).length
    ? `<span class="docker-versatile" title="${esc(t("VersatileHint"))}">${s.versatile.map((v) => `<button type="button" class="${v.selected ? "docker-on" : ""}" data-action="versatile" data-index="${s.index}" data-value="${esc(v.value)}" title="${esc(v.label)}"><i class="fa-solid fa-${esc(v.glyph)}"></i></button>`).join("")}</span>`
    : "";
  const aux = (s.auxiliary ?? []).flatMap((a) => (a.options.length ? a.options.map((o) => ({ ...a, label: `${a.label}: ${o.label}`, selection: o.value })) : [a]))
    .map((a) => `<button type="button" class="docker-aux" data-action="auxiliary" data-index="${s.index}" data-aux="${a.index}" data-selection="${esc(a.selection ?? "")}">${esc(a.label)}${glyph(a.glyph)}</button>`);
  const ammo = ammoTools(s, t);
  if (!alts.length && !versatile && !aux.length && !ammo) return "";
  return `<div class="docker-strike-tools">${ammo}${alts.join("")}${versatile}${aux.join("")}</div>`;
}

/** Loaded count and Reload buttons, or (for reload 0 weapons) which stack to shoot from. */
function ammoTools(s, t) {
  const a = s.ammo;
  if (!a) return "";
  if (!a.compatible.length && !a.loaded) return `<span class="docker-ammo docker-ammo-empty">${t("NoAmmo")}</span>`;
  if (!a.requiresReload) {
    return `<span class="docker-versatile" data-hint="${esc(t("SelectAmmoHint"))}">${a.compatible.map((c) => `<button type="button" class="${c.id === a.selected ? "docker-on" : ""}" data-action="selectAmmo" data-index="${s.index}" data-ammo="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</span>`;
  }
  const loaded = `<a class="docker-ammo ${a.loaded ? "" : "docker-ammo-empty"}" data-action="ammoLoaded" data-index="${s.index}" title="${esc(t("LoadedHint"))}"><i class="fa-solid fa-gun"></i> ${a.loaded}/${a.capacity}</a>`;
  const reloads = a.loaded >= a.capacity ? [] : a.compatible.map((c) => `<button type="button" class="docker-aux docker-reload" data-action="reload" data-index="${s.index}" data-ammo="${esc(c.id)}">${t("Reload")}${a.compatible.length > 1 ? `: ${esc(c.label)}` : ""}${glyph(a.glyph)}</button>`);
  return loaded + reloads.join("");
}

function strikes(data, t) {
  if (!data.strikes.length) return `<p class="docker-empty-note">${t("Empty.Strikes")}</p>`;
  const next = data.economy ? Math.min(2, data.economy.attacks ?? 0) : null;
  return `<div class="docker-strikes">${data.strikes.map((s) => `<div class="docker-strike ${s.ready ? "" : "docker-unready"}">
    <img src="${esc(s.img)}" alt="" data-detail="strike:${s.index}">
    <div class="docker-strike-name" data-detail="strike:${s.index}" data-strike-drag="${s.index}"><b>${esc(s.label)}</b><small>${s.traits.map((trait) => `<span class="docker-trait" ${trait.description ? `data-tooltip="${esc(trait.description)}" data-tooltip-direction="UP"` : ""}>${esc(trait.label ?? trait)}</span>`).join("")}</small></div>
    ${variantButtons(s.variants, s.index, next, "", mark(s.grade, t))}
    ${s.hasDamage ? damageButtons(s.index, t, "", s.formulas) : "<span></span>"}
    ${strikeTools(s, next, t)}
  </div>`).join("")}</div>`;
}

// System actions mostly have no picture of their own; these stand in for them.
const ACTION_ICONS = {
  stride: "person-walking", step: "shoe-prints", leap: "person-running", crawl: "worm", stand: "person", "drop-prone": "person-falling",
  fly: "dove", burrow: "mound", mount: "horse", interact: "hand", release: "hand-point-down", sustain: "hourglass-half", dismiss: "ban",
  ready: "stopwatch", delay: "clock-rotate-left", "point-out": "hand-point-right", aid: "handshake-angle", "avert-gaze": "eye-slash",
  "take-cover": "shield-halved", "raise-a-shield": "shield",
};
const BASIC_GROUPS = [
  ["Movement", ["stride", "step", "leap", "crawl", "stand", "drop-prone", "fly", "burrow", "mount"]],
  ["Combat", ["take-cover", "raise-a-shield", "ready", "delay", "aid", "point-out", "avert-gaze"]],
  ["Hands", ["interact", "release", "sustain", "dismiss"]],
];
const DEFAULT_IMG = /(?:^|\/)(?:icons\/svg\/mystery-man|default-icons\/[^/]+)\.(?:svg|webp)$/;

function cardIcon(img, slug) {
  if (img && !DEFAULT_IMG.test(img)) return `<img src="${esc(img)}" alt="">`;
  return `<i class="docker-card-icon fa-solid fa-${ACTION_ICONS[slug] ?? "bolt"}"></i>`;
}

const card = ({ action, attrs, img, slug = "", name, sub = "", cost = "", cls = "", detail = "" }) => `<button type="button" class="docker-card ${cls}" data-action="${action}" data-detail="${esc(detail)}" ${attrs}>
  ${cardIcon(img, slug)}<span class="docker-card-name"><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${cost}</button>`;

function actions(data, t) {
  const ownCard = (a) => card({ action: "itemAction", attrs: `data-id="${esc(a.id)}"`, detail: `item:${a.id}`, img: a.img, name: a.name, cost: glyph(a.glyph) });
  const basicCard = (a) => card({ action: "basicAction", attrs: `data-slug="${esc(a.slug)}"`, detail: `action:${a.slug}`, img: a.img, slug: a.slug, name: a.name, cost: glyph(a.glyph) });
  const section = (title, cards, sub = "") => (cards.length ? `<div class="docker-group"><h4>${title}${sub ? `<small>${sub}</small>` : ""}</h4><div class="docker-grid">${cards.join("")}</div></div>` : "");

  // Your own actions by what they cost: actions, reactions, free actions.
  const kind = (a) => (a.glyph === "R" ? "Reactions" : a.glyph === "F" ? "Free" : a.glyph ? "Actions" : "Other");
  const own = ["Actions", "Reactions", "Free", "Other"]
    .map((k) => section(t(`Groups.${k}`), data.actions.filter((a) => kind(a) === k).map(ownCard), t("YourActions")));

  // System actions by what they are for.
  const basic = data.basicActions ?? [];
  const grouped = new Set(BASIC_GROUPS.flatMap(([, slugs]) => slugs));
  const basicSections = BASIC_GROUPS.map(([name, slugs]) => section(t(`Groups.${name}`), basic.filter((a) => slugs.includes(a.slug)).map(basicCard)))
    .concat(section(t("Groups.OtherBasic"), basic.filter((a) => !grouped.has(a.slug)).map(basicCard)));
  return own.join("") + basicSections.join("");
}

function spells(data, t) {
  if (!data.spells.length) return `<p class="docker-empty-note">${t("Empty.Spells")}</p>`;
  return data.spells.map((entry) => `<h4>${esc(entry.name)}</h4>${entry.groups.map((group) => `<div class="docker-group"><div class="docker-rank"><b>${esc(group.label)}</b>${group.uses ? `<span class="docker-slots" title="${esc(t("SlotsHint"))}">${Array.from({ length: group.uses.max }, (_, i) => `<a class="docker-slot ${i < group.uses.value ? "docker-full" : ""}" data-action="spellSlot" data-entry="${esc(entry.id)}" data-kind="${group.uses.kind}" data-rank="${esc(group.uses.rank ?? "")}" data-index="${i}" data-value="${group.uses.value}"></a>`).join("")}</span>` : ""}</div>
    <div class="docker-grid">${group.spells.map((s) => card({
      action: "spell",
      attrs: `data-entry="${esc(entry.id)}" data-id="${esc(s.id)}" data-rank="${esc(s.rank ?? "")}" data-group="${esc(group.id)}" data-slot="${s.slot}" data-prepared="${s.prepared ? 1 : ""}" data-expended="${s.expended ? 1 : ""}" ${s.prepared ? `data-hint="${esc(t("PreparedHint"))}"` : ""}`,
      cls: s.expended ? "docker-expended" : "",
      detail: `item:${s.id}`,
      img: s.img, name: s.name, cost: s.cost ? glyph(s.glyph) : `<span class="docker-cost-text">${esc(s.glyph)}</span>`,
    })).join("")}</div></div>`).join("")}`).join("");
}

/** Exploration activities toggle on and off rather than being used. */
function exploration(data, t) {
  const list = data.exploration ?? [];
  if (!list.length) return `<p class="docker-empty-note">${t("Empty.Exploration")}</p>`;
  return `<div class="docker-grid">${list.map((a) => card({
    action: "exploration", attrs: `data-id="${esc(a.id)}" aria-pressed="${a.active}"`, detail: `item:${a.id}`, img: a.img, name: a.name,
    cls: a.active ? "docker-active" : "", cost: `<i class="docker-toggle fa-solid fa-toggle-${a.active ? "on" : "off"}"></i>`,
  })).join("")}</div>`;
}

const RANKS = ["U", "T", "E", "M", "L"];

/** Action chips beside a skill. Exploration and downtime activities show their kind instead of a glyph. */
// Attack actions take the multiple attack penalty; the chip shows it once it applies.
const MAP_STEPS = ["", "−5", "−10"];

function skillChips(actions = [], statistic, t, mapStep = 0) {
  return actions.map((a) => {
    const map = a.attack && mapStep ? `<span class="docker-map-tag" title="${esc(t("MapApplies"))}">${MAP_STEPS[mapStep]}</span>` : "";
    return `<button type="button" class="docker-chip ${a.glyph ? "" : "docker-chip-slow"}" data-action="basicAction" data-slug="${esc(a.slug)}" data-statistic="${esc(statistic)}" data-detail="action:${esc(a.slug)}" ${a.attack ? `data-attack="1" data-hint="${esc(t("AttackChipHint"))}"` : ""}>${esc(a.name)}${glyph(a.glyph)}${map}</button>`;
  }).join("");
}

function skillRow({ action, slug = "", badge, label, mod, actions, grade }, t, mapStep) {
  return `<div class="docker-skill-row">
    <button type="button" class="docker-skill" data-action="${action}" data-slug="${esc(slug)}"><span>${badge}${esc(label)}</span><b${mark(grade, t)}>${signed(mod)}</b></button>
    <div class="docker-chips">${skillChips(actions, slug || "perception", t, mapStep)}</div>
  </div>`;
}

function skills(data, t, ui = {}) {
  const mapStep = data.economy ? Math.min(2, data.economy.attacks ?? 0) : 0;
  const row = (s) => skillRow({
    action: "skill", slug: s.slug, mod: s.mod, label: s.label, actions: s.actions, grade: data.statScale?.skills?.[s.slug],
    badge: data.isNpc ? "" : `<i class="docker-prof docker-prof-${RANKS[s.rank] ?? "U"}">${RANKS[s.rank] ?? "U"}</i>`,
  }, t, mapStep);
  // An NPC's stat block skills come first; the ones it doesn't have fold away under one line.
  const known = data.skills.filter((s) => s.trained !== false);
  const other = data.skills.filter((s) => s.trained === false);
  const fold = other.length
    ? `<button type="button" class="docker-skills-more" data-action="untrained">${t(ui.untrained ? "HideUntrained" : "ShowUntrained")} (${other.length})</button>${ui.untrained ? other.map(row).join("") : ""}`
    : "";
  const rows = [skillRow({ action: "perception", badge: "", label: t("Perception"), mod: data.perception, actions: data.perceptionActions, grade: data.statScale?.perception }, t, mapStep)]
    .concat(known.map(row));
  return `<div class="docker-skills">${rows.join("")}${fold}</div>`;
}

function inventory(data, t) {
  if (!data.inventory.length) return `<p class="docker-empty-note">${t("Empty.Inventory")}</p>`;
  return `<div class="docker-grid">${data.inventory.map((i) => card({
    action: "consumable", attrs: `data-id="${esc(i.id)}"`, detail: `item:${i.id}`, img: i.img, name: i.name,
    sub: i.uses ? `${i.uses.value}/${i.uses.max}` : "", cost: `${glyph(i.glyph)}<span class="docker-qty">×${i.quantity}</span>`,
  })).join("")}</div>`;
}

const PANES = { strikes, actions, spells, skills, exploration, inventory };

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
    const face = done ? `<i class="docker-step-done fa-solid fa-check"></i><i class="docker-step-undo fa-solid fa-rotate-left"></i>`
      : `${glyph(["F", "1", "2", "3"][s.cost] ?? "")}${d?.needsChoice ? `<i class="fa-solid ${esc(d.icon)}"></i>` : ""}`;
    return `<button type="button" class="docker-plan-step ${state}" data-action="planStep" data-step="${esc(s.instanceId)}" ${done ? "" : `draggable="true"`} title="${esc(tip)}">${face}<span>${esc(s.label)}</span>${d?.map ? `<small>${esc(d.map)}</small>` : ""}</button>`;
  }).join(`<i class="docker-plan-sep fa-solid fa-chevron-right"></i>`)}</div>`;
}

/** The plan with Combater's Auto-fill before it, and next plan / clear after it. */
function planRow(data, t) {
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
  return html && `<div class="docker-plan-row ${steps ? "docker-has-plan" : ""}">${html}</div>`;
}

/** End turn, with Combater's Delay and Ready behind a small arrow. */
function endTurnButton(data, t) {
  const end = data.endTurn ? `<button type="button" class="docker-end-turn" data-action="endTurn">${t("EndTurn")}</button>` : "";
  if (!data.turnMenu) return end;
  return `<span class="docker-turn-group">${end}<button type="button" class="docker-end-turn docker-turn-more" data-action="turnMenu" title="${esc(t("TurnMenu"))}" aria-label="${esc(t("TurnMenu"))}"><i class="fa-solid fa-caret-up"></i></button></span>`;
}

/** Ten slots filled by dragging from the dock, the planned turn, and End turn when it is this creature's turn. */
export function hotbarRow(data, t) {
  const endTurn = endTurnButton(data, t);
  const plan = planRow(data, t);
  if (!data.hotbar) return endTurn || plan ? `<div class="docker-hotbar docker-hotbar-turn">${plan}${endTurn}</div>` : "";
  const slot = (s, i) => {
    const key = (i + 1) % 10;
    if (!s) return `<a class="docker-hb docker-hb-empty" data-hotbar="${i}" title="${esc(t("HotbarEmpty"))}"><kbd>${key}</kbd></a>`;
    const face = s.img ? `<img src="${esc(s.img)}" alt="">` : `<i class="fa-solid fa-${esc(s.icon ?? (s.macro ? "code" : "bolt"))}"></i>`;
    return `<a class="docker-hb" data-hotbar="${i}" draggable="true" title="${esc(`${s.label}
${t("HotbarHint")}`)}"><kbd>${key}</kbd>${face}${s.glyph ? `<span class="action-glyph">${esc(s.glyph)}</span>` : ""}</a>`;
  };
  // With nothing assigned the slots fade back and one line says what they are for.
  const bare = data.hotbar.every((s) => !s);
  return `<div class="docker-hotbar ${bare ? "docker-hotbar-bare" : ""}">${data.hotbar.map(slot).join("")}${bare && !plan ? `<span class="docker-hotbar-hint">${esc(t("HotbarEmpty"))}</span>` : ""}${plan}${endTurn}</div>`;
}

/** The whole dock. `ui` = { tab, collapsed, scale }. `t` translates a key under PF2E_DOCKER.Dock. */
export function dockHtml(data, ui, t = (key) => key) {
  // A tab with nothing in it (no spellcasting) is struck out and can't be opened.
  const empty = new Set([...(data.spells?.length ? [] : ["spells"]), ...(data.exploration?.length ? [] : ["exploration"])]);
  const tab = TABS.includes(ui.tab) && !empty.has(ui.tab) ? ui.tab : "strikes";
  return `<div class="docker-dock ${ui.collapsed ? "docker-collapsed" : ""} ${data.isNpc ? "docker-npc" : ""}" style="--docker-scale:${Number(ui.scale) || 1};${ui.height && !ui.collapsed ? `height:${Math.round(ui.height)}px` : ""}">
    <div class="docker-resize" title="${esc(t("ResizeHint"))}"></div>
    ${hero(data, t)}
    <div class="docker-main">
      ${economy(data, t)}
      <nav class="docker-tabs">${TABS.map((name) => (empty.has(name)
    ? `<button type="button" class="docker-tab-empty" disabled title="${esc(t(`Empty.${name[0].toUpperCase()}${name.slice(1)}`))}">${t(`Tabs.${name}`)}</button>`
    : `<button type="button" class="${name === tab ? "docker-on" : ""}" data-action="dockTab" data-tab="${name}">${t(`Tabs.${name}`)}</button>`)).join("")}
        <button type="button" class="docker-search-open" data-action="search" title="${esc(t("SearchHint"))}"><i class="fa-solid fa-magnifying-glass"></i><kbd>Ctrl K</kbd></button>
        <button type="button" class="docker-collapse" data-action="collapse" title="${esc(t(ui.collapsed ? "Expand" : "Collapse"))}"><i class="fa-solid fa-chevron-${ui.collapsed ? "up" : "down"}"></i></button>
      </nav>
      <div class="docker-pane">${PANES[tab](data, t, ui)}</div>
      ${hotbarRow(data, t)}
    </div>
  </div>`;
}
