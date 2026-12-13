// Ctrl+Shift-click: use an action without it counting toward the turn. The dock spends nothing of its own, and PF2e
// Combater (with `api.turn.untracked`) leaves the chat cards it posts meanwhile uncounted too.
import { untrackedInCombater } from "./combater.js";
import { turnFor } from "./economy-store.js";

// Creatures with an untracked use under way, and how many.
const open = new Map();
// The creature whose Alt-click is running its synchronous part, so a menu it opens can carry the scope on.
let clicking = null;

/** Whether a use by this creature is untracked right now. */
export const isUntracked = (actor) => Boolean(actor && open.get(actor));

/** Runs `use` untracked for `actor`; returns what it returns. */
export async function runUntracked(actor, use) {
  if (!actor) return use();
  open.set(actor, (open.get(actor) ?? 0) + 1);
  const before = clicking;
  try {
    clicking = actor;
    const combatant = turnFor(actor)?.combatant ?? null;
    const running = combatant ? untrackedInCombater(combatant, use) : use();
    clicking = before;
    return await running;
  } finally {
    clicking = before;
    const left = (open.get(actor) ?? 1) - 1;
    if (left > 0) open.set(actor, left);
    else open.delete(actor);
  }
}

/** A menu's pick, carried into the untracked scope of the Alt-click that opened the menu, if any. */
export function carryUntracked(pick) {
  const actor = clicking;
  return actor ? (...args) => runUntracked(actor, () => pick(...args)) : pick;
}

/** Ctrl (Cmd on a Mac) with Shift: the click that uses something without counting it. */
export const untrackedClick = (event) => Boolean(event && (event.ctrlKey || event.metaKey) && event.shiftKey);

// The click without those keys, so PF2e neither rolls secretly (Ctrl) nor skips the roll dialog (Shift).
const plainClick = (event) => new Proxy(event, {
  get: (target, key) => {
    if (key === "ctrlKey" || key === "metaKey" || key === "shiftKey") return false;
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

/** A dock action handler that a Ctrl+Shift-click runs untracked for the creature `actorOf()` returns. */
export function onUntrackedClick(handler, actorOf) {
  return function (event, ...rest) {
    const actor = untrackedClick(event) ? actorOf() : null;
    return actor ? runUntracked(actor, () => handler.call(this, plainClick(event), ...rest)) : handler.call(this, event, ...rest);
  };
}
