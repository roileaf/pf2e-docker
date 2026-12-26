import { FLAG_SCOPE, I18N } from "../constants.js";
import { signed } from "../foundry/actor-data.js";
import { tokensSetNames } from "../foundry/creature.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";
import { keepClear } from "./quick-tips.js";

let cardInstance = 0;

/** Opens a tooltip that the pointer didn't, clear of what it is for. */
function showTip(node) {
  if (!game.tooltip) return;
  game.tooltip.activate(node);
  keepClear(game.tooltip);
}

const text = (key) => game.i18n.localize(`${I18N}.RecallCard.${key}`);
const tr = (key) => esc(text(key));
const fmt = (key, data) => game.i18n.format(`${I18N}.RecallCard.${key}`, data);
const pf = (key) => game.i18n.localize(`PF2E.${key}`);
const tip = (label) => `data-tooltip-text="${esc(label)}"`;
const aria = (label) => `aria-label="${esc(label)}"`;
const describe = (label) => `${aria(label)} ${tip(label)}`;
const icon = (name) => `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];
const degreeName = (degree) => pf(`Check.Result.Degree.Check.${DEGREES[degree]}`);
const MARKS = ["××", "×", "✓", "✓✓"];
const FEATS = {
  dubious: ["dubious-knowledge", "1Bt7uCW2WI4sM84P"],
  unmistakable: ["unmistakable-lore", "XvX1EyxWbbBF32NV"],
};
const NOTES = { mixed: "dubious", improved: "unmistakable", extra: "unmistakable" };
const validRank = (rank) => Number.isInteger(rank) && rank >= 0 && rank <= 4;
const rankName = ({ rank }) => validRank(rank) ? pf(`ProficiencyLevel${rank}`) : "";

export function recallFeats(actor) {
  const items = actor?.itemTypes?.feat ?? [];
  return Object.keys(FEATS).filter((key) => {
    const [slug, id] = FEATS[key];
    return items.some((item) => !item.suppressed && (item.slug === slug || item.sourceId === `Compendium.pf2e.feats-srd.Item.${id}`));
  });
}

export function recallVerdict(dc, die, skill, feats) {
  if (!Number.isFinite(dc)) return null;
  const total = die + skill.mod;
  const margin = total - dc;
  const base = margin >= 10 ? 3 : margin >= 0 ? 2 : margin <= -10 ? 0 : 1;
  const shift = die === 20 ? 1 : die === 1 ? -1 : 0;
  const natural = Math.max(0, Math.min(3, base + shift));
  let degree = natural;
  const notes = [];
  if (skill.lore && validRank(skill.rank) && feats.includes("unmistakable")) {
    if (degree === 0 && skill.rank >= 1) {
      degree = 1;
      notes.push("improved");
    }
    if (degree === 3 && skill.rank >= 3) notes.push("extra");
  }
  if (degree === 1 && feats.includes("dubious")) notes.push("mixed");
  return { base, natural, degree, notes };
}

const isTokenUuid = (uuid) => typeof uuid === "string" && /^Scene\.[a-zA-Z0-9]+\.Token\.[a-zA-Z0-9]+$/.test(uuid);

export async function postRecallCard(actor, { label, targets, secret, roll, skills }) {
  const Message = ChatMessage.implementation;
  const rows = skills.map(({ slug, label, mod, rank, lore }) => ({ slug, label, mod, rank, lore: Boolean(lore) }));
  // Keep missing slots so a multi-target roll never becomes a single-target roll.
  const card = { label, secret, rows, targets: targets.map((uuid) => isTokenUuid(uuid) ? uuid : null) };
  return Message.create({
    speaker: Message.getSpeaker({ actor, token: actor.token ?? undefined }),
    flavor: `<span class="docker-recall-mount">${esc(label)}</span>`,
    rolls: [roll],
    flags: { [FLAG_SCOPE]: { recallCard: card } },
    ...(secret ? { blind: true, whisper: Message.getWhisperRecipients("GM").map((user) => user.id) } : {}),
  });
}

function resolveToken(uuid) {
  if (!isTokenUuid(uuid)) return null;
  try {
    const token = foundry.utils.fromUuidSync(uuid);
    return token?.documentName === "Token" ? token : null;
  } catch {
    return null;
  }
}

function subjectFor(token, gm, compact = false) {
  if (!token) return null;
  if (!gm && token.hidden !== false) return null;
  if (!gm && tokensSetNames() && token.playersCanSeeName !== true) return null;
  const name = token.name;
  if (typeof name !== "string" || !name.trim()) return null;
  const src = gm ? token.texture?.src : null;
  const url = typeof src === "string" && src.trim() ? URL.parse(src, "https://example.invalid") : null;
  const image = url && ["http:", "https:"].includes(url.protocol) && foundry.helpers.media.ImageHelper.hasImageExtension(url.pathname)
    ? `<img src="${esc(src)}" alt="">` : "";
  // Compact: no empty circle when there's no picture to show.
  if (compact && !image) return `<strong>${esc(name)}</strong>`;
  return `<span class="rk-art" aria-hidden="true">${icon("crosshairs")}${image}</span><strong>${esc(name)}</strong>`;
}

export function recallTracks(actor, rows) {
  const dcs = actor?.type === "npc" ? actor.identificationDCs : null;
  if (!Array.isArray(dcs?.skills)) return null;
  const skills = rows.filter((row) => !row.lore && dcs.skills.includes(row.slug));
  const lores = rows.filter((row) => row.lore);
  const lore = lores.length ? dcs.lore : null;
  const usable = (track) => Array.isArray(track?.progression) && track.progression.some(Number.isFinite);
  const [standard, broad, specific] = [skills.length ? dcs.standard : null, lore?.[0], lore?.[1]]
    .map((track) => usable(track) ? track.progression : null);
  if (!standard && !broad && !specific) return null;
  return {
    progressions: [standard, broad, specific],
    skills: standard ? skills : [],
    lores: broad || specific ? lores : [],
  };
}

function comparisonFor(actor, rows) {
  const eligible = recallTracks(actor, rows);
  if (!eligible) return null;
  const names = ["SkillDC", "BroadDC", "SpecificDC"];
  const tracks = eligible.progressions.map((progression, i) => {
    const values = Array.from(progression ?? [], (dc) => Number.isFinite(dc) ? dc : null);
    // Gaps don't tell us where attempts run out.
    const complete = values.length > 0 && values.every((dc, i) => dc !== null && (!i || dc > values[i - 1]));
    return { name: text(names[i]), values, complete };
  });
  return { ...eligible, tracks, active: tracks.filter((track, i) => eligible.progressions[i]) };
}

function dcCell({ name, values, complete }, attempt) {
  const dc = values[attempt] ?? null;
  let limit = "";
  if (complete && attempt >= values.length) limit = "Exhausted";
  else if (complete && attempt === values.length - 1) limit = "Final";
  const hint = limit ? text(limit) : dc === null ? text("Unavailable") : "";
  const label = `${name}: ${dc ?? "—"}${hint ? `. ${hint}` : ""}`;
  return { dc, limit, hint, label };
}

function dcMarkup({ dc, limit, hint }, heading = false) {
  const state = limit ? ` rk-${limit.toLowerCase()}` : dc === null ? " rk-missing" : "";
  const tooltip = !heading && hint ? ` ${tip(hint)}` : "";
  const value = heading && dc !== null ? esc(fmt("DCNumber", { dc })) : dc ?? "—";
  return `<span class="rk-dc${state}"${tooltip}>${value}</span>`;
}

function notesHtml(notes) {
  if (!notes.size) return "";
  const items = [...notes].map(([effect, number]) =>
    `<li><span class="rk-note-number">${number}</span><span><b>${tr(NOTES[effect])}</b> · ${tr(effect)}</span></li>`);
  return `<aside class="rk-notes"><h5>${icon("lock")} ${tr("GMNotes")}</h5><ol role="list">${items.join("")}</ol></aside>`;
}

function verdictLabel(result, context, die, gm) {
  const { base, natural, degree, notes } = result;
  const blocks = [`${degreeName(degree)}\n${context}`];
  const changes = [];
  const change = (from, to, reason) => fmt("DegreeChange", { from: degreeName(from), to: degreeName(to), reason });
  if (base !== natural) changes.push(change(base, natural, fmt("NaturalRoll", { die })));
  if (natural !== degree) changes.push(change(natural, degree, text("unmistakable")));
  blocks.push(changes.filter(Boolean).join("\n"));
  if (gm) {
    blocks.push(notes.includes("mixed") ? fmt("FeatAdvice", { feat: text("dubious"), advice: text("mixed") }) : text(DEGREES[degree]));
    if (notes.includes("extra")) blocks.push(fmt("FeatAdvice", { feat: text("unmistakable"), advice: text("extra") }));
  }
  return blocks.filter(Boolean).join("\n\n");
}

const pill = (degree, refs = "") => `<span class="rk-pill" data-degree="${DEGREES[degree]}">${MARKS[degree]}${refs}</span>`;

/** The compact card's top line: the best verdict of this roll at this attempt, and which check got it. */
function bestHtml(best) {
  if (!best) return "";
  return `<span class="rk-best-label">${tr("Best")}</span> ${pill(best.degree)} <b>${esc(degreeName(best.degree))}</b> <span class="rk-best-from">${esc(best.context)}</span>`;
}

function recallComparison({ tracks, skills, lores }, die, feats, gm, attempt, compact = false) {
  const dcs = tracks.map((track) => dcCell(track, attempt));
  const notes = new Map();
  let best = null;
  const resultFor = (row, index) => {
    const { dc, hint } = dcs[index];
    const context = row.lore ? fmt("VerdictContext", { skill: row.label, track: tracks[index].name }) : row.label;
    const result = recallVerdict(dc, die, row, feats);
    if (!result) return { label: `${hint}\n${context}`, mark: '<span class="rk-missing">—</span>' };
    if (!best || result.degree > best.degree) best = { degree: result.degree, context };

    const refs = result.notes.map((effect) => {
      if (!notes.has(effect)) notes.set(effect, notes.size + 1);
      return notes.get(effect);
    }).sort((a, b) => a - b);
    const degree = DEGREES[result.degree];
    const label = verdictLabel(result, context, die, gm);
    const sup = refs.length ? `<sup class="rk-ref">${refs.join(",")}</sup>` : "";
    const mark = compact ? pill(result.degree, sup) : `<span class="rk-mark" data-degree="${degree}">${MARKS[result.degree]}</span>${sup}`;
    return { label, mark };
  };
  const skillResults = skills.map((row) => [resultFor(row, 0)]);
  const loreResults = lores.map((row) => [resultFor(row, 1), resultFor(row, 2)]);
  return { dcs, skills: skillResults, lore: loreResults, guidance: notesHtml(notes), best: bestHtml(best) };
}

function matrixHtml({ active }, id) {
  const count = Math.max(...active.map((track) => track.values.length));
  const columns = Array.from({ length: count }, (_, index) => {
    const cells = active.map((track) => dcCell(track, index));
    const label = [fmt("AttemptNumber", { n: index + 1 }), ...cells.map((cell) => cell.label)].join(" · ");
    return { cells, label, id: `${id}-${index}` };
  });
  const selected = (index) => index === 0 ? ' class="rk-selected"' : "";
  const headers = columns.map((column, index) => {
    const input = `<input type="radio" name="${id}" id="${column.id}" value="${index}" ${aria(column.label)}${index === 0 ? " checked" : ""}>`;
    return `<th scope="col"${selected(index)}><label>${input}<span>${index + 1}</span></label></th>`;
  });
  const rows = active.map((track, row) => {
    const cells = columns.map((column, index) =>
      `<td${selected(index)}><label for="${column.id}">${dcMarkup(column.cells[row])}</label></td>`);
    return `<tr><th scope="row">${esc(track.name)}</th>${cells.join("")}</tr>`;
  });
  return `<table class="rk-dcs" aria-label="${tr("Compare")}">` +
    `<thead><tr><th scope="col">${tr("Attempt")}</th>${headers.join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

const totalHeaders = () => `<th scope="col" aria-sort="descending">${tr("Mod")}</th><th scope="col">${tr("Total")}</th>`;
const totals = (row, die) => `<td class="rk-mod">${signed(row.mod)}</td><td class="rk-total">${die + row.mod}</td>`;
const group = (lore) => tr(lore ? "Lore" : "Skills");

function totalsTable(rows, lore, die) {
  if (!rows.length) return "";
  const headers = `<th scope="col">${group(lore)}</th><th scope="col">${tr("Rank")}</th>${totalHeaders()}`;
  const body = rows.map((row) =>
    `<tr><th scope="row">${esc(row.label)}</th><td class="rk-rank">${esc(rankName(row))}</td>${totals(row, die)}</tr>`);
  return `<table class="rk-totals"><thead><tr>${headers}</tr></thead><tbody>${body.join("")}</tbody></table>`;
}

const chevron = () => icon("chevron-right");
const controls = (id) => `data-rk-toggle aria-controls="${id}" aria-expanded="false"`;
const toggle = (id, label, attrs = "") =>
  `<button type="button" class="rk-toggle" ${controls(id)}${attrs}><span>${label}</span>${chevron()}</button>`;

const resultMark = (mark) => `<span class="rk-result-mark" aria-hidden="true">${mark}</span>`;
const resultHtml = ({ label, mark }) => `<td class="rk-result" tabindex="0" data-tooltip-class="docker-rk-tip" ${describe(label)}>${resultMark(mark)}</td>`;

function verdictTable(rows, lore, die, view) {
  if (!rows.length) return "";
  const dc = (index) => {
    const cell = view.dcs[index];
    return `<span class="rk-active-dc" data-rk-dc="${index}" role="img" tabindex="0" ${aria(cell.label)}${cell.hint ? ` ${tip(cell.hint)}` : ""}>${dcMarkup(cell, true)}</span>`;
  };
  const title = group(lore) + (lore ? `<small>${tr("IfApplicable")}</small>` : "");
  const last = lore ? [tr("Broad") + dc(1), tr("Specific") + dc(2)] : [dc(0)];
  const headers = `<th scope="col">${title}</th>${totalHeaders()}` + last.map((label) => `<th scope="col">${label}</th>`).join("");
  const key = lore ? "lore" : "skills";
  const checks = rows.map((row, index) => {
    const results = view[key][index].map(resultHtml).join("");
    const name = esc(row.label);
    const rank = esc(rankName(row));
    const heading = `<th scope="row">${name}${rank ? `<small>${rank}</small>` : ""}</th>`;
    return `<tr class="rk-check" data-rk-row="${index}">${heading}${totals(row, die)}${results}</tr>`;
  });
  return `<table class="rk-verdicts" data-rk-group="${key}"><thead><tr>${headers}</tr></thead><tbody>${checks.join("")}</tbody></table>`;
}

/**
 * Compact: skills and Lore in one table (check, total, verdict), a group row naming each DC. Each group is its own
 * tbody with the same data attributes as the detailed tables, so changing the attempt updates both alike.
 */
function compactVerdicts({ skills, lores }, die, view) {
  const dc = (index) => {
    const cell = view.dcs[index];
    return `<span class="rk-active-dc" data-rk-dc="${index}" role="img" tabindex="0" ${aria(cell.label)}${cell.hint ? ` ${tip(cell.hint)}` : ""}>${dcMarkup(cell, true)}</span>`;
  };
  const body = (rows, lore) => {
    if (!rows.length) return "";
    const key = lore ? "lore" : "skills";
    const dcs = lore ? `${tr("Broad")} ${dc(1)} · ${tr("Specific")} ${dc(2)}` : dc(0);
    const head = `<tr class="rk-group"><th scope="rowgroup" colspan="3">${group(lore)} <span class="rk-group-dcs">${dcs}</span></th></tr>`;
    const checks = rows.map((row, index) => {
      const results = view[key][index].map(({ label, mark }) =>
        `<span class="rk-result" tabindex="0" data-tooltip-class="docker-rk-tip" ${describe(label)}>${mark}</span>`).join("");
      return `<tr class="rk-check" data-rk-row="${index}"><th scope="row">${esc(row.label)}</th><td class="rk-total" ${tip(signed(row.mod))}>${die + row.mod}</td><td class="rk-results">${results}</td></tr>`;
    });
    return `<tbody data-rk-group="${key}">${head}${checks.join("")}</tbody>`;
  };
  return `<table class="rk-verdicts rk-compact-table">${body(skills, false)}${body(lores, true)}</table>`;
}

/** Compact totals: check, mod and total, one table, no ranks. */
function compactTotals(skills, lores, die) {
  const body = (rows, lore) => rows.length
    ? `<tbody><tr class="rk-group"><th scope="rowgroup" colspan="3">${group(lore)}</th></tr>` +
      rows.map((row) => `<tr><th scope="row">${esc(row.label)}</th>${totals(row, die)}</tr>`).join("") + "</tbody>"
    : "";
  return `<table class="rk-totals rk-compact-table">${body(skills, false)}${body(lores, true)}</table>`;
}

function rosterHtml(subjects, id) {
  if (!subjects.length) return "";
  const chips = subjects.map((subject) => `<span class="rk-chip">${subject}</span>`);
  const extra = chips.splice(4);
  if (extra.length) {
    const panel = `${id}-roster`;
    chips.push(`<span class="rk-extra" id="${panel}" hidden>${extra.join("")}</span>`);
    chips.push(toggle(panel, esc(fmt("More", { n: extra.length })), ` data-extra="${extra.length}"`));
  }
  return `<div class="rk-roster">${chips.join("")}</div>`;
}

const notice = (title, reason) => `<p class="rk-notice">${icon("circle-info")} <span><b>${tr(title)}</b> ${tr(reason)}</span></p>`;

function applyComparison(section, view, attempt, compact) {
  const update = (node, label, markup, tooltip = label) => {
    node.setAttribute("aria-label", label);
    if (tooltip) node.dataset.tooltipText = tooltip;
    else delete node.dataset.tooltipText;
    node.innerHTML = markup;
    if (game.tooltip?.element === node) {
      if (tooltip) showTip(node);
      else game.tooltip.deactivate();
    }
  };
  section.querySelector(".rk-subject .rk-toggle span").textContent = fmt(compact ? "AttemptNumber" : "Versus", { n: attempt + 1 });
  if (compact) section.querySelector(".rk-best").innerHTML = view.best;
  section.querySelectorAll("[data-rk-dc]").forEach((node) => {
    const cell = view.dcs[node.dataset.rkDc];
    update(node, cell.label, dcMarkup(cell, true), cell.hint);
  });
  for (const group of ["skills", "lore"]) {
    section.querySelectorAll(`[data-rk-group="${group}"] .rk-check`).forEach((row) => {
      const results = view[group][row.dataset.rkRow];
      row.querySelectorAll(".rk-result").forEach((node, j) => update(node, results[j].label, resultMark(results[j].mark)));
    });
  }
  section.querySelectorAll(".rk-dcs tr").forEach((row) => {
    [...row.cells].slice(1).forEach((cell, i) => cell.classList.toggle("rk-selected", i === attempt));
  });
  section.querySelector(".rk-guidance").innerHTML = view.guidance;
}

function renderCard(mount, { label, secret, subjects, count, reason, skills, lores, comparison, feats, gm, die, compact = false }) {
  const id = `docker-rk-${++cardInstance}`;
  const badge = secret ? `<small>${icon("lock")} ${tr("Secret")}</small>` : "";
  // Compact: the "some abilities may change the degree" line becomes the title's tooltip.
  const heading = compact && comparison ? ` tabindex="0" ${tip(text("ReferenceHint"))}` : "";
  const title = `<header class="rk-title"><h4${heading}>${icon("book-open")} ${esc(label)}</h4>${badge}</header>`;
  const totalsHtml = compact ? compactTotals(skills, lores, die) : totalsTable(skills, false, die) + totalsTable(lores, true, die);
  const compare = (attempt) => recallComparison(comparison, die, feats, gm, attempt, compact);
  let subject = "";
  let results = totalsHtml;
  if (comparison && compact) {
    const view = compare(0);
    const button = toggle(`${id}-matrix`, esc(fmt("AttemptNumber", { n: 1 })), ` ${tip(text("AttemptHint"))}`);
    subject = `<div class="rk-subject">${subjects[0] ?? ""}${button}</div><p class="rk-best">${view.best}</p>`;
    results = `<div id="${id}-matrix" class="rk-matrix" hidden>${matrixHtml(comparison, id)}</div>` +
      compactVerdicts(comparison, die, view) +
      `<div class="rk-guidance">${view.guidance}</div>` +
      `<details class="rk-all"><summary>${tr("AllTotals")} ${chevron()}</summary>${totalsHtml}</details>`;
  } else if (comparison) {
    const view = compare(0);
    const button = toggle(`${id}-matrix`, esc(fmt("Versus", { n: 1 })), ` ${tip(text("AttemptHint"))}`);
    subject = `<div class="rk-subject">${subjects[0] ?? ""}${button}</div>`;
    results = `<div id="${id}-matrix" class="rk-matrix" hidden>${matrixHtml(comparison, id)}</div>` +
      verdictTable(comparison.skills, false, die, view) + verdictTable(comparison.lores, true, die, view) +
      `<div class="rk-guidance">${view.guidance}</div>` +
      `<details class="rk-all"><summary>${tr("AllTotals")} ${chevron()}</summary>${totalsHtml}</details>` +
      `<p class="rk-warning" tabindex="0" ${tip(text("ReferenceHint"))}>${tr("Reference")}</p>`;
  } else if (count > 1) {
    subject = rosterHtml(subjects, id) + notice("Multiple", "SingleTargetHint");
  } else {
    if (subjects[0]) subject = `<div class="rk-subject">${subjects[0]}</div>`;
    if (reason) subject += notice("TotalsOnly", reason);
  }
  mount.innerHTML = `<section class="docker-recall-card${compact ? " rk-compact" : ""}" data-tooltip-class="docker-tip">${title}${subject}${results}</section>`;
  const section = mount.firstElementChild;
  section.addEventListener("error", ({ target }) => { if (target.matches(".rk-art img")) target.remove(); }, true);
  section.addEventListener("click", ({ target }) => {
    const button = target.closest("[data-rk-toggle]");
    if (!button) return;
    const panel = section.querySelector(`#${button.getAttribute("aria-controls")}`);
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (button.dataset.extra) button.firstElementChild.textContent = panel.hidden ? fmt("More", { n: button.dataset.extra }) : text("Fewer");
  });
  section.addEventListener("focusin", ({ target }) => {
    if (target.dataset.tooltipText && !target.matches(".rk-result:not(:focus-visible)")) showTip(target);
  });
  section.addEventListener("focusout", ({ target }) => {
    if (game.tooltip?.element === target) game.tooltip.deactivate();
  });
  section.addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && section.contains(game.tooltip?.element ?? null)) game.tooltip.deactivate();
  });
  if (comparison) section.addEventListener("change", ({ target }) => {
    if (!target.matches('.rk-dcs input[type="radio"]')) return;
    const attempt = Number(target.value);
    applyComparison(section, compare(attempt), attempt, compact);
  });
}

function validRow(row) {
  return typeof row?.label === "string" && Number.isFinite(row.mod) &&
    (row.lore === undefined || typeof row.lore === "boolean");
}

function totalsReason(token) {
  if (!token) return "MissingTarget";
  return token.actor?.type === "character" ? "PlayerCharacter" : "NoIdentification";
}

export function renderRecallCard(message, html) {
  const mount = html.querySelector(".docker-recall-mount");
  if (!mount) return;
  if (!message.isContentVisible) {
    mount.remove();
    return;
  }
  const card = message.getFlag(FLAG_SCOPE, "recallCard");
  if (!card) return;
  const die = message.rolls?.[0]?.total;
  const { label, rows } = card;
  if (typeof label !== "string" || !Number.isInteger(die) || die < 1 || die > 20 || !Array.isArray(rows)) return;
  const ordered = [...rows];
  if (!ordered.every(validRow)) return;
  ordered.sort((a, b) => b.mod - a.mod || a.label.localeCompare(b.label, game.i18n.lang));
  const skills = ordered.filter((row) => !row.lore);
  const lores = ordered.filter((row) => row.lore);

  // Resolve permissions for the viewer, not the author.
  const gm = game.user.isGM;
  const compact = setting("recallCardStyle") === "compact";
  const tokens = Array.isArray(card.targets) ? Array.from(card.targets, resolveToken) : [];
  const subjects = tokens.map((token) => subjectFor(token, gm, compact)).filter(Boolean);
  const actor = tokens.length === 1 && (gm || setting("rollNeededShared") === true) ? tokens[0]?.actor : null;
  const comparison = comparisonFor(actor, ordered);
  const feats = gm && comparison && message.speaker ? recallFeats(ChatMessage.implementation.getSpeakerActor(message.speaker)) : [];
  const reason = gm && tokens.length === 1 && !comparison ? totalsReason(tokens[0]) : null;
  const container = html.ownerDocument.createElement("div");
  renderCard(container, { label, secret: card.secret === true, subjects, count: tokens.length, reason, skills, lores, comparison, feats, gm, die, compact });
  const content = html.querySelector(".message-content");
  if (content) {
    content.prepend(container);
    mount.remove();
  } else mount.replaceWith(container);
}

/** Redraw the Recall Knowledge cards in the chat log, after the card style changes. */
export function rerenderRecallCards() {
  for (const message of game.messages ?? []) if (message.getFlag?.(FLAG_SCOPE, "recallCard")) ui.chat?.updateMessage?.(message);
}
