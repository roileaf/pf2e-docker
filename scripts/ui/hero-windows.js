// Docker's own windows for PF2e Toolbelt's Hero Actions: a character's hand as cards, the GM's Give, Trade, and the
// cards flipping in when a character gets new ones. Toolbelt keeps the rules and the data (see foundry/hero-actions.js).
import { I18N } from "../constants.js";
import { holders, newCards, searchCards } from "../domain/hero-cards.js";
import { storyPoints } from "../foundry/actor-data.js";
import {
  discardHeroAction, drawHeroActions, giveHeroCards, handChanged, handOf, heroActionData, heroActionToChat, heroActionsOn, heroCard,
  heroDeck, heroRules, offerTrade, tradePartners, useHeroAction,
} from "../foundry/hero-actions.js";
import { esc } from "./dock-view.js";

const t = (key, data = {}) => Object.entries(data).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), game.i18n.localize(`${I18N}.Dock.HeroActions.${key}`));

/* ---------- a card ---------- */

/**
 * One card. `card`: { uuid, name, trigger, effect }. `cls`: extra classes; `badges`: small tags under the name (HTML);
 * `tools`: buttons at its foot (HTML). Pure.
 */
export function heroCardHtml(card, { cls = "", badges = "", tools = "", pick = false, compact = false } = {}) {
  if (compact) {
    // A tile: the name and when to play it; the whole card shows in the window's preview.
    const when = card.trigger ? card.trigger.replace(/<[^>]*>/g, "") : String(card.effect ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return `<article class="docker-hc docker-hc-tile ${cls}" data-uuid="${esc(card.uuid)}"${pick ? ' tabindex="0" role="button"' : ""}>
      <header><i class="fa-solid fa-diamond"></i><b>${esc(card.name)}</b>${pick ? '<i class="docker-hc-check fa-solid fa-check"></i>' : ""}</header>
      <p class="docker-hc-when">${esc(when)}</p>${badges ? `<div class="docker-hc-badges">${badges}</div>` : ""}
    </article>`;
  }
  const trigger = card.trigger ? `<div class="docker-hc-trigger"><small>${esc(t("Trigger"))}</small>${card.trigger}</div>` : "";
  return `<article class="docker-hc ${cls}" data-uuid="${esc(card.uuid)}"${pick ? ' tabindex="0" role="button"' : ""}>
    <header><i class="fa-solid fa-diamond"></i><b>${esc(card.name)}</b>${pick ? '<i class="docker-hc-check fa-solid fa-check"></i>' : ""}</header>
    ${badges ? `<div class="docker-hc-badges">${badges}</div>` : ""}${trigger}<div class="docker-hc-effect">${card.effect || ""}</div>
    ${tools ? `<footer>${tools}</footer>` : ""}
  </article>`;
}

const back = () => `<article class="docker-hc docker-hc-back"><i class="fa-solid fa-diamond"></i></article>`;
const tool = (name, icon, label, { disabled = false, cls = "" } = {}) => `<button type="button" class="${cls}" data-hc="${name}"${disabled ? " disabled" : ""}><i class="fa-solid fa-${icon}"></i> ${esc(label)}</button>`;

/* ---------- the window ---------- */

const open = new Map();

/**
 * A window in the middle of the screen, over a dim backdrop. `key`: one window per key, opened again it comes to the
 * front. `draw()`: { body, foot } HTML. `onClick(button, event)` for `[data-hc]` and card clicks. Esc, the cross or a
 * click on the backdrop close it.
 */
export function openWindow(key, { title, cls = "", aside = false, draw, onClick, onOpen = () => {}, onClose = () => {} }) {
  open.get(key)?.close();
  const shade = document.createElement("div");
  // `aside`: leaves the rest of the screen usable, and the keyboard where it is.
  shade.className = `docker-ha-shade${aside ? " docker-ha-aside" : ""}`;
  const box = document.createElement("section");
  box.className = `docker-ha ${cls}`;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  shade.append(box);
  const redraw = () => {
    const { body, foot = "" } = draw();
    const scroll = box.querySelector(".docker-ha-body")?.scrollTop ?? 0;
    box.innerHTML = `<header class="docker-ha-head"><b>${esc(title)}</b><button type="button" class="docker-ha-close" data-hc="close" aria-label="${esc(t("Close"))}"><i class="fa-solid fa-xmark"></i></button></header><div class="docker-ha-body">${body}</div>${foot ? `<footer class="docker-ha-foot">${foot}</footer>` : ""}`;
    const pane = box.querySelector(".docker-ha-body");
    if (pane) pane.scrollTop = scroll;
  };
  const controller = new AbortController();
  const handle = {
    box,
    redraw,
    close: () => {
      if (!shade.isConnected) return;
      shade.remove();
      controller.abort();
      open.delete(key);
      onClose();
    },
  };
  redraw();
  document.body.append(shade);
  open.set(key, handle);
  shade.addEventListener("pointerdown", (event) => {
    if (event.target === shade) handle.close();
  }, { signal: controller.signal });
  box.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hc]");
    if (button?.dataset.hc === "close") return handle.close();
    // A link in a card's text opens what it links to, not the card.
    if (!button && event.target.closest("a.content-link, a.inline-roll")) return;
    const card = button ? null : event.target.closest(".docker-hc[data-uuid]");
    if (button || card) onClick(button ?? card, event);
  }, { signal: controller.signal });
  box.addEventListener("keydown", (event) => {
    // Its keys stay its own: Foundry would read digits as hotbar keys.
    event.stopPropagation();
    if (event.key === "Escape") handle.close();
    else if ((event.key === "Enter" || event.key === " ") && event.target.matches(".docker-hc[data-uuid]")) {
      event.preventDefault();
      onClick(event.target, event);
    }
  }, { signal: controller.signal });
  onOpen(handle, controller.signal);
  if (aside) return handle;
  // The search box, else the window's main button, else its first.
  (box.querySelector(".docker-ha-search") ?? box.querySelector("button.docker-hc-go:not(:disabled)") ?? box.querySelector("[data-hc]:not([data-hc=close])"))?.focus();
  return handle;
}

/** Redraws a window each time `actors`' hands or hero points change, until it closes. */
function follow(signal, actors, update) {
  const ids = () => new Set(actors().map((actor) => actor.id));
  const hook = Hooks.on("updateActor", (actor) => {
    if (ids().has(actor.id)) void update();
  });
  signal.addEventListener("abort", () => Hooks.off("updateActor", hook));
}

const loaded = async (hand) => Promise.all(hand.map((card) => heroCard(card.uuid, card.name)));

/** The preview pane: the whole card, or a hint until a tile is pointed at. */
const previewHtml = (card) => `<aside class="docker-ha-preview">${card ? heroCardHtml(card) : `<p class="docker-ha-empty">${esc(t("PreviewHint"))}</p>`}</aside>`;

/** Shows the full card of whichever tile the pointer or focus is on; `state.preview` keeps it through redraws. */
function withPreview(box, signal, find, state) {
  const show = (event) => {
    const uuid = event.target.closest?.(".docker-hc-tile[data-uuid]")?.dataset.uuid;
    if (!uuid || uuid === state.preview) return;
    const card = find(uuid);
    const pane = box.querySelector(".docker-ha-preview");
    if (!card || !pane) return;
    state.preview = uuid;
    pane.outerHTML = previewHtml(card);
  };
  box.addEventListener("pointerover", show, { signal });
  box.addEventListener("focusin", show, { signal });
}

/* ---------- a character's hand ---------- */

/** The hand of `actor`, each card with Use, Chat and Discard; Draw, Trade and (for the GM) Give at the foot. */
export async function openHeroHand(actor) {
  if (!actor || !heroActionsOn()) return null;
  let cards = await loaded(handOf(actor));
  let view = heroActionData(actor, storyPoints(actor)?.value ?? null);
  const draw = () => {
    const points = storyPoints(actor);
    const pips = points ? `<span class="docker-ha-points" data-tooltip="${esc(t("Points"))}" aria-label="${esc(`${t("Points")}: ${points.value}/${points.max}`)}">${Array.from({ length: points.max }, (_, i) => `<i class="${i < points.value ? "docker-on" : ""}"></i>`).join("")}</span>` : "";
    const why = view?.noPoint ? t("NoPoint") : view?.discard ? t("MustDiscard") : "";
    const tools = () => [
      tool("use", "diamond", t("Use"), { disabled: !view?.usable, cls: "docker-hc-go" }),
      tool("chat", "comment", t("ChatShort")),
      tool("discard", "trash", t("Discard")),
    ].join("");
    const body = cards.length
      ? `${why ? `<p class="docker-ha-note">${esc(why)}</p>` : ""}<div class="docker-hc-row">${cards.map((card) => heroCardHtml(card, { tools: tools() })).join("")}</div>`
      : `<p class="docker-ha-empty">${esc(t("Empty"))}</p>`;
    const foot = [
      pips,
      `<span class="docker-ha-grow"></span>`,
      view?.draw ? tool("draw", "plus", `${t("Draw")} (${view.draw})`, { cls: "docker-hc-go" }) : "",
      view?.canTrade && heroRules().trade ? tool("trade", "right-left", t("Trade")) : "",
      game.user.isGM ? tool("give", "gift", t("Give")) : "",
    ].join("");
    return { body, foot };
  };
  return openWindow(`hand:${actor.id}`, {
    title: t("HandTitle", { name: actor.name }),
    cls: "docker-ha-hand",
    draw,
    onOpen: (handle, signal) => follow(signal, () => [actor], async () => {
      cards = await loaded(handOf(actor));
      view = heroActionData(actor, storyPoints(actor)?.value ?? null);
      handle.redraw();
    }),
    onClick: (target) => {
      const uuid = target.closest(".docker-hc")?.dataset.uuid;
      const kind = target.dataset.hc;
      if (kind === "use" && uuid) void useHeroAction(actor, uuid);
      else if (kind === "chat" && uuid) void heroActionToChat(actor, uuid);
      else if (kind === "discard" && uuid) void discardHeroAction(actor, uuid);
      else if (kind === "draw") void drawFor(actor);
      else if (kind === "trade") void openHeroTrade(actor);
      else if (kind === "give") void openHeroGive([actor]);
    },
  });
}

/* ---------- the GM's Give ---------- */

const partyCharacters = () => (game.actors.party?.members ?? []).filter((actor) => actor?.type === "character");

/** The GM's Give: the whole deck as cards, picked for one or more party members at once. */
export async function openHeroGive(chosen = []) {
  if (!game.user.isGM || !heroActionsOn()) return null;
  const deck = await heroDeck();
  if (!deck) {
    ui.notifications.warn(t("NoDeck"));
    return null;
  }
  const people = [...new Set([...partyCharacters(), ...chosen.filter((actor) => actor?.type === "character")])];
  const targets = new Set(chosen.filter((actor) => people.includes(actor)).map((actor) => actor.id));
  if (!targets.size && people.length) targets.add(people[0].id);
  const picked = new Set();
  const state = { query: "", showDrawn: false, markDrawn: true, chat: true, preview: null };
  const byId = (id) => people.find((actor) => actor.id === id);

  const grid = () => {
    const hands = Object.fromEntries(people.map((actor) => [actor.id, handOf(actor)]));
    const held = holders(hands, [...targets]);
    const shown = searchCards(deck.cards, state.query).filter((card) => state.showDrawn || !deck.unique || !card.drawn || picked.has(card.uuid));
    if (!shown.length) return `<p class="docker-ha-empty">${esc(t("NoMatch"))}</p>`;
    return `<div class="docker-hc-grid">${shown.map((card) => {
      const who = held[card.uuid] ?? [];
      const all = targets.size > 0 && who.length === targets.size;
      const badges = [
        deck.unique && card.drawn ? `<span class="docker-hc-tag">${esc(t("Drawn"))}</span>` : "",
        who.length ? `<span class="docker-hc-tag docker-hc-held">${esc(t("HeldBy", { names: who.map((id) => byId(id)?.name.split(/\s+/)[0]).join(", ") }))}</span>` : "",
      ].join("");
      const cls = [picked.has(card.uuid) ? "docker-hc-picked" : "", all ? "docker-hc-dim" : ""].filter(Boolean).join(" ");
      return heroCardHtml(card, { cls, badges, pick: true, compact: true });
    }).join("")}</div>`;
  };

  const draw = () => {
    const chips = people.map((actor) => `<button type="button" class="docker-ha-who${targets.has(actor.id) ? " docker-on" : ""}" data-hc="who" data-id="${esc(actor.id)}" aria-pressed="${targets.has(actor.id)}"><img src="${esc(actor.img)}" alt=""><span>${esc(actor.name.split(/\s+/)[0])}</span><small>${handOf(actor).length}</small></button>`).join("");
    const body = `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(t("GiveTo"))}</span><span class="docker-ha-whos">${chips}</span></div>
      <div class="docker-ha-bar"><input type="search" class="docker-ha-search" placeholder="${esc(t("Search"))}" value="${esc(state.query)}" aria-label="${esc(t("Search"))}">
      ${deck.unique ? `<label class="docker-ha-check"><input type="checkbox" data-hc-opt="showDrawn"${state.showDrawn ? " checked" : ""}> ${esc(t("ShowDrawn"))}</label>` : ""}</div>
      <div class="docker-ha-split"><div class="docker-ha-grid-wrap">${grid()}</div>${previewHtml(deck.cards.find((card) => card.uuid === state.preview))}</div>`;
    const foot = [
      `<span class="docker-ha-sum">${esc(t("Picked", { n: picked.size }))}</span>`,
      `<span class="docker-ha-grow"></span>`,
      deck.canMark ? `<label class="docker-ha-check"><input type="checkbox" data-hc-opt="markDrawn"${state.markDrawn ? " checked" : ""}> ${esc(t("MarkDrawn"))}</label>` : "",
      `<label class="docker-ha-check"><input type="checkbox" data-hc-opt="chat"${state.chat ? " checked" : ""}> ${esc(t("PostChat"))}</label>`,
      tool("give", "gift", t("GiveN", { n: picked.size }), { disabled: !picked.size || !targets.size, cls: "docker-hc-go" }),
    ].join("");
    return { body, foot };
  };

  const handle = openWindow("give", {
    title: t("GiveTitle"),
    cls: "docker-ha-give",
    draw,
    onOpen: (h, signal) => {
      const byUuid = new Map(deck.cards.map((card) => [card.uuid, card]));
      withPreview(h.box, signal, (uuid) => byUuid.get(uuid), state);
      // Typing filters the cards without drawing the search box again, so it keeps its focus.
      h.box.addEventListener("input", (event) => {
        if (!event.target.matches(".docker-ha-search")) return;
        state.query = event.target.value;
        h.box.querySelector(".docker-ha-grid-wrap").innerHTML = grid();
      }, { signal });
      h.box.addEventListener("change", (event) => {
        const opt = event.target.dataset?.hcOpt;
        if (!opt) return;
        state[opt] = event.target.checked;
        if (opt === "showDrawn") h.box.querySelector(".docker-ha-grid-wrap").innerHTML = grid();
      }, { signal });
      follow(signal, () => people, async () => h.redraw());
    },
    onClick: async (target) => {
      const kind = target.dataset.hc;
      if (kind === "who") {
        const id = target.dataset.id;
        if (targets.has(id)) targets.delete(id);
        else targets.add(id);
      } else if (kind === "give") {
        const picks = deck.cards.filter((card) => picked.has(card.uuid));
        handle.close();
        await giveHeroCards([...targets].map(byId).filter(Boolean), picks, { deck, markDrawn: state.markDrawn, chat: state.chat, title: t("Given") });
        return;
      } else if (target.matches(".docker-hc[data-uuid]")) {
        const uuid = target.dataset.uuid;
        if (picked.has(uuid)) picked.delete(uuid);
        else picked.add(uuid);
      } else return;
      handle.redraw();
      handle.box.querySelector(".docker-ha-search")?.blur();
    },
  });
  return handle;
}

/* ---------- Trade ---------- */

/** Trade: one of `actor`'s cards for one of another character's, or for one they choose. */
export async function openHeroTrade(actor) {
  if (!actor || !heroActionsOn()) return null;
  const view = heroActionData(actor, storyPoints(actor)?.value ?? null);
  if (!view?.canTrade || !heroRules().trade) {
    ui.notifications.warn(t(view?.discard ? "MustDiscard" : "CantTrade"));
    return null;
  }
  const partners = tradePartners(actor);
  if (!partners.length) {
    ui.notifications.warn(t("NoPartner"));
    return null;
  }
  const mine = await loaded(handOf(actor));
  const theirs = new Map(await Promise.all(partners.map(async (p) => [p.actor.id, p.hidden ? [] : await loaded(p.hand)])));
  const state = { give: null, with: partners[0].actor.id, take: null, choose: false, preview: null };
  const findCard = (uuid) => mine.find((card) => card.uuid === uuid) ?? [...theirs.values()].flat().find((card) => card.uuid === uuid);
  const partner = () => partners.find((p) => p.actor.id === state.with);

  const draw = () => {
    const p = partner();
    // Their choice when their hand is private; yours to leave to them when it isn't, unless you run them too.
    const theyChoose = p.hidden || (state.choose && !p.actor.isOwner);
    const tabs = partners.map(({ actor: other, hand }) => `<button type="button" class="docker-ha-who${other.id === state.with ? " docker-on" : ""}" data-hc="with" data-id="${esc(other.id)}"><img src="${esc(other.img)}" alt=""><span>${esc(other.name.split(/\s+/)[0])}</span><small>${hand.length}</small></button>`).join("");
    const their = p.hidden
      ? `<p class="docker-ha-note">${esc(t("Hidden"))}</p><div class="docker-hc-row">${p.hand.map(back).join("")}</div>`
      : `<div class="docker-hc-list${theyChoose ? " docker-hc-faded" : ""}">${theirs.get(p.actor.id).map((card) => heroCardHtml(card, { cls: state.take === card.uuid && !theyChoose ? "docker-hc-picked" : "", pick: true, compact: true })).join("")}</div>`;
    const choose = !p.hidden && !p.actor.isOwner ? `<label class="docker-ha-check"><input type="checkbox" data-hc-opt="choose"${state.choose ? " checked" : ""}> ${esc(t("LetChoose"))}</label>` : "";
    const body = `<div class="docker-ha-side" data-side="mine"><h4>${esc(t("YourCard"))}</h4><div class="docker-hc-list">${mine.map((card) => heroCardHtml(card, { cls: state.give === card.uuid ? "docker-hc-picked" : "", pick: true, compact: true })).join("")}</div></div>
      <div class="docker-ha-swap"><i class="fa-solid fa-right-left"></i></div>
      <div class="docker-ha-side" data-side="theirs"><h4>${esc(t("TheirCard"))}</h4><div class="docker-ha-whos">${tabs}</div>${choose}${their}</div>
      ${previewHtml(findCard(state.preview))}`;
    const ready = state.give && (theyChoose || state.take);
    const foot = `<span class="docker-ha-grow"></span>${tool("offer", "handshake", t(p.actor.isOwner && !theyChoose ? "Swap" : "Offer"), { disabled: !ready, cls: "docker-hc-go" })}`;
    return { body, foot };
  };

  const handle = openWindow(`trade:${actor.id}`, {
    title: t("TradeTitle", { name: actor.name }),
    cls: "docker-ha-trade",
    draw,
    onOpen: (h, signal) => {
      withPreview(h.box, signal, findCard, state);
      h.box.addEventListener("change", (event) => {
        if (event.target.dataset?.hcOpt !== "choose") return;
        state.choose = event.target.checked;
        h.redraw();
      }, { signal });
    },
    onClick: async (target) => {
      const kind = target.dataset.hc;
      if (kind === "with") {
        state.with = target.dataset.id;
        state.take = null;
      } else if (kind === "offer") {
        const p = partner();
        const take = p.hidden || (state.choose && !p.actor.isOwner) ? null : state.take;
        handle.close();
        const result = await offerTrade(actor, state.give, p.actor, take, { title: t("Traded") });
        if (result === "sent") ui.notifications.info(t("Sent", { name: p.actor.name }));
        else if (result === "nobody") ui.notifications.warn(t("Nobody", { name: p.actor.name }));
        else if (result === "gone") ui.notifications.warn(t("Gone"));
        return;
      } else if (target.matches(".docker-hc[data-uuid]")) {
        const side = target.closest("[data-side]")?.dataset.side;
        if (side === "mine") state.give = state.give === target.dataset.uuid ? null : target.dataset.uuid;
        else if (side === "theirs") state.take = state.take === target.dataset.uuid ? null : target.dataset.uuid;
      } else return;
      handle.redraw();
    },
  });
  return handle;
}

/* ---------- new cards ---------- */

/** The cards `actor` just got, flipping in one after another. */
export async function revealHeroCards(actor, added) {
  const shown = await loaded(added);
  if (!shown.length) return null;
  return openWindow(`reveal:${actor.id}`, {
    title: t("NewTitle", { name: actor.name }),
    cls: "docker-ha-reveal",
    draw: () => ({
      body: `<div class="docker-hc-row">${shown.map((card, i) => heroCardHtml(card, { cls: "docker-hc-flip", tools: "" }).replace("<article ", `<article style="--i:${i}" `)).join("")}</div>`,
      foot: `<span class="docker-ha-grow"></span>${tool("hand", "layer-group", t("OpenHand"))}${tool("close", "check", t("Ok"), { cls: "docker-hc-go" })}`,
    }),
    onClick: (target) => {
      if (target.dataset.hc === "hand") void openHeroHand(actor);
      open.get(`reveal:${actor.id}`)?.close();
    },
  });
}

const expected = new Set();

/** Draws for `actor` through Toolbelt; the new cards are shown here once they arrive. */
export function drawFor(actor) {
  if (!actor) return;
  expected.add(actor.id);
  return drawHeroActions(actor);
}

/**
 * Shows each character's new cards to whoever plays them as they arrive (a draw, a gift, a trade), and to whoever
 * drew them from here. The GM, who gives them, isn't shown what they gave.
 */
export function watchHeroHands() {
  const seen = new Map();
  const remember = (actor) => seen.set(actor.id, handOf(actor));
  for (const actor of game.actors ?? []) if (actor.type === "character") remember(actor);
  Hooks.on("updateActor", (actor, change) => {
    if (actor.type !== "character" || !handChanged(change) || !heroActionsOn()) return;
    const before = seen.get(actor.id) ?? [];
    remember(actor);
    const added = newCards(before, handOf(actor));
    const asked = expected.delete(actor.id);
    if (!added.length) return;
    if (asked || (!game.user.isGM && actor.isOwner)) void revealHeroCards(actor, added);
  });
}
