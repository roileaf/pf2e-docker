// The initiative tracker's hover card: a creature's hit points, reaction, conditions and effects with the time they have
// left. The pointer can move onto it, and pointing at a row opens the details card of that condition or effect.
import { MODULE_ID } from "../constants.js";
import { attachDetails, headingTo } from "./details.js";
import { esc } from "./dock-view.js";
import { healthText } from "./target-card.js";
import { ringOf } from "../foundry/creature.js";

const SHOW_DELAY = 300;
// From one creature to the next it comes at once.
const WARM_DELAY = 80;
const LEAVE_DELAY = 250;
const EDGE = 8;
const GAP = 6;
const DETAIL_ROOM = 356;

/** One condition or effect: { detail, label, img, value, left }. `left`: { n, unit, last } or null. */
const rowHtml = ({ detail = "", label, img, value = null, left = null }, tr) => `<li${detail ? ` data-detail="${esc(detail)}" data-hint="${left ? esc(tr(`LeftLong.${left.unit}`, { n: left.n })) : ""}"` : ""}>${img ? `<img src="${esc(img)}" alt="">` : ""}<span>${esc(label)}${value ? ` <b>${esc(value)}</b>` : ""}</span>${left ? `<b${left.last ? ' class="docker-tc-warn"' : ""}>${esc(left.last ? tr("ThisRound") : tr(`LeftCard.${left.unit}`, { n: left.n }))}</b>` : ""}${detail ? '<i class="fa-solid fa-circle-info docker-tc-info"></i>' : ""}</li>`;

/** What runs out soonest comes first, then what has no end of its own, in the order given. */
export const bySoonest = (rows) => [...rows].sort((a, b) => (a.remaining ?? Infinity) - (b.remaining ?? Infinity) || 0);

/** `entry`: the tracker's (ribbonView); `rows`: its conditions and effects; `hint`: what the mouse does on it. */
export function hoverHtml(entry, rows, hint, tr) {
  const { health } = entry;
  const ring = health?.reveal ? ringOf(health) : null;
  const name = [entry.name ?? tr("Unknown"), entry.number].filter(Boolean).join(" ");
  const facts = [
    entry.delaying ? `<span><i class="fa-solid fa-hourglass-half"></i>${esc(tr("Delaying"))}</span>` : "",
    entry.reactionUsed === null ? "" : `<span><span class="action-glyph docker-${entry.reactionUsed ? "spent" : "ready"}">R</span>${esc(tr(entry.reactionUsed ? "ReactionUsed" : "ReactionReady"))}</span>`,
    entry.nameHidden ? `<span><i class="fa-solid fa-signature-slash"></i>${esc(tr("NameHidden"))}</span>` : "",
    entry.targeted ? `<span><i class="fa-solid fa-crosshairs"></i>${esc(tr("TargetedByYou"))}</span>` : "",
  ].join("");
  return `<header><span><b>${esc(name)}</b></span>${healthText(health, tr)}${ring ? `<i class="docker-tc-bar docker-tone-${ring.tone}" style="--ratio:${(Math.max(0, Math.min(1, ring.ratio)) * 100).toFixed(0)}%"></i>` : ""}</header>${facts ? `<div class="docker-hc-facts">${facts}</div>` : ""}${rows.length ? `<ul>${rows.map((row) => rowHtml(row, tr)).join("")}</ul>` : ""}<footer>${esc(hint)}</footer>`;
}

/** Under the creature, or above it at the bottom of the screen, and never past an edge. */
export function hoverSpot(row, card, view) {
  const below = row.bottom + GAP;
  return {
    left: Math.max(EDGE, Math.min(view.width - card.width - EDGE, row.left + row.width / 2 - card.width / 2)),
    top: below + card.height <= view.height - EDGE ? below : Math.max(EDGE, row.top - GAP - card.height),
  };
}

/**
 * Wires the card onto the tracker's root. `viewOf(id)`: { html, actor } for a combatant, or null. Returns { hide, refresh }.
 */
export function attachHoverCard(root, viewOf) {
  let card = null;
  let shown = null;
  let waiting = null;
  let timer = null;
  let leaving = null;
  let hideDetails = null;
  let html = "";
  let last = null;
  // Pressed: it stays away until the pointer has left this creature.
  let pressed = null;
  const rowOf = (id) => root.querySelector(`.docker-rb[data-combatant="${CSS.escape(id)}"]`);

  const hide = () => {
    clearTimeout(timer);
    clearTimeout(leaving);
    leaving = null;
    waiting = null;
    hideDetails?.();
    hideDetails = null;
    card?.remove();
    card = null;
    shown = null;
    html = "";
    document.removeEventListener("pointermove", follow, true);
  };
  const place = () => {
    const row = shown && rowOf(shown);
    if (!row) return hide();
    const { left, top } = hoverSpot(row.getBoundingClientRect(), card.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    return undefined;
  };
  const show = (id) => {
    const view = rowOf(id) ? viewOf(id) : null;
    hide();
    // A menu or the drag of a creature has the screen now.
    if (!view || document.querySelector(".docker-menu, .docker-rb-lifted")) return;
    shown = id;
    ({ html } = view);
    card = document.createElement("aside");
    card.className = `${MODULE_ID} docker-target docker-hover`;
    card.innerHTML = html;
    document.body.append(card);
    place();
    const side = () => (card && card.getBoundingClientRect().right + DETAIL_ROOM < window.innerWidth ? "right" : "left");
    hideDetails = attachDetails(card, () => viewOf(id)?.actor, undefined, { place: side, level: true, pressHides: false });
    document.addEventListener("pointermove", follow, true);
  };
  /** While it is up: it stays as long as the pointer is on the creature, the card or a details card, or on its way there. */
  function follow(event) {
    const at = { x: event.clientX, y: event.clientY };
    const inside = event.target.closest?.(".docker-detail") || card?.contains(event.target) || event.target.closest?.(".docker-rb")?.dataset.combatant === shown;
    const coming = last && card && headingTo(last, at, card.getBoundingClientRect());
    last = at;
    if (inside) {
      clearTimeout(leaving);
      leaving = null;
    } else if (!leaving || coming) {
      clearTimeout(leaving);
      leaving = setTimeout(() => (waiting ? show(waiting) : hide()), LEAVE_DELAY);
    }
  }

  root.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const row = event.target.closest(".docker-rb[data-combatant]");
    const id = row?.dataset.combatant ?? null;
    if (id !== pressed) pressed = null;
    // A button or another module's badge has a tooltip of its own: one of the two at a time.
    const own = event.target.closest("[data-tooltip], button");
    if (own && root.contains(own)) return void hide();
    if (!id || pressed) {
      clearTimeout(timer);
      waiting = null;
      return;
    }
    if (id === shown || id === waiting) return;
    clearTimeout(timer);
    waiting = id;
    // With a card up, the next creature waits for the pointer to be done with it (follow).
    if (card && last && headingTo(last, { x: event.clientX, y: event.clientY }, card.getBoundingClientRect())) return;
    timer = setTimeout(() => show(id), card ? WARM_DELAY : SHOW_DELAY);
  });
  root.addEventListener("pointerleave", () => {
    waiting = null;
    pressed = null;
    clearTimeout(timer);
  });
  root.addEventListener("pointerdown", (event) => {
    pressed = event.target.closest(".docker-rb")?.dataset.combatant ?? null;
    hide();
  }, { capture: true });
  root.addEventListener("wheel", hide, { passive: true });

  return {
    hide,
    /** After a change: the same card, with what is true now. */
    refresh() {
      if (!card) return;
      const view = rowOf(shown) ? viewOf(shown) : null;
      if (!view) return void hide();
      if (view.html !== html) {
        ({ html } = view);
        card.innerHTML = html;
        hideDetails?.ifGone();
      }
      place();
    },
  };
}
