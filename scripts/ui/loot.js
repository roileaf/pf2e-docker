// The loot cards above the dock: the GM ticks what the party finds and shows it, the players take it, put it in the
// party's stash or split the coins. Drawn with the other cards (ui/incoming.js).
import { I18N, MODULE_ID } from "../constants.js";
import { UNITS, allTaken, coinsLeft, freeOf, hasCoins, isFree, shownEntries, splitCoins, tickState } from "../domain/loot.js";
import { addPile, ask, closePile, lootable, piles, sharers } from "../foundry/loot.js";
import { setting } from "../settings.js";
import { Dock } from "./dock.js";
import { esc, tipName } from "./dock-view.js";
import { partyMembers } from "./party.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Loot.${key}`, data) : game.i18n.localize(`${I18N}.Loot.${key}`));
const MAX_CARDS = 2;

const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const button = (action, text, attrs = "", cls = "") => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${text}</button>`;
const keyed = (entry) => `data-key="${esc(entry.key)}"`;
const picture = (img) => (img ? `<img src="${esc(img)}" alt="">` : icon("coins"));
const times = (entry) => (entry.quantity > 1 ? ` <small>×${esc(entry.quantity)}</small>` : "");
const typeName = (type) => {
  const label = CONFIG.Item?.typeLabels?.[type];
  return label ? game.i18n.localize(label) : "";
};

/** "3 gp, 6 sp". */
const coinText = (coins) => UNITS.filter((unit) => coins[unit]).map((unit) => `${coins[unit]} ${say(`Unit.${unit}`)}`).join(", ");

const whoHas = (entry) => (entry.gone ? `<small>${esc(say("NotThere"))}</small>` : `<b class="docker-in-good">${esc(entry.to.name)}</b>`);
const coinsWent = (to) => `<b class="docker-in-good">${esc(say(to.kind === "split" ? "WasSplit" : "Stash"))}</b>`;

const head = (about, side, hint) => `<div class="docker-in-row">${icon("sack")}<div class="docker-in-name"><b>${esc(say("Title"))}</b><small>${esc(about)}</small></div>${side}${button("dismiss", icon("xmark"), tipName(hint), "docker-in-x")}</div>`;

/** A tick for several. `data-some`: only some are; a dash, which only a script can draw. */
function tickAll(entries, text, actor = "") {
  const state = tickState(entries);
  return `<label class="docker-loot-all${actor ? " docker-loot-from" : ""}"><input type="checkbox" data-in="tickAll" data-from="${esc(actor)}"${state === "all" ? " checked" : ""}${state === "some" ? " data-some" : ""}${state ? "" : " disabled"}>${esc(text)}</label>`;
}

function gmRow(entry) {
  const real = entry.source?.name;
  const under = [typeName(entry.type), real && real !== entry.name ? say("ReallyIs", { name: real }) : ""].filter(Boolean).join(" · ");
  const does = isFree(entry) ? "" : whoHas(entry) + (entry.to ? button("undo", esc(say("Undo")), keyed(entry)) : "");
  const tick = `<input type="checkbox" data-in="tick" ${keyed(entry)} aria-label="${esc(entry.name)}"${entry.on ? " checked" : ""}${isFree(entry) ? "" : " disabled"}>`;
  return `<div class="docker-in-row docker-loot-row"><label>${tick}${picture(entry.img)}<span class="${entry.on ? "" : "docker-loot-off"}">${esc(entry.name)}${times(entry)}<small>${esc(under)}</small></span></label>${does}</div>`;
}

/** The GM's card. `open`: the list to tick, not only what there is. */
export function gmLoot(pile, { open = false } = {}) {
  const free = freeOf(pile);
  const about = [pile.sources.length > 1 ? say("From", { n: pile.sources.length }) : pile.sources[0]?.name, say(pile.entries.length === 1 ? "Item" : "Items", { n: pile.entries.length }), hasCoins(pile.coins) ? coinText(pile.coins) : ""].filter(Boolean).join(" · ");
  const fold = button("fold", open ? icon("chevron-down") : esc(say("Choose")), open ? tipName(say("Fold")) : "", open ? "docker-in-x" : "docker-in-go");
  if (!open) return `<article class="docker-in-card" data-kind="loot" data-card="${esc(pile.id)}">${head(about, fold, say("CloseHint"))}</article>`;
  const groups = pile.sources.map(({ actor, name }) => {
    const rows = pile.entries.filter((entry) => entry.actor === actor);
    return rows.length ? tickAll(freeOf(pile, actor), name, actor) + rows.map(gmRow).join("") : "";
  }).join("");
  const coins = hasCoins(pile.coins) ? `<div class="docker-in-row docker-loot-row">${icon("coins")}<span>${esc(coinText(pile.coins))}</span>${pile.coinsTo ? coinsWent(pile.coinsTo) + button("undoCoins", esc(say("Undo"))) : ""}</div>` : "";
  const everyone = pile.entries.length ? tickAll(free, say("SelectAll")) : "";
  return `<article class="docker-in-card docker-loot" data-kind="loot" data-card="${esc(pile.id)}">${head(about, fold, say("CloseHint"))}${everyone}<div class="docker-loot-list">${groups}${coins}</div>`
    + `<div class="docker-in-row"><span class="docker-in-name"><small>${esc(say("Shown", { n: shownEntries(pile).length, all: pile.entries.length }))}</small></span>${button("show", esc(say(pile.shown ? "Hide" : "Show")), "", "docker-in-go")}</div></article>`;
}

/** A player's card. `view`: { taker, heroes }: who gets what they take, and how many share the coins. */
export function playerLoot(pile, { taker = null, heroes = 0 } = {}) {
  const entries = shownEntries(pile);
  const stash = (action, attrs) => button(action, esc(say("Stash")), attrs);
  const rows = entries.map((entry) => {
    const does = isFree(entry)
      ? (taker ? button("take", esc(say("Take")), `${keyed(entry)} ${tipName(say("TakeHint", { name: taker }))}`, "docker-in-go") : "") + stash("stash", keyed(entry))
      : whoHas(entry);
    return `<div class="docker-in-row docker-loot-row">${picture(entry.img)}<span class="${isFree(entry) ? "" : "docker-loot-off"}">${esc(entry.name)}${times(entry)}<small>${esc(typeName(entry.type))}</small></span>${does}</div>`;
  }).join("");
  let coins = "";
  if (hasCoins(pile.coins)) {
    const { each, rest } = splitCoins(pile.coins, heroes);
    const shares = heroes && hasCoins(each) ? [say("Each", { coins: coinText(each), n: heroes }), hasCoins(rest) ? say("Rest", { coins: coinText(rest) }) : ""].filter(Boolean).join(", ") : "";
    const does = pile.coinsTo ? coinsWent(pile.coinsTo) : (shares ? button("split", esc(say("Split")), "", "docker-in-go") : "") + stash("stashCoins", "");
    coins = `<div class="docker-in-row docker-loot-row">${icon("coins")}<span>${esc(coinText(pile.coins))}<small>${esc(pile.coinsTo ? "" : shares)}</small></span>${does}</div>`;
  }
  const left = entries.filter(isFree).length + (coinsLeft(pile) ? 1 : 0);
  return `<article class="docker-in-card docker-in-mine docker-loot" data-kind="loot" data-card="${esc(pile.id)}">${head(say("Left", { n: left }), "", say("DismissHint"))}<div class="docker-loot-list">${rows}${coins}</div></article>`;
}

/** The piles the GM has unfolded, on this computer. */
const unfolded = new Set();
const redraw = () => Hooks.callAll(`${MODULE_ID}.loot`);

/** Who gets what this player takes: the character on the dock when it is theirs, else their own. */
export function takerOf(user = game.user, docked = Dock.instance?.actor) {
  const party = partyMembers();
  return [docked, user.character].find((actor) => actor?.isOwner && party.some((member) => member.uuid === actor.uuid)) ?? null;
}

/** For the cards above the dock. `shows(key, done, mark)`: whether a card is still up for a player. */
export function lootEntries(shows) {
  const entry = (pile, html) => ({ key: `loot:${pile.id}`, card: { id: pile.id, time: pile.at }, rows: [], pile, html });
  if (game.user.isGM) return piles().map((pile) => entry(pile, gmLoot(pile, { open: unfolded.has(pile.id) }))).slice(-MAX_CARDS);
  const view = { taker: takerOf()?.name ?? null, heroes: sharers().length };
  // Shown again, a dismissed card comes back only when there is more to take.
  return piles().filter((pile) => pile.shown && (shownEntries(pile).length || hasCoins(pile.coins)))
    .filter((pile) => shows(`loot:${pile.id}`, allTaken(pile), JSON.stringify(shownEntries(pile).map(({ to }) => to?.uuid))))
    .map((pile) => entry(pile, playerLoot(pile, view))).slice(-MAX_CARDS);
}

const WARNINGS = { gone: "Gone", late: "Late", spent: "Spent", nogm: "NoGm", failed: "Failed" };

/** A click on one of the cards' buttons. */
export async function lootClick({ pile }, { action, key, from }) {
  if (action === "fold") {
    if (!unfolded.delete(pile.id)) unfolded.add(pile.id);
    return;
  }
  const request = {
    take: { does: "take", key, to: takerOf()?.uuid },
    stash: { does: "take", key, to: "stash" },
    split: { does: "coins", kind: "split" },
    stashCoins: { does: "coins", kind: "stash" },
    tick: { does: "tick", key },
    tickAll: { does: "tickAll", actor: from },
    show: { does: "show" },
    undo: { does: "undo", key },
    undoCoins: { does: "undoCoins" },
  }[action];
  if (!request) return;
  const answer = await ask({ pile: pile.id, ...request });
  if (WARNINGS[answer]) ui.notifications.warn(say(WARNINGS[answer]));
}

export const dismissLoot = ({ pile }) => {
  unfolded.delete(pile.id);
  return closePile(pile.id);
};

/** The GM's button: the selected chests and bodies, or the scene's, to hand out. */
export async function openLoot() {
  if (!setting("lootEnabled")) return;
  const actors = lootable();
  // The same bodies again: their pile, with who took what.
  const known = piles().findLast((pile) => !actors.length || actors.some(({ uuid }) => pile.sources.some(({ actor }) => actor === uuid)));
  const id = known?.id ?? (actors.length ? await addPile(actors) : null);
  if (!id) return void ui.notifications.info(say(actors.length ? "Empty" : "Nothing"));
  unfolded.add(id);
  redraw();
}

export const lootStripButton = () => (setting("lootEnabled") ? `<button type="button" class="docker-pc-loot" data-party-loot ${tipName(say("Strip"))} data-tooltip-direction="UP">${icon("sack")}</button>` : "");
