// Hover card with the details of whatever is under the pointer in the dock: an item, a spell, a strike's
// weapon, a system action or a condition. Shift-click an item opens its sheet.
import { I18N } from "../constants.js";
import { actionGlyph, itemCost } from "../domain/glyphs.js";
import { esc } from "./dock-view.js";

const SHOW_DELAY = 450;
const NAME_DELAY = 250; // a button without a visible name says it sooner
const LEAVE_DELAY = 250;
const EDGE = 8;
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

/** What `data-detail` points at: "item:<id>", "strike:<index>", "action:<slug>" or "condition:<slug>". */
export function resolveDetail(actor, detail) {
  const [kind, key] = String(detail ?? "").split(/:(.*)/s);
  if (!key) return null;
  if (kind === "item") return { item: actor?.items?.get(key) ?? null };
  if (kind === "strike") return { item: actor?.system?.actions?.[Number(key)]?.item ?? null };
  if (kind === "condition") {
    const item = actor?.conditions?.bySlug?.(key)?.[0] ?? game.pf2e?.ConditionManager?.getCondition?.(key);
    return { item: item ?? null };
  }
  if (kind === "action") return { action: game.pf2e?.actions?.get?.(key) ?? null };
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
  return [
    [t("Range"), s.range?.value],
    [t("Area"), areaLabel(s.area)],
    [t("Targets"), s.target?.value],
    [t("Defense"), defenseLabel(s.defense, t)],
    [t("Duration"), s.duration?.value],
  ].filter(([, value]) => value);
}

function itemMeta(item) {
  const t = (key) => loc(`${I18N}.Dock.Details.${key}`);
  if (item.type === "spell") return spellMeta(item);
  const meta = [];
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

/** Card HTML for a resolved target. */
async function cardHtml({ item, action }, hint, rank = null, verdict = null) {
  let name; let img; let glyph; let level = ""; let traits; let meta = []; let description;
  if (item) {
    name = item.name;
    img = item.img;
    glyph = item.type === "spell" ? "" : actionGlyph(itemCost(item));
    level = item.type === "spell" ? (item.isCantrip ? loc("PF2E.TraitCantrip") : `${loc("PF2E.Item.Spell.Rank.Label")} ${rank || item.rank}`)
      : item.level && !isMystery(item) ? `${loc("PF2E.LevelLabel")} ${item.level}` : "";
    traits = itemTraits(item);
    const rarity = item.system?.traits?.rarity;
    if (rarity && rarity !== "common" && !isMystery(item)) traits.unshift(rarity);
    meta = itemMeta(item);
    description = await enrich(item.system?.description?.value, item);
  } else if (action) {
    name = loc(action.name);
    img = action.img;
    glyph = actionGlyph(action.cost);
    traits = traitsOf(action);
    description = await enrich(loc(action.description));
  } else return null;
  // Nothing to read (e.g. an NPC's Mandibles): no card at all.
  if (!String(description ?? "").replace(/<[^>]*>/g, "").trim()) return null;
  return `<header>${img ? `<img src="${esc(img)}" alt="">` : ""}<b>${esc(name)}</b>${glyph ? `<span class="action-glyph">${esc(glyph)}</span>` : ""}${level ? `<small>${esc(level)}</small>` : ""}</header>
    ${traits.length ? `<div class="docker-detail-traits">${traits.map((trait) => `<span class="docker-trait" ${traitTooltip(trait)}>${esc(traitLabel(trait))}</span>`).join("")}</div>` : ""}
    ${meta.length ? `<dl>${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    ${verdict?.text ? `<div class="docker-detail-verdict ${verdict.works ? "" : "docker-v-no"}">${esc(verdict.text).replaceAll("\n", "<br>")}</div>` : ""}
    <div class="docker-detail-body">${description || `<em>${esc(loc(`${I18N}.Dock.Details.NoDescription`))}</em>`}</div>
    ${hint ? `<footer>${esc(hint)}</footer>` : ""}`;
}

/** Card HTML for a detail key ("item:id", "strike:0", "action:trip"…), for places outside the dock such as search. */
export async function detailCard(actor, detail, rank = null) {
  const resolved = resolveDetail(actor, detail);
  if (!resolved?.item && !resolved?.action) return null;
  return cardHtml(resolved, "", rank);
}

/** Combater's verdict on a button, else its range (ranges.js). */
function noteOf({ dataset, classList }) {
  return dataset.verdict ? { text: dataset.verdict, works: !classList.contains("docker-v-no") } : { text: dataset.rangeNote, works: !classList.contains("docker-r-out") };
}

/** Whether a button shows only its picture. */
const nameHidden = (target) => {
  const name = target.querySelector(".docker-hb-name");
  return Boolean(name && !name.getClientRects().length);
};

/**
 * Where the card opens: beside the dock, level with its bottom, so the map above keeps its ranges in view. Without
 * room there, above the button. `view.right`: where Foundry's sidebar begins.
 */
export function detailSpot(target, dock, card, view) {
  const before = dock.left - 2 * EDGE;
  const after = view.right - dock.right - 2 * EDGE;
  if (Math.max(before, after) >= card.width) {
    return {
      left: before >= after ? dock.left - EDGE - card.width : dock.right + EDGE,
      top: Math.max(EDGE, Math.min(dock.bottom, view.height - EDGE) - card.height),
    };
  }
  const above = target.top - card.height - 6;
  return {
    left: Math.max(EDGE, Math.min(view.right - card.width - EDGE, target.left + target.width / 2 - card.width / 2)),
    top: above > EDGE ? above : Math.min(view.height - card.height - EDGE, target.bottom + 6),
  };
}

/** Wires the hover card and shift-click-to-open onto the dock's root element. */
export function attachDetails(root, getActor) {
  let timer = null;
  let leaveTimer = null;
  let current = null;
  let card = null;

  const hide = () => {
    clearTimeout(timer);
    clearTimeout(leaveTimer);
    current = null;
    card?.remove();
    card = null;
  };
  // Leaving the target gives the pointer a moment to reach the card, so the card can be scrolled and its links used.
  const hideSoon = () => {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(hide, LEAVE_DELAY);
  };

  const place = (target) => {
    const sidebar = document.querySelector("#sidebar")?.getBoundingClientRect();
    const view = { right: sidebar?.width ? sidebar.left : window.innerWidth, height: window.innerHeight };
    const { left, top } = detailSpot(target.getBoundingClientRect(), root.getBoundingClientRect(), card.getBoundingClientRect(), view);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  const show = async (target) => {
    const resolved = resolveDetail(getActor(), target.dataset.detail);
    if (!resolved) return;
    let html;
    try {
      const hint = target.dataset.hint ?? (resolved.item?.sheet ? loc(`${I18N}.Dock.Details.ShiftHint`) : "");
      html = await cardHtml(resolved, hint, Number(target.dataset.group) || Number(target.dataset.rank) || null, noteOf(target));
    } catch (error) {
      console.error("PF2e Docker | details card failed", target.dataset.detail, error);
      return;
    }
    // With nothing to read, a button that shows only its picture still has to say its name.
    if (!html && nameHidden(target)) html = `<header><b>${esc(target.querySelector(".docker-hb-name").textContent)}</b></header>`;
    if (!html || current !== target || !target.isConnected) return;
    card?.remove();
    card = document.createElement("aside");
    card.className = "docker-detail";
    card.innerHTML = html;
    card.addEventListener("pointerenter", () => clearTimeout(leaveTimer));
    card.addEventListener("pointerleave", hideSoon);
    document.body.append(card);
    place(target);
  };

  root.addEventListener("pointerover", (event) => {
    const target = event.target.closest("[data-detail]");
    if (!target?.dataset.detail) return;
    // A label with a tooltip of its own inside the tile: one of the two at a time.
    const label = event.target.closest("[data-tooltip]");
    if (label && label !== target && target.contains(label)) {
      hide();
      return;
    }
    if (target === current) {
      clearTimeout(leaveTimer);
      return;
    }
    hide();
    current = target;
    timer = setTimeout(() => void show(target), nameHidden(target) ? NAME_DELAY : SHOW_DELAY);
  });
  root.addEventListener("pointerout", (event) => {
    if (!current) return;
    if (event.relatedTarget && (current.contains(event.relatedTarget) || card?.contains(event.relatedTarget))) return;
    if (card) hideSoon();
    else hide();
  });
  root.addEventListener("pointerdown", hide);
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
    // On a bar slot it picks which attack to make.
    if (target?.dataset.action === "condition" || target?.dataset.hotbar !== undefined) return;
    const item = target && resolveDetail(getActor(), target.dataset.detail)?.item;
    if (!item?.sheet || !item.parent) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    hide();
    item.sheet.render(true);
  }, { capture: true });

  return hide;
}
