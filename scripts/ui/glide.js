/**
 * The tracker's cards glide to their new places when the order changes (a new turn, a delay, a drag), instead of
 * jumping: each card's place is measured before the redraw, and after it each one starts from where it was and
 * slides to where it is now. The card that just finished its turn goes to the back of the line by fading in there,
 * not by sliding over everyone; a creature new to the fight fades in.
 */

const DURATION = 360;
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Each card's key: the creature, or "wrap" for the round line. */
const keyOf = (el) => el.dataset?.combatant ?? (el.classList?.contains("docker-rb-wrap") ? "wrap" : null);

/** Where each card of a list sits on screen now. */
export function measure(list) {
  const places = new Map();
  for (const el of list?.children ?? []) {
    const key = keyOf(el);
    if (key) places.set(key, el.getBoundingClientRect());
  }
  return places;
}

/**
 * How each card moves, from where they were to where they are: "slide" by dx, dy; "enter" for a card that wasn't
 * there, or that finished its turn and goes to the back (`leaving`); nothing for one that stayed put.
 */
export function moves(before, after, { leaving = null } = {}) {
  const out = [];
  for (const [key, now] of after) {
    const was = before.get(key);
    if (!was || key === leaving) {
      out.push({ key, kind: "enter" });
      continue;
    }
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) out.push({ key, kind: "slide", dx, dy });
  }
  return out;
}

/** The cards' keys in order, to tell a redraw that moved something from one that only changed what a card says. */
export const keysOf = (list) => [...(list?.children ?? [])].map(keyOf).filter(Boolean);

/** How long a turn change keeps playing: a redraw within it carries the motion on rather than starting it over. */
export const SETTLE = 900;

/**
 * What a redraw plays. `was` and `now`: the cards' keys before and after; `from` and `to`: who was acting and who is;
 * `recent`: the last turn change ({ acting, leaving, at }). The one that acted goes to the back only on a turn forward
 * (it is then last); going back a turn, everything just slides. Nothing plays when no card moved.
 */
export function turnMotion(was, now, { from = null, to = null, recent = null, at = Date.now() } = {}) {
  const same = was.length === now.length && was.every((k, i) => k === now[i]);
  if (to && from && to !== from) {
    const leaving = now[now.length - 1] === from ? from : null;
    return { play: !same, arrive: true, leaving, elapsed: 0, turn: { acting: to, leaving, at } };
  }
  const elapsed = recent && recent.acting === to ? at - recent.at : Infinity;
  if (elapsed < SETTLE) return { play: true, arrive: true, leaving: recent.leaving, elapsed, turn: recent };
  return { play: !same, arrive: false, leaving: null, elapsed: 0, turn: recent };
}

const still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Plays the moves on the redrawn list. Nothing when the system asks for less motion. `elapsed`: how far into a turn
 * change this redraw comes, so the card going to the back keeps fading in rather than popping in or starting over.
 */
export function glide(list, before, { leaving = null, elapsed = 0 } = {}) {
  if (!list || !before?.size || still()) return;
  const cards = new Map([...list.children].map((el) => [keyOf(el), el]));
  for (const move of moves(before, measure(list), { leaving })) {
    const el = cards.get(move.key);
    if (!el?.animate) continue;
    if (move.kind === "slide") {
      el.animate([{ transform: `translate(${move.dx}px, ${move.dy}px)` }, { transform: "none" }], { duration: DURATION, easing: EASING });
    } else {
      // In after the others have made room.
      const fade = el.animate([{ opacity: 0, transform: "translateY(10px) scale(0.92)" }, { opacity: 1, transform: "none" }], { duration: DURATION, delay: DURATION * 0.45, easing: EASING, fill: "backwards" });
      if (elapsed && fade) fade.currentTime = elapsed;
    }
  }
}
