import { I18N, MODULE_ID } from "./constants.js";

/** How small and how big the dock goes: the setting's slider and the dock's own grip. */
export const DOCK_SCALE = Object.freeze({ min: 0.7, max: 1.4, step: 0.05 });

// Each part has a world switch (the GM turns it off for everyone) and, where it makes sense,
// a client switch (a player hides it for themselves). Everything is on by default.
const SETTINGS = {
  dockEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  dockShow: { scope: "client", type: Boolean, default: true },
  dockPinned: { scope: "client", type: Boolean, default: false },
  dockCorner: { scope: "client", type: String, default: "middle", choices: ["middle", "left"] },
  // The GM's party in the empty dock: what is written with each portrait.
  dockParty: { scope: "client", type: String, default: "lines", choices: ["lines", "cards", "portraits"] },
  // Several creatures selected: the dock shows them together, not only the first.
  dockGroupView: { scope: "client", type: Boolean, default: true },
  dockScale: { scope: "client", type: Number, default: 1, range: DOCK_SCALE },
  dockTheme: { scope: "client", type: String, default: "slate", choices: ["slate", "charcoal", "crimson", "verdant", "midnight", "ember", "arcane", "glacier", "starfield", "abyssal", "parchment", "contrast"] },
  // Frosted glass: the map shows through, blurred. How solid the panels stay, in percent.
  dockGlass: { scope: "client", type: Boolean, default: false },
  dockGlassSolid: { scope: "client", type: Number, default: 70, range: { min: 30, max: 95, step: 5 } },
  dockHotbar: { scope: "client", type: Boolean, default: true },
  dockMacros: { scope: "client", type: Boolean, default: true },
  hideMacroBar: { scope: "client", type: Boolean, default: false },
  dockHotbarYield: { scope: "client", type: Boolean, default: true },
  dockAutoFold: { scope: "client", type: Boolean, default: true },
  dockCloseDrawer: { scope: "client", type: Boolean, default: true },
  gmGlowShow: { scope: "client", type: Boolean, default: true },
  // The tabs' order, set by dragging them on the dock.
  dockTabOrder: { scope: "client", config: false, type: Array, default: [] },
  dockSkillOrder: { scope: "client", type: String, default: "standard", choices: ["standard", "az"] },
  dockSlotNames: { scope: "client", type: Boolean, default: false },
  dockCardPlace: { scope: "client", type: String, default: "beside", choices: ["beside", "left", "right", "above"] },
  dockIconsOnly: { scope: "client", type: Boolean, default: false },
  // Edited in a window of its own: see ui/health-states.js.
  healthStates: { scope: "world", config: false, type: Array, default: [] },
  // Edited in a window of its own: see ui/secret-rolls.js.
  secretRolls: { scope: "world", config: false, type: Array, default: [] },
  rollNeededShared: { scope: "world", type: Boolean, default: false },
  // Saves asked of targeted creatures, above the dock: see ui/incoming.js.
  incomingEnabled: { scope: "world", type: Boolean, default: true },
  incomingShow: { scope: "client", type: Boolean, default: true },
  // An attack's damage, for the GM to apply from a card above the dock: see ui/dealt.js.
  incomingDamage: { scope: "world", type: Boolean, default: true },
  // Rolling initiative from a card, with the skill that goes with what a character was doing: see ui/exploring.js.
  initiativeCards: { scope: "world", type: Boolean, default: true },
  // What happened to a character since its last turn, as its turn starts: see ui/since.js.
  sinceTurnShow: { scope: "client", type: Boolean, default: true },
  // A character knocked out goes directly before the creature whose turn it is: see foundry/dropped.js.
  dropMoves: { scope: "world", type: Boolean, default: true },
  // What the defeated carried, for the GM to hand out: see ui/loot.js. The piles themselves are in `loot`.
  lootEnabled: { scope: "world", type: Boolean, default: true },
  loot: { scope: "world", config: false, type: Array, default: [] },
  // The 10-minute break under way: see foundry/break.js.
  break: { scope: "world", config: false, type: Object, default: {} },
  // A selected hazard on the GM's dock, and asking players for the checks it calls for: see ui/hazard.js.
  hazardEnabled: { scope: "world", type: Boolean, default: true },
  // Treat Wounds and Battle Medicine: the odds of each outcome on the DC cards. The GM always sees them.
  medicineOddsShared: { scope: "world", type: Boolean, default: true },
  // Treat Wounds and Battle Medicine: the healing waits on a button in the chat card, for the player to roll.
  medicineOwnDice: { scope: "client", type: Boolean, default: false },
  recallCardStyle: { scope: "client", type: String, default: "detailed", choices: ["detailed", "compact"] },
  statScaleEnabled: { scope: "world", type: Boolean, default: true },
  quickHpEnabled: { scope: "world", type: Boolean, default: true },
  quickHpShow: { scope: "client", type: Boolean, default: true },
  rpFrameEnabled: { scope: "world", type: Boolean, default: true },
  rpFrameShow: { scope: "client", type: Boolean, default: true },
  partyChecksEnabled: { scope: "world", type: Boolean, default: true },
  partyChecksShow: { scope: "client", type: Boolean, default: true },
  // The eye on the party strip: secret checks (on) or a prompt in the chat for the players to roll (off).
  partyChecksSecret: { scope: "client", config: false, type: Boolean, default: true },
  encounterInfoEnabled: { scope: "world", type: Boolean, default: true },
  encounterInfoShow: { scope: "client", type: Boolean, default: true },
  statScaleShow: { scope: "client", type: Boolean, default: true },
  ribbonEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  ribbonShow: { scope: "client", type: Boolean, default: true },
  ribbonStyle: { scope: "client", type: String, default: "plates", choices: ["plates", "strip", "refined", "track", "banners", "spotlight", "carousel"] },
  ribbonPicture: { scope: "client", type: String, default: "token", choices: ["token", "portrait"] },
  ribbonOpacity: { scope: "client", type: Number, default: 100, range: { min: 0, max: 100, step: 5 } },
  ribbonCurrent: { scope: "client", type: String, default: "highlight", choices: ["highlight", "larger", "both"] },
  ribbonControls: { scope: "client", type: String, default: "row", choices: ["row", "column"] },
  partyEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  partyShow: { scope: "client", type: Boolean, default: true },
  partyCompact: { scope: "client", type: Boolean, default: true },
  partyHideInCombat: { scope: "client", type: Boolean, default: true },
  partyBesideDock: { scope: "client", type: Boolean, default: false },
  partyXpMode: { scope: "world", type: String, default: "xp", choices: ["xp", "milestone"] },
  partyXpOnCombatEnd: { scope: "client", type: Boolean, default: false },
  openSidebarOnLoad: { scope: "client", type: Boolean, default: false },
  targetCardEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  targetCardShow: { scope: "client", type: Boolean, default: true },
  creatureCardEnabled: { scope: "world", type: Boolean, default: true },
  creatureCardShow: { scope: "client", type: Boolean, default: true },
  // Players only: the GM clicks tokens to select them.
  clickTargets: { scope: "world", type: Boolean, default: false },
  clockEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  clockShow: { scope: "client", type: Boolean, default: true },
  clockPlace: { scope: "client", type: String, default: "corner", choices: ["corner", "chat"] },
  clockPassTime: { scope: "client", type: Boolean, default: true },
  clockTreat: { scope: "client", type: Boolean, default: true },
  // The GM's switch on the clock: while exploring, everyone's bar is the downtime one.
  downtime: { scope: "world", config: false, type: Boolean, default: false },
  dockBarFollowsMode: { scope: "client", type: Boolean, default: true },
  diceEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  diceShow: { scope: "client", type: Boolean, default: true },
  actionTracker: { scope: "world", type: Boolean, default: true },
  combaterEnabled: { scope: "world", type: Boolean, default: true },
  combaterWindowAside: { scope: "client", type: Boolean, default: true },
  hideDuplicates: { scope: "client", type: Boolean, default: true },
  verdictsEnabled: { scope: "world", type: Boolean, default: true },
  verdictsShow: { scope: "client", type: Boolean, default: true },
  rangesEnabled: { scope: "world", type: Boolean, default: true },
  rangesShow: { scope: "client", type: Boolean, default: true },
  rangePreviewEnabled: { scope: "world", type: Boolean, default: true },
  rangePreviewShow: { scope: "client", type: Boolean, default: true },
  planStripEnabled: { scope: "world", type: Boolean, default: true },
  planStripShow: { scope: "client", type: Boolean, default: true },
  planAddEnabled: { scope: "world", type: Boolean, default: true },
  planAddShow: { scope: "client", type: Boolean, default: true },
  autoFillEnabled: { scope: "world", type: Boolean, default: true },
  autoFillShow: { scope: "client", type: Boolean, default: true },
  turnMenuEnabled: { scope: "world", type: Boolean, default: true },
  turnMenuShow: { scope: "client", type: Boolean, default: true },
  targetIntelEnabled: { scope: "world", type: Boolean, default: true },
  targetIntelShow: { scope: "client", type: Boolean, default: true },
  actionAutoSpend: { scope: "client", type: Boolean, default: true },
  // While an encounter runs, players' tokens outside their turn (or their master's): moves go through, go through with
  // word to the GM, or are stopped. The GM always moves freely. Was a switch: on reads as "block" (domain/turn-lock.js).
  combatMoveLock: { scope: "world", type: String, default: "off", choices: ["off", "warn", "block"] },
};

export function registerSettings(onChange) {
  for (const [key, config] of Object.entries(SETTINGS)) {
    game.settings.register(MODULE_ID, key, {
      name: `${I18N}.Settings.${key}.Name`,
      hint: `${I18N}.Settings.${key}.Hint`,
      config: true,
      onChange: () => onChange?.(key),
      ...config,
      ...(config.choices ? { choices: Object.fromEntries(config.choices.map((choice) => [choice, `${I18N}.Settings.${key}.${choice}`])) } : {}),
    });
  }
}

/** The user's macros are in the dock: by its own setting, or because Foundry's macro bar is hidden for good. */
export const macrosInDock = () => Boolean(setting("dockMacros") || setting("hideMacroBar"));

/** The dock stays open without a creature, showing the user's macros. */
export const dockPinned = () => Boolean(setting("dockShow") && setting("dockPinned"));

export function setting(key) {
  try {
    return game.settings.get(MODULE_ID, key);
  } catch {
    return SETTINGS[key]?.default;
  }
}
