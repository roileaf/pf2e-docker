// Not your turn: the world setting on players' tokens outside their turn while an encounter runs. Off; warn, where
// the move goes through and the GM is told; or block.
import { I18N, MODULE_ID } from "../constants.js";
import { moveLockMode, moveVerdict, nextMoveLock } from "../domain/turn-lock.js";
import { setting } from "../settings.js";
import { bondOf } from "./bond.js";

/** What moveVerdict needs of a token or combatant: its turn, and the master it acts with. */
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

/** The mode now, from the setting. */
export const moveLockNow = () => moveLockMode(setting("combatMoveLock"));

/** The GM's toggle: the next mode, for everyone. */
export const cycleMoveLock = () => game.settings.set(MODULE_ID, "combatMoveLock", nextMoveLock(moveLockNow()));

/** "allow", "warn" or "block" for a move of `token` by a user who is or isn't the GM. */
function verdictFor(token, isGM) {
  const { combat } = globalThis.game;
  const mode = moveLockNow();
  // An encounter on another scene has no say here.
  if (mode === "off" || isGM || !combat?.started || (combat.scene && token.parent?.id !== combat.scene.id)) return "allow";
  return moveVerdict({
    mode,
    isGM,
    started: true,
    inCombat: [...combat.combatants].map((c) => c.actor?.uuid).filter(Boolean),
    token: partOf(token, combatantOf(combat, token), combat),
    current: combat.combatant ? partOf(combat.combatant.token, combat.combatant, combat) : null,
  });
}

/** One notice for a drag of several tokens. */
function once() {
  let last = 0;
  return (message) => {
    if (Date.now() - last < 1000) return;
    last = Date.now();
    ui.notifications.warn(message);
  };
}

export function registerTurnLock() {
  const warnMover = once();
  const warnGM = once();
  // A world from when the setting was a switch: it is written back as its mode.
  const stored = setting("combatMoveLock");
  if (game.users.activeGM?.isSelf && stored !== moveLockNow()) void game.settings.set(MODULE_ID, "combatMoveLock", moveLockNow());
  Hooks.on("preMoveToken", (token) => {
    const verdict = verdictFor(token, game.user.isGM);
    if (verdict === "block") warnMover(game.i18n.localize(`${I18N}.Warn.NotYourTurn`));
    if (verdict === "warn") warnMover(game.i18n.localize(`${I18N}.Warn.NotYourTurnTold`));
    return verdict !== "block";
  });
  // Foundry tells every client of a move, and who made it: the GM's own hears of one out of turn.
  Hooks.on("moveToken", (token, _movement, _operation, user) => {
    if (!game.user.isGM || !user || user.isGM || verdictFor(token, false) !== "warn") return;
    warnGM(game.i18n.format(`${I18N}.Warn.MovedOutOfTurn`, { user: user.name, token: token.name }));
  });
}
