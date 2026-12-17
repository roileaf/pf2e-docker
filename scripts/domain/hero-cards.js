// Hero actions as cards: what a deck holds, what a card says, and what giving or trading them changes. Pure.

/** The journal of the system's Hero Point Deck: its pages open with the trigger, then the effect. */
export const HERO_DECK_JOURNAL = "Compendium.pf2e.journals.JournalEntry.BSp4LUSaOmUyjBko";

const LINK = /@UUID\[([\w.-]+)\](?:\{([^}]*)\})?/;

/** A deck's table results as cards: { uuid, label, resultId, drawn }, once each, in the table's order. */
export function deckEntries(results = []) {
  const seen = new Set();
  const entries = [];
  for (const result of results) {
    const link = LINK.exec(result?.description ?? "");
    const uuid = result?.documentUuid ?? link?.[1];
    if (!uuid || seen.has(uuid)) continue;
    seen.add(uuid);
    const label = result?.documentUuid ? result.description || result.name || "" : link?.[2] ?? "";
    entries.push({ uuid, label: String(label).trim(), resultId: result?._id ?? result?.id ?? null, drawn: Boolean(result?.drawn) });
  }
  return entries;
}

/**
 * A card's text split in two: the trigger (the first paragraph of a page from the system's deck) and the effect. Pages
 * of other decks are all effect.
 */
export function splitHeroText(html = "", uuid = "") {
  const text = String(html ?? "").trim();
  if (!uuid.startsWith(HERO_DECK_JOURNAL)) return { trigger: "", effect: text };
  const first = /^<p>([\s\S]*?)<\/p>/.exec(text);
  if (!first) return { trigger: "", effect: text };
  const effect = text.slice(first[0].length).replace(/^\s*<hr\s*\/?>\s*/, "").trim();
  return effect ? { trigger: first[1].trim(), effect } : { trigger: "", effect: text };
}

/**
 * What Give writes: for each actor, their hand with the picked cards they don't hold yet added. `hands`: actor id →
 * [{ name, uuid }]; `picks`: [{ name, uuid }]. Actors who would get nothing new are left out.
 */
export function giveWrites(hands, targets, picks) {
  return targets.map((id) => {
    const hand = hands[id] ?? [];
    const held = new Set(hand.map((card) => card.uuid));
    const added = picks.filter((card) => card?.uuid && card.name && !held.has(card.uuid));
    return added.length ? { id, added, hand: [...hand, ...added.map(({ name, uuid }) => ({ name, uuid }))] } : null;
  }).filter(Boolean);
}

/** Who holds each card already, among `targets`: uuid → [actor id]. */
export function holders(hands, targets) {
  const map = {};
  for (const id of targets) for (const card of hands[id] ?? []) (map[card.uuid] ??= []).push(id);
  return map;
}

/** Two hands after one card of each changes sides; null if either card isn't there. */
export function swapCards(mine, theirs, give, take) {
  const out = mine.find((card) => card.uuid === give);
  const into = theirs.find((card) => card.uuid === take);
  if (!out || !into) return null;
  return { mine: [...mine.filter((card) => card !== out), into], theirs: [...theirs.filter((card) => card !== into), out] };
}

/** The cards in `now` that weren't in `before` (by uuid, counting repeats). */
export function newCards(before = [], now = []) {
  const left = before.map((card) => card.uuid);
  return now.filter((card) => {
    const at = left.indexOf(card.uuid);
    if (at === -1) return true;
    left.splice(at, 1);
    return false;
  });
}

/** The deck filtered by a search: name, trigger or effect text, any case. */
export function searchCards(cards, query) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return cards;
  const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, " ").toLowerCase();
  return cards.filter((card) => {
    const text = `${card.name} ${plain(card.trigger)} ${plain(card.effect)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
