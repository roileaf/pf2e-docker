// PF2e Toolbelt's Hero Actions: the cards a character drew from the Hero Point Deck, read and played through Toolbelt's
// own API, so its rules (a hero point per use, drawing up to the points, trading) stay its own.

const api = () => globalThis.game?.toolbelt?.api?.heroActions ?? null;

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
export const tradeHeroAction = (actor) => api()?.tradeHeroAction(actor);
/** The compendium journal pages a deck's cards point at, which Toolbelt's Give can't name on its own. */
export function deckPages(results = []) {
  const pages = new Set();
  for (const result of results) {
    const uuid = result?.documentUuid ?? /@UUID\[([\w.-]+)\]/.exec(result?.description ?? "")?.[1];
    if (uuid?.startsWith("Compendium.") && uuid.includes(".JournalEntryPage.")) pages.add(uuid);
  }
  return [...pages];
}

/**
 * Answers fromUuidSync for `pages` (uuid → page) and leaves every other call to `original`. Foundry 14's fromUuidSync
 * throws for any page inside a compendium journal, which is how Toolbelt's Give names a deck's cards.
 */
export const knownPages = (pages, original) => function fromUuidSync(uuid, options) {
  return pages.get(uuid) ?? original.call(this, uuid, options);
};

export async function giveHeroActions(actor) {
  const tool = api();
  if (!tool) return;
  const pages = new Map();
  try {
    const table = await tool.getDeckTable();
    await Promise.all(deckPages(table?.results ?? []).map(async (uuid) => {
      const page = await globalThis.fromUuid(uuid).catch(() => null);
      if (page) pages.set(uuid, page);
    }));
  } catch (error) {
    console.warn("PF2e Docker | couldn't load the hero point deck", error);
  }
  if (!pages.size) return tool.giveHeroActions(actor);
  // Only while Toolbelt's Give window is up.
  const original = globalThis.fromUuidSync;
  const patched = knownPages(pages, original);
  globalThis.fromUuidSync = patched;
  try {
    return await tool.giveHeroActions(actor);
  } finally {
    if (globalThis.fromUuidSync === patched) globalThis.fromUuidSync = original;
  }
}
