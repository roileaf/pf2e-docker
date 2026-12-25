// Hover card with the details of whatever is under the pointer in the dock: an item, a spell, a strike's
// weapon, a system action or a condition. Shift-click an item opens its sheet.
import { I18N } from "../constants.js";
import { actionGlyph, itemCost } from "../domain/glyphs.js";
import { reachRow, reloadRow } from "../domain/strike-art.js";
import { setting } from "../settings.js";
import { dockArea } from "./dock-place.js";
import { entryStats } from "../foundry/actor-data.js";
import { formulaItem } from "../foundry/alchemy.js";
import { heroActionText } from "../foundry/hero-actions.js";
import { entryLabel, esc } from "./dock-view.js";
import { opensSheet } from "./untracked-hint.js";

const SHOW_DELAY = 250;
const NAME_DELAY = 150; // a button without a visible name says it sooner
// Right after a card was up, the next one comes at once: the user is reading along the row.
const WARM_DELAY = 50;
const WARM_FOR = 800;
const LEAVE_DELAY = 250;
const EDGE = 8;
const WIDTH = 340;
const MIN_WIDTH = 240;
// How far beside the card the pointer may aim, and how much of its path says where it is going.
const AIM = 30;
const PATH = 100;
const TRAIT_GROUPS = ["actionTraits", "spellTraits", "weaponTraits", "equipmentTraits", "consumableTraits", "featTraits", "armorTraits", "shieldTraits", "effectTraits"];

const loc = (key) => (key ? game.i18n.localize(key) : "");

function traitLabel(slug) {
  for (const group of TRAIT_GROUPS) {
    const label = CONFIG.PF2E?.[group]?.[slug];
    if (label) return loc(label);
  }
  return slug;
}

/** Foundry tooltip attributes with what the trait means, from the system's trait descriptions. */
export function traitTooltip(slug) {
  const key = CONFIG.PF2E?.traitsDescriptions?.[slug] ?? (slug ? `PF2E.TraitDescription${slug.charAt(0).toUpperCase()}${slug.slice(1)}` : "");
  const text = key && game.i18n.has?.(key) ? loc(key) : "";
  return text ? `data-tooltip="${esc(text)}" data-tooltip-direction="UP"` : "";
}

function traitsOf(source) {
  const raw = source?.system?.traits?.value ?? source?.traits ?? [];
  return [...raw].map((trait) => (typeof trait === "string" ? trait : trait.name)).filter(Boolean);
}

/** A player looking at an item nobody has identified yet. */
const isMystery = (item) => item.isIdentified === false && !game.user?.isGM;

/** An item's traits, without the ones the system keeps from this user. */
const itemTraits = (item) => (isMystery(item) && item.traitChatData ? item.traitChatData().filter((trait) => !trait.excluded).map((trait) => trait.value) : traitsOf(item));

/** What `data-detail` points at: "item:<id>", "strike:<index>", "cast:<item id>", "formula:<uuid>", "action:<slug>" or "condition:<slug>". */
export function resolveDetail(actor, detail) {
  const [kind, key] = String(detail ?? "").split(/:(.*)/s);
  if (!key) return null;
  if (kind === "item") return { item: actor?.items?.get(key) ?? null };
  // The spell in a scroll or wand. Its sheet is a passing copy: the item's own opens.
  if (kind === "cast") return { item: actor?.items?.get(key)?.embeddedSpell ?? null, opens: actor?.items?.get(key) ?? null };
  // Something to make with Quick Alchemy, from its compendium.
  if (kind === "formula") return { item: formulaItem(key) };
  if (kind === "strike") return { item: actor?.system?.actions?.[Number(key)]?.item ?? null };
  if (kind === "condition") {
    const item = actor?.conditions?.bySlug?.(key)?.[0] ?? game.pf2e?.ConditionManager?.getCondition?.(key);
    return { item: item ?? null };
  }
  if (kind === "action") return { action: game.pf2e?.actions?.get?.(key) ?? null };
  if (kind === "hero") return { hero: key };
  return null;
}

// system.defense is { save: { statistic, basic } } or { passive: { statistic } }.
function defenseLabel(defense, t) {
  const save = defense?.save;
  if (save?.statistic) return `${save.basic ? `${t("Basic")} ` : ""}${loc(CONFIG.PF2E?.saves?.[save.statistic] ?? save.statistic)}`;
  const passive = defense?.passive?.statistic;
  return passive ? loc(CONFIG.PF2E?.checkDCs?.Specific?.[passive] ?? passive) : "";
}

/** "20-foot burst", as the system words it. */
export const areaLabel = (area) => (area ? game.i18n.format("PF2E.Item.Spell.Area", { size: area.value, unit: loc("PF2E.Foot.Label"), shape: loc(`PF2E.Area.Shape.${area.type}`) }) : "");

function spellMeta(spell) {
  const s = spell.system ?? {};
  const t = (key) => loc(`${I18N}.Dock.Details.${key}`);
  // The entry it is cast from; a scroll or wand has none.
  const entry = spell.spellcasting;
  const from = entry?.name ? [entry.name, entryLabel(entryStats(entry), (key) => loc(`${I18N}.Dock.${key}`))].filter(Boolean).join(" · ") : "";
  return [
    [t("From"), from],
    [t("Range"), s.range?.value],
    [t("Area"), areaLabel(s.area)],
    [t("Targets"), s.target?.value],
    [t("Defense"), defenseLabel(s.defense, t)],
    [t("Duration"), s.duration?.value],
  ].filter(([, value]) => value);
}

function itemMeta(item, { reach = true } = {}) {
  const t = (key) => loc(`${I18N}.Dock.Details.${key}`);
  if (item.type === "spell") return spellMeta(item);
  const meta = [];
  // How far a weapon reaches: the strike slots leave it to this card.
  if (item.type === "weapon" || item.type === "melee") {
    const words = (key) => (key === "Range.Unit" ? loc(`${I18N}.Dock.Range.Unit`) : t(key));
    const row = reachRow(item, item.actor?.getReach?.({ action: "attack", weapon: item }), words);
    // The range line under it says it already, against the target.
    if (row && reach) meta.push(row);
    const reload = reloadRow(item, t);
    if (reload) meta.push(reload);
  }
  const uses = item.system?.uses;
  if (uses?.max) meta.push([t("Uses"), `${uses.value}/${uses.max}`]);
  if (item.system?.quantity > 1) meta.push([t("Quantity"), item.system.quantity]);
  if (item.system?.frequency?.max) meta.push([t("Frequency"), `${item.system.frequency.value ?? 0}/${item.system.frequency.max}`]);
  return meta;
}

async function enrich(html, item) {
  if (!html) return "";
  const editor = foundry.applications.ux.TextEditor.implementation;
  return editor.enrichHTML(html, { rollData: item?.getRollData?.() ?? {}, relativeTo: item ?? undefined, secrets: item?.isOwner ?? false });
}

const lines = (text) => esc(text).replaceAll("\n", "<br>");
const lineHtml = (line) => (line ? `<div class="docker-detail-line">${line}</div>` : "");
const noteHtml = (note) => (note?.text ? `<div class="docker-detail-verdict ${note.works ? "" : "docker-v-no"}">${lines(note.text)}</div>` : "");
const footHtml = (hint) => (hint ? `<footer>${lines(hint)}</footer>` : "");

/** The card of a picture with no description: its name, and what else it has to say. `line` is HTML. */
export const bareCard = ({ name, line = "", note = null, hint = "" }) => `<header><b>${esc(name)}</b></header>${lineHtml(line)}${noteHtml(note)}${footHtml(hint)}`;

/** Card HTML for a resolved target. */
async function cardHtml({ item, action, hero }, hint, rank = null, verdict = null, line = "", { reach = true, extra = "" } = {}) {
  let name; let img; let glyph; let level = ""; let traits; let meta = []; let description;
  if (hero) {
    const text = await heroActionText(hero);
    if (!text) return null;
    name = text.name;
    traits = [];
    description = await enrich(text.description);
  } else if (item) {
    name = item.name;
    img = item.img;
    glyph = item.type === "spell" ? "" : actionGlyph(itemCost(item));
    level = item.type === "spell" ? (item.isCantrip ? loc("PF2E.TraitCantrip") : `${loc("PF2E.Item.Spell.Rank.Label")} ${rank || item.rank}`)
      : item.level && !isMystery(item) ? `${loc("PF2E.LevelLabel")} ${item.level}` : "";
    traits = itemTraits(item);
    const rarity = item.system?.traits?.rarity;
    if (rarity && rarity !== "common" && !isMystery(item)) traits.unshift(rarity);
    meta = itemMeta(item, { reach });
    description = await enrich(item.system?.description?.value, item);
  } else if (action) {
    name = loc(action.name);
    img = action.img;
    glyph = actionGlyph(action.cost);
    traits = traitsOf(action);
    description = await enrich(loc(action.description));
  } else return null;
  // Nothing to read (e.g. an NPC's Mandibles): no card at all. An effect or condition keeps its card, which names it
  // and says what clicks do, since its chip is only a picture.
  const keepsCard = ["effect", "condition"].includes(item?.type);
  if (!keepsCard && !String(description ?? "").replace(/<[^>]*>/g, "").trim()) return null;
  return `<header>${img ? `<img src="${esc(img)}" alt="">` : ""}<b>${esc(name)}</b>${glyph ? `<span class="action-glyph">${esc(glyph)}</span>` : ""}${level ? `<small>${esc(level)}</small>` : ""}</header>
    ${traits.length ? `<div class="docker-detail-traits">${traits.map((trait) => `<span class="docker-trait" ${traitTooltip(trait)}>${esc(traitLabel(trait))}</span>`).join("")}</div>` : ""}
    ${meta.length ? `<dl>${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    ${lineHtml(line)}${noteHtml(verdict)}${extra}
    <div class="docker-detail-body">${description || `<em>${esc(loc(`${I18N}.Dock.Details.NoDescription`))}</em>`}</div>
    ${footHtml(hint)}`;
}

/** Card HTML for a detail key ("item:id", "strike:0", "action:trip"…), for places outside the dock such as search. */
export async function detailCard(actor, detail, rank = null) {
  const resolved = resolveDetail(actor, detail);
  if (!resolved?.item && !resolved?.action) return null;
  return cardHtml(resolved, "", rank);
}

/** Battle Medicine: who is immune to it, each with picture, name and time left (dock-view.js puts the list on the button). */
function immuneBlock(json) {
  let who;
  try { who = JSON.parse(json || "[]"); } catch { return ""; }
  if (!Array.isArray(who) || !who.length) return "";
  const rows = who.map((p) => `<li>${p.img ? `<img src="${esc(p.img)}" alt="">` : ""}<span>${esc(p.name)}</span>${p.time ? `<small>${esc(p.time)}</small>` : ""}</li>`).join("");
  return `<div class="docker-detail-immune"><h5><i class="fa-solid fa-shield-heart"></i>${esc(loc(`${I18N}.Dock.BattleImmuneHead`))}</h5><ul>${rows}</ul></div>`;
}

/** Combater's verdict on a button, else its range (ranges.js). */
function noteOf({ dataset, classList }) {
  if (dataset.verdict) return { text: dataset.verdict, works: !classList.contains("docker-v-no") };
  // Battle Medicine: who is immune to it.
  if (dataset.medicNote) return { text: dataset.medicNote, works: true };
  return { text: dataset.rangeNote, works: !classList.contains("docker-r-out") };
}

/** Whether a button shows only its picture. */
const nameHidden = (target) => {
  const name = target.querySelector(".docker-hb-name");
  return Boolean(name && !name.getClientRects().length);
};

/** A slot's cost, bonus and roll needed as HTML, when it has no room to show them. The hint already says why one can't be used. */
export function hiddenLine(target) {
  const sub = target.querySelector(".docker-hb-sub");
  if (!sub || sub.getClientRects().length || target.classList.contains("docker-dim")) return "";
  const copy = sub.cloneNode(true);
  // How far it reaches is in the note.
  for (const range of copy.querySelectorAll(".docker-range")) range.remove();
  return copy.innerHTML;
}

/**
 * Where the card opens: { left, top, width }. Beside the dock and level with its bottom, so the map above keeps its
 * ranges in view; above the button when chosen or when neither side has room. `view.right`: where Foundry's sidebar
 * begins. `heightAt`: how tall the card is at a width.
 */
export function detailSpot(target, dock, view, { place = "beside", heightAt }) {
  const room = { left: dock.left - 2 * EDGE, right: view.right - dock.right - 2 * EDGE };
  const roomier = room.left >= room.right ? "left" : "right";
  const first = place in room ? place : roomier;
  const side = place === "above" ? null : [first, first === "left" ? "right" : "left"].find((way) => room[way] >= MIN_WIDTH);
  if (side) {
    const width = Math.min(WIDTH, room[side]);
    return {
      left: side === "left" ? dock.left - EDGE - width : dock.right + EDGE,
      top: Math.max(EDGE, Math.min(dock.bottom, view.height - EDGE) - heightAt(width)),
      width,
    };
  }
  const height = heightAt(WIDTH);
  const above = target.top - height - 6;
  return {
    left: Math.max(EDGE, Math.min(view.right - WIDTH - EDGE, target.left + target.width / 2 - WIDTH / 2)),
    top: above > EDGE ? above : Math.min(view.height - height - EDGE, target.bottom + 6),
    width: WIDTH,
  };
}

/** Whether a pointer going from one point to the next is on its way to the card, give or take. */
export function headingTo(from, to, card) {
  const way = { x: to.x - from.x, y: to.y - from.y };
  if (Math.hypot(way.x, way.y) < 4) return false;
  // Where the line onwards is between the card's edges, across and down, in steps of `way`.
  let near = 0;
  let far = Infinity;
  for (const [at, step, low, high] of [[to.x, way.x, card.left, card.right], [to.y, way.y, card.top, card.bottom]]) {
    if (!step) {
      if (at < low - AIM || at > high + AIM) return false;
      continue;
    }
    const ends = [(low - AIM - at) / step, (high + AIM - at) / step].sort((a, b) => a - b);
    near = Math.max(near, ends[0]);
    far = Math.min(far, ends[1]);
  }
  return near <= far;
}

/**
 * Wires the hover card and shift-click-to-open onto the dock's root element, or another's. `place`: which side of it the
 * card goes. `level`: beside the row it is about instead of level with the bottom of `root`. `pressHides`: false where a press does nothing else, so the card stays.
 */
export function attachDetails(root, getActor, extraHint = () => "", { place: sideOf = () => setting("dockCardPlace"), level = false, pressHides = true } = {}) {
  let timer = null;
  let leaveTimer = null;
  let current = null;
  let card = null;
  // A button crossed on the way to the card: its turn comes once the pointer stops there or turns away.
  let crossed = null;
  let path = [];
  let warmUntil = 0;

  const hide = () => {
    clearTimeout(timer);
    clearTimeout(leaveTimer);
    leaveTimer = null;
    current = null;
    crossed = null;
    if (card) warmUntil = Date.now() + WARM_FOR;
    card?.remove();
    card = null;
  };
  // Leaving the target gives the pointer a moment to reach the card, so the card can be scrolled and its links used.
  const hideSoon = () => {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(next, LEAVE_DELAY);
  };
  const stay = () => {
    clearTimeout(leaveTimer);
    leaveTimer = null;
    crossed = null;
  };
  const begin = (target) => {
    hide();
    current = target;
    const delay = Date.now() < warmUntil ? WARM_DELAY : nameHidden(target) ? NAME_DELAY : SHOW_DELAY;
    timer = setTimeout(() => void show(target), delay);
  };
  const next = () => {
    if (crossed?.isConnected) begin(crossed);
    else hide();
  };
  /** Notes where the pointer is; true while it is on its way to the card. */
  const approaching = ({ clientX: x, clientY: y }) => {
    const now = Date.now();
    // One place comes twice: as the button the pointer is over, then as a move.
    if (path.at(-1)?.x !== x || path.at(-1)?.y !== y) path.push({ x, y, time: now });
    // The oldest is where the pointer was when the stretch began, however long it rested there.
    while (path.length > 2 && now - path[1].time > PATH) path.shift();
    return Boolean(card) && headingTo(path[0], path.at(-1), card.getBoundingClientRect());
  };

  const place = (target) => {
    const sidebar = document.querySelector("#sidebar")?.getBoundingClientRect();
    const view = { right: sidebar?.width ? sidebar.left : window.innerWidth, height: window.innerHeight };
    const heightAt = (width) => {
      card.style.width = `${width}px`;
      return card.getBoundingClientRect().height;
    };
    const { left, top } = detailSpot(target.getBoundingClientRect(), dockArea(root) ?? root.getBoundingClientRect(), view, { place: sideOf(), heightAt });
    card.style.left = `${left}px`;
    const beside = level ? Math.min(target.getBoundingClientRect().top - EDGE, view.height - EDGE - card.getBoundingClientRect().height) : top;
    card.style.top = `${Math.max(EDGE, beside)}px`;
  };

  const show = async (target) => {
    const resolved = resolveDetail(getActor(), target.dataset.detail);
    if (!resolved) return;
    let html;
    const line = hiddenLine(target);
    try {
      const own = target.dataset.hint ?? (resolved.item?.sheet ? loc(`${I18N}.Dock.Details.ShiftHint`) : "");
      const hint = [own, extraHint(target)].filter(Boolean).join("\n");
      html = await cardHtml(resolved, hint, Number(target.dataset.group) || Number(target.dataset.rank) || null, noteOf(target), line, { reach: Boolean(target.dataset.verdict) || !target.dataset.rangeNote, extra: immuneBlock(target.dataset.medicImmune) });
    } catch (error) {
      console.error("PF2e Docker | details card failed", target.dataset.detail, error);
      return;
    }
    // With nothing to read, a button that shows only its picture still has to say what it is and why it can't be used.
    if (!html && nameHidden(target)) {
      const reload = resolved.item ? reloadRow(resolved.item, (key) => loc(`${I18N}.Dock.Details.${key}`)) : null;
      const lineWith = [line, reload ? `${esc(reload[0])} ${esc(reload[1])}` : ""].filter(Boolean).join(" · ");
      html = bareCard({ name: target.querySelector(".docker-hb-name").textContent, line: lineWith, note: noteOf(target), hint: target.dataset.hint });
    }
    if (!html || current !== target || !target.isConnected) return;
    card?.remove();
    card = document.createElement("aside");
    card.className = "docker-detail";
    card.innerHTML = html;
    card.addEventListener("pointerenter", stay);
    card.addEventListener("pointerleave", hideSoon);
    document.body.append(card);
    place(target);
  };

  root.addEventListener("pointerover", (event) => {
    const target = event.target.closest("[data-detail]");
    if (!target?.dataset.detail) return;
    if (target !== current && approaching(event)) {
      crossed = target;
      hideSoon();
      return;
    }
    // A label with a tooltip of its own inside the tile: one of the two at a time.
    const label = event.target.closest("[data-tooltip]");
    if (label && label !== target && target.contains(label)) {
      hide();
      return;
    }
    if (target === current) {
      stay();
      return;
    }
    begin(target);
  });
  root.addEventListener("pointermove", (event) => {
    const coming = approaching(event);
    if (!card || !leaveTimer) return;
    if (coming) hideSoon();
    else if (crossed) next();
  });
  root.addEventListener("pointerout", (event) => {
    if (!current) return;
    if (event.relatedTarget && (current.contains(event.relatedTarget) || card?.contains(event.relatedTarget))) return;
    crossed = null;
    if (card) hideSoon();
    else hide();
  });
  root.addEventListener("pointerdown", (event) => {
    if (pressHides || !current?.contains(event.target)) hide();
  });
  // While a card is open, the wheel over its target scrolls the card instead of the dock.
  root.addEventListener("wheel", (event) => {
    const body = card?.querySelector(".docker-detail-body");
    if (body && current?.contains(event.target) && body.scrollHeight > body.clientHeight) {
      event.preventDefault();
      body.scrollTop += event.deltaY;
    } else hide();
  }, { passive: false });

  // Shift-click opens the item's sheet instead of using it. On a condition it lowers the value (the dock does that).
  root.addEventListener("click", (event) => {
    if (!event.shiftKey) return;
    const target = event.target.closest("[data-detail]");
    if (!opensSheet(event, target?.dataset.action)) return;
    // On a bar slot it picks which attack to make.
    if (["condition", "crowdCondition"].includes(target?.dataset.action) || target?.dataset.hotbar !== undefined) return;
    const resolved = target && resolveDetail(getActor(), target.dataset.detail);
    const item = resolved?.opens ?? resolved?.item;
    if (!item?.sheet || !(item.parent || target.dataset.detail.startsWith("formula:"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    hide();
    item.sheet.render(true);
  }, { capture: true });

  // After a redraw.
  hide.ifGone = () => {
    if (current && !current.isConnected && !card?.matches(":hover")) hide();
  };
  return hide;
}
