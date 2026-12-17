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
export const giveHeroActions = (actor) => api()?.giveHeroActions(actor);
