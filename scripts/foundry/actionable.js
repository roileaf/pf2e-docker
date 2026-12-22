// PF2e Toolbelt's Actionable: a macro linked to an action runs when the action is used, as from the sheet's Use
// button. The macro gets `use` (the system's own use: chat card, frequency, self-effect) and `cancel`.

const TOOLBELT = "pf2e-toolbelt";

/** The macro Toolbelt links to `item`, or null (no Toolbelt, Actionable's actions off, nothing linked). */
async function linkedMacro(item) {
  const toolbelt = globalThis.game?.toolbelt;
  if (!globalThis.game?.modules?.get(TOOLBELT)?.active || !toolbelt?.api?.actionable?.getActionMacro) return null;
  try {
    if (!toolbelt.getToolSetting?.("actionable", "action")) return null;
    return (await toolbelt.api.actionable.getActionMacro(item)) ?? null;
  } catch (error) {
    console.error("PF2e Docker | Toolbelt actionable macro failed", error);
    return null;
  }
}

/** Whether using `item` runs a macro someone linked to it. */
export const hasLinkedMacro = async (item) => Boolean(await linkedMacro(item));

/**
 * Uses an action item: through the macro Toolbelt's Actionable links to it when there is one, else `use()`.
 * A macro that cancels returns null, so nothing is spent for it.
 */
export async function useActionable(item, use) {
  const macro = await linkedMacro(item);
  if (!macro) return use();
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
    const toolbelt = globalThis.game.toolbelt;
    const text = toolbelt.localize?.("actionable.action.cancel", item);
    if (text) globalThis.ui?.notifications?.warn(text, { localize: false });
  };
  const result = await macro.execute({ actor: item.actor, item, use, cancel });
  return cancelled ? null : result ?? true;
}
