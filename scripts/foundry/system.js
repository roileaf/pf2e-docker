// Docker runs on Pathfinder 2e and on Starfinder 2e, which is built from the same code: both keep `game.pf2e`
// and `CONFIG.PF2E`. What differs is where the system's files are, and whether Starfinder's rules are in play.

/** "pf2e" or "sf2e". */
export const systemId = () => (globalThis.game?.system?.id === "sf2e" ? "sf2e" : "pf2e");

/** Starfinder is played here: its own system, or Pathfinder with the Starfinder Anachronism content. */
export const playsStarfinder = () => systemId() === "sf2e" || Boolean(globalThis.game?.modules?.get?.("sf2e-anachronism")?.active);

/** A file of the running system, e.g. `icons/conditions/prone.webp`. */
export const systemFile = (path) => `systems/${systemId()}/${path}`;
