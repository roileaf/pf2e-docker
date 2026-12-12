export const MODULE_ID = "pf2e-docker";
export const I18N = "PF2E_DOCKER";
export const FLAG_SCOPE = MODULE_ID;

// The kinds of actor the dock shows.
export const DOCK_TYPES = Object.freeze(["character", "npc", "familiar"]);

// Conditions whose value the dock can raise and lower in place.
export const VALUED_CONDITIONS = Object.freeze([
  "clumsy", "doomed", "drained", "dying", "enfeebled", "frightened", "glitching", "sickened", "slowed", "stunned", "stupefied", "wounded",
]);
