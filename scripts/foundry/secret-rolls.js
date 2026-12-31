// Keeps the rolls the GM picked secret: a player's goes out blind, the GM's own to the GMs.
import { isSecretRoll } from "../domain/secret-rolls.js";
import { setting } from "../settings.js";

/** PF2e's "Show Secret Checks": players then see the checks the rules call secret. */
export const showsSecretChecks = () => globalThis.game?.pf2e?.settings?.metagame?.secretChecks === true;

/** Recall Knowledge is secret by the rules. */
export const recallIsSecret = () => !showsSecretChecks() || isSecretRoll(setting("secretRolls"), { action: "recall-knowledge" });

// Secret rolls under way, so their roll window can be told from others.
let underWay = 0;

/**
 * Runs `roll(event)`. When the GM keeps this roll secret, the event is a Ctrl-click, which is how PF2e is asked
 * for a secret roll; it then also never offers the player's own thrown or typed dice.
 */
export async function rollFor(what, event, roll) {
  if (!isSecretRoll(setting("secretRolls"), what)) return roll(event);
  underWay += 1;
  try {
    return await roll({ ctrlKey: true, metaKey: false, shiftKey: Boolean(event?.shiftKey) });
  } finally {
    underWay -= 1;
  }
}

/** The roll window lets its user choose who sees the roll: not a player, for a roll the GM keeps secret. */
export function lockSecretMode(app, html) {
  if (!underWay || game.user.isGM || app.context?.messageMode !== "blind") return;
  const select = (html?.[0] ?? html)?.querySelector?.("select[name=messageMode]");
  if (select) select.disabled = true;
}

export function registerSecretMode() {
  Hooks.on("renderCheckModifiersDialog", lockSecretMode);
}

/** Who sees a roll, as the chat is set: given a click, the system would post it for everyone. Ctrl still makes it secret. */
export const asChatIs = () => ({ messageMode: game.settings.get("core", "messageMode") });
