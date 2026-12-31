// "Your hands are full": what gives way to the thing about to be drawn, one at a time until it fits.
import { I18N } from "../constants.js";
import { actionGlyph } from "../domain/glyphs.js";
import { isTracking } from "../foundry/economy-store.js";
import { costWith, isSwap, waysToFree } from "../foundry/hands.js";
import { itemHtml, openMenu } from "./menu.js";

const say = (key, data) => game.i18n.format(`${I18N}.FullHands.${key}`, data);
const ICONS = { loosen: "hand", swap: "right-left", away: "suitcase", drop: "grip-lines" };

/** The menu's items, each with what it adds itself: the button that asked shows the price of the rest. */
export function roomItems(actor, { item, cost, short }, gone, { fighting = false } = {}) {
  const adds = (held, how) => costWith(cost, new Map([...gone, [held, how]]), item).value - costWith(cost, gone, item).value;
  const called = (how) => (how === "away" && isSwap(item, gone) ? "swap" : how);
  return waysToFree(actor, item, short, gone).map(({ item: held, how, frees }) => ({
    value: `${how}:${held.id}`, frees,
    icon: `fa-solid fa-${ICONS[called(how)]}`,
    label: say(called(how), { name: held.name }),
    glyph: fighting && cost?.type === "action" ? actionGlyph(adds(held, how) ? { type: "action", value: adds(held, how) } : { type: "free" }) : "",
  }));
}

/** Asks what gives way, then runs `use` with it: Map of item to how. Null when the menu was closed. */
export function askForRoom(actor, { item, hands, cost, short, anchor }, use) {
  const gone = new Map();
  let left = short;
  const choices = () => roomItems(actor, { item, cost, short: left }, gone, { fighting: isTracking(actor) });
  // A button that is gone from the page has no size. The search's stand-in has a place, though it isn't on the page.
  const place = anchor?.getBoundingClientRect?.().width ? anchor : document.querySelector("#pf2e-docker-dock");
  if (!place || !choices().length) return use(gone);
  return new Promise((resolve, reject) => {
    let answered = false;
    const open = openMenu(place, {
      title: say("Title", { name: item.name }),
      note: say(hands === 2 ? "Two" : "One", { name: item.name }),
      cls: "docker-carry-menu",
      body: () => choices().map(itemHtml).join(""),
      // Both hands are needed and this frees one: the next question is in the same menu.
      stays: (value) => (choices().find((choice) => choice.value === value)?.frees ?? left) < left,
      onPick: (value) => {
        const [how, id] = value.split(":");
        const held = actor.items.get(id);
        const frees = choices().find((choice) => choice.value === value)?.frees ?? 0;
        if (held) gone.set(held, how);
        left -= frees;
        if (left > 0 && choices().length) return undefined;
        answered = true;
        const used = Promise.resolve(use(gone));
        used.then(resolve, reject);
        return used;
      },
      // A pick closes it first, and answers right after.
      onClose: () => setTimeout(() => !answered && resolve(null)),
    });
    if (!open) resolve(null);
  });
}
