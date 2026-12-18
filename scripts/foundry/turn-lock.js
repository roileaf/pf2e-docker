// Not your turn: the world setting that keeps players' tokens still outside their turn while an encounter runs.
import { I18N } from "../constants.js";
import { mayMove } from "../domain/turn-lock.js";
import { setting } from "../settings.js";
import { bondOf } from "./bond.js";

/** What mayMove needs of a token or combatant: its turn, and the master it acts with. */
function partOf(token, combatant, combat) {
  const actor = token?.actor ?? combatant?.actor;
  const bond = actor ? bondOf(actor, combat) : null;
  return {
    combatantId: combatant?.id ?? null,
    actorId: actor?.uuid ?? null,
    masterId: bond?.owner?.uuid ?? null,
    shares: bond?.kind === "eidolon",
  };
}

const combatantOf = (combat, token) => [...(combat?.combatants ?? [])].find((c) => c.tokenId === token.id && (!c.sceneId || c.sceneId === token.parent?.id)) ?? null;

export function registerTurnLock() {
  let warned = 0; // dragging several tokens at once warns once
  Hooks.on("preMoveToken", (token) => {
    const { combat, user } = globalThis.game;
    if (user.isGM || !combat?.started || !setting("combatMoveLock")) return true;
    const allowed = mayMove({
      enabled: true,
      isGM: false,
      started: true,
      inCombat: [...combat.combatants].map((c) => c.actor?.uuid).filter(Boolean),
      token: partOf(token, combatantOf(combat, token), combat),
      current: combat.combatant ? partOf(combat.combatant.token, combat.combatant, combat) : null,
    });
    if (!allowed && Date.now() - warned > 1000) {
      warned = Date.now();
      ui.notifications.warn(game.i18n.localize(`${I18N}.Warn.NotYourTurn`));
    }
    return allowed;
  });
}
