// PF2e Toolbelt's Hero Actions: the cards a character drew from the Hero Point Deck, read and played through Toolbelt's
// own API, so its rules (a hero point per use, drawing up to the points, trading) stay its own. Docker's own windows
// write the same flag Toolbelt keeps (flags.pf2e-toolbelt.heroActions.actions: [{ name, uuid }]) and send its own
// trade request, so Toolbelt on every other client goes on working with them.
import { deckEntries, giveWrites, splitHeroText, swapCards } from "../domain/hero-cards.js";

const TOOLBELT = "pf2e-toolbelt";
const HAND = "heroActions.actions";
const api = () => globalThis.game?.toolbelt?.api?.heroActions ?? null;
const toolSetting = (key) => {
  try {
    return globalThis.game.toolbelt.getToolSetting("heroActions", key);
  } catch {
    return undefined;
  }
};

/** A character's hand: [{ name, uuid }]. */
export const handOf = (actor) => {
  try {
    return api()?.getHeroActions(actor) ?? [];
  } catch {
    return [];
  }
};

const setHand = (actor, hand) => actor.setFlag(TOOLBELT, HAND, hand.map(({ name, uuid }) => ({ name, uuid })));

/** Whether a change to an actor touched its hand. */
export const handChanged = (change) => foundry.utils.hasProperty(change ?? {}, `flags.${TOOLBELT}.${HAND}`)
  || Object.keys(change ?? {}).some((key) => key.startsWith(`flags.${TOOLBELT}.heroActions`));

const cards = new Map();

/** A card to show: { uuid, name, trigger, effect }, its text enriched. Kept once read. */
export async function heroCard(uuid, name = "") {
  if (cards.has(uuid)) return cards.get(uuid);
  const text = await heroActionText(uuid);
  const editor = foundry.applications.ux.TextEditor.implementation;
  const { trigger, effect } = splitHeroText(text?.description ?? "", uuid);
  const card = {
    uuid,
    name: text?.name || name,
    trigger: trigger ? await editor.enrichHTML(trigger) : "",
    effect: effect ? await editor.enrichHTML(effect) : "",
  };
  if (text) cards.set(uuid, card);
  return card;
}

/** The whole deck: { table, unique, canMark, cards: [{ uuid, name, trigger, effect, resultId, drawn }] }, or null. */
export async function heroDeck() {
  const table = await api()?.getDeckTable?.();
  if (!table) return null;
  const entries = deckEntries(table.results?.contents ?? [...(table.results ?? [])]);
  const full = await Promise.all(entries.map(async (entry) => ({ ...entry, ...(await heroCard(entry.uuid, entry.label)) })));
  full.sort((a, b) => a.name.localeCompare(b.name));
  const unique = table.replacement === false;
  return { table, unique, canMark: unique && !table.inCompendium && Boolean(table.isOwner), cards: full.filter((card) => card.name) };
}

/** Toolbelt's settings that shape the windows. */
export const heroRules = () => ({ trade: toolSetting("trade") !== false, private: Boolean(toolSetting("private")), count: Number(toolSetting("count")) || 0 });

const whisperGMs = () => (heroRules().private ? { whisper: game.users.filter((user) => user.isGM).map((user) => user.id) } : {});

/** A chat card: a title, then for each actor their picture, name and the cards (linked). */
export function handChatHtml(title, lines, icon = "diamond") {
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rows = lines.map((l) => `<li><img src="${esc(l.img)}" alt=""><span>${esc(l.name)}</span><b>${l.cards.map((card) => `@UUID[${card.uuid}]{${esc(card.name).replace(/[{}]/g, "")}}`).join(", ")}</b></li>`).join("");
  return `<div class="docker-xp-card docker-hero-chat"><header><i class="fa-solid fa-${esc(icon)}"></i> <b>${esc(title)}</b></header><ul class="docker-xp-list">${rows}</ul></div>`;
}

/**
 * Gives `picks` ([{ name, uuid, resultId }]) to each of `actors` who doesn't hold them yet. `markDrawn`: marks them
 * drawn in a deck where each card comes up once. `chat`: posts who got what. Returns the writes.
 */
export async function giveHeroCards(actors, picks, { deck = null, markDrawn = false, chat = true, title = "" } = {}) {
  const byId = new Map(actors.map((actor) => [actor.id, actor]));
  const hands = Object.fromEntries(actors.map((actor) => [actor.id, handOf(actor)]));
  const writes = giveWrites(hands, actors.map((actor) => actor.id), picks);
  await Promise.all(writes.map(({ id, hand }) => setHand(byId.get(id), hand)));
  if (markDrawn && deck?.canMark) {
    const ids = [...new Set(picks.map((card) => card.resultId).filter(Boolean))].filter((id) => !deck.table.results.get(id)?.drawn);
    if (ids.length) await deck.table.updateEmbeddedDocuments("TableResult", ids.map((_id) => ({ _id, drawn: true })));
  }
  if (chat && writes.length) {
    await ChatMessage.create({
      content: handChatHtml(title, writes.map(({ id, added }) => ({ name: byId.get(id)?.name, img: byId.get(id)?.img, cards: added })), "gift"),
      speaker: ChatMessage.getSpeaker({ user: game.user }),
      ...whisperGMs(),
    });
  }
  return writes;
}

/** The characters `actor` can trade with: [{ actor, hand, hidden }], `hidden` when Toolbelt keeps their hand private. */
export function tradePartners(actor) {
  const hidden = heroRules().private;
  return game.actors.filter((other) => other !== actor && other.type === "character" && other.hasPlayerOwner)
    .map((other) => ({ actor: other, hand: handOf(other), hidden: hidden && !other.isOwner }))
    .filter((partner) => partner.hand.length);
}

/** Who answers a trade for `actor`: the player whose character it is, else an owner who is on, else the GM. */
function answererOf(actor) {
  const users = game.users;
  return users.getDesignatedUser?.((user) => user.active && user.character === actor)
    ?? users.getDesignatedUser?.((user) => user.active && !user.isGM && actor.testUserPermission(user, "OWNER"))
    ?? users.activeGM;
}

/**
 * Offers `give` from `actor` for `take` (or for one they choose, when null) from `other`. Both yours and the card
 * named: swapped at once. Otherwise Toolbelt's own request goes to whoever answers for them, who sees Toolbelt's prompt.
 * Returns "swapped", "sent" or a reason it couldn't.
 */
export async function offerTrade(actor, give, other, take, { title = "" } = {}) {
  if (other.isOwner && actor.isOwner && take) {
    const swapped = swapCards(handOf(actor), handOf(other), give, take);
    if (!swapped) return "gone";
    await setHand(actor, swapped.mine);
    await setHand(other, swapped.theirs);
    const card = (hand, uuid) => hand.find((c) => c.uuid === uuid);
    await ChatMessage.create({
      content: handChatHtml(title, [
        { name: actor.name, img: actor.img, cards: [card(swapped.mine, take)] },
        { name: other.name, img: other.img, cards: [card(swapped.theirs, give)] },
      ], "right-left"),
      speaker: ChatMessage.getSpeaker({ actor }),
      ...whisperGMs(),
    });
    return "swapped";
  }
  const answerer = answererOf(other);
  if (!answerer) return "nobody";
  game.socket.emit(`module.${TOOLBELT}`, {
    type: "heroActions.request",
    origin: { action: give, actor: actor.id, user: game.user.id },
    target: { action: take ?? null, actor: other.id, user: answerer.id },
  });
  return "sent";
}

/** Whether Toolbelt is running with its Hero Actions turned on. */
export function heroActionsOn() {
  try {
    return Boolean(api() && globalThis.game.toolbelt.getToolSetting?.("heroActions", "enabled"));
  } catch {
    return false;
  }
}

/**
 * A character's hero actions, or null when there is nothing to show (no Toolbelt, the tool off, not a character).
 * `draw`: how many more it may draw; `discard`: how many it must give up; `canTrade`, `isGM`: what the header offers.
 */
export function heroActionData(actor, points = null) {
  if (actor?.type !== "character" || !heroActionsOn()) return null;
  let data;
  try {
    data = api().getHeroActionsTemplateData(actor);
  } catch (error) {
    console.error("PF2e Docker | Toolbelt hero actions failed", error);
    return null;
  }
  if (!data) return null;
  return heroActionView(data, { points, isGM: Boolean(globalThis.game?.user?.isGM) });
}

/** The dock's view of Toolbelt's template data. `points`: the hero points left. */
export function heroActionView(data, { points = null, isGM = false } = {}) {
  const actions = (data.actions ?? []).filter((a) => a?.uuid).map((a) => ({ uuid: a.uuid, name: a.name ?? "" }));
  const noPoint = Number.isFinite(points) && points < 1;
  return {
    actions,
    // Toolbelt refuses a use without a point, or while more must be discarded first.
    usable: Boolean(data.canUse) && !noPoint && !data.mustDiscard,
    noPoint,
    draw: data.mustDraw ? Number(data.diff) || 0 : 0,
    discard: data.mustDiscard ? Number(data.diff) || 0 : 0,
    canTrade: Boolean(data.canTrade),
    isGM,
  };
}

/** A hero action's name and text, from its journal page, without Toolbelt's error toasts. */
export async function heroActionText(uuid) {
  const doc = await globalThis.fromUuid?.(uuid).catch(() => null);
  if (!doc) return null;
  const page = doc.documentName === "JournalEntry" ? doc.pages?.contents?.[0] : doc;
  return { name: page?.name ?? doc.name ?? "", description: page?.text?.content ?? "" };
}

export const useHeroAction = (actor, uuid) => api()?.useHeroAction(actor, uuid);
export const heroActionToChat = (actor, uuid) => api()?.sendActionToChat(actor, uuid);
export const discardHeroAction = (actor, uuid) => api()?.discardHeroActions(actor, [uuid]);
export const drawHeroActions = (actor) => api()?.drawHeroActions(actor);

/** The compendium journal pages a deck's cards point at. */
export function deckPages(results = []) {
  const pages = new Set();
  for (const result of results) {
    const uuid = result?.documentUuid ?? /@UUID\[([\w.-]+)\]/.exec(result?.description ?? "")?.[1];
    if (uuid?.startsWith("Compendium.") && uuid.includes(".JournalEntryPage.")) pages.add(uuid);
  }
  return [...pages];
}

/** Answers fromUuidSync for `pages` (uuid → page) and leaves every other call to `original`. */
export const knownPages = (pages, original) => function fromUuidSync(uuid, options) {
  return pages.get(uuid) ?? original.call(this, uuid, options);
};

const deckLookup = new Map();
let lookupOn = false;

/**
 * Foundry 14's fromUuidSync throws for any page inside a compendium journal, and that is how Toolbelt names the cards
 * it draws (here, or on the GM's side for a player's draw). Loads the deck's pages once and lets fromUuidSync answer
 * for those pages alone; every other call goes on as before.
 */
export async function loadHeroDeckPages() {
  if (!heroActionsOn()) return;
  try {
    const table = await api().getDeckTable();
    deckLookup.clear();
    await Promise.all(deckPages(table?.results ?? []).map(async (uuid) => {
      const page = await globalThis.fromUuid(uuid).catch(() => null);
      if (page) deckLookup.set(uuid, page);
    }));
  } catch (error) {
    console.warn("PF2e Docker | couldn't load the hero point deck", error);
  }
  if (!lookupOn && deckLookup.size) {
    globalThis.fromUuidSync = knownPages(deckLookup, globalThis.fromUuidSync);
    lookupOn = true;
  }
}
