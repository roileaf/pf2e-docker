// This module's settings, sorted into folding groups on Foundry's settings page. Foundry lists them flat, in the order
// they were registered; the rows themselves stay Foundry's own.
import { I18N, MODULE_ID } from "../constants.js";
import { usesDocker } from "../settings.js";

/** Every setting and menu on the page, each in one group: a part's switches first, then how it looks and behaves. */
export const SETTING_GROUPS = [
  { id: "dock", icon: "fa-table-columns", keys: ["dockerFor", "dockEnabled", "dockShow", "dockTheme", "dockGlass", "dockGlassSolid", "dockScale", "dockLocked", "dockCorner", "dockPinned", "dockParty", "dockGroupView", "hazardEnabled", "dockAutoFold", "dockFollowTurn", "dockCloseDrawer", "dockCardPlace", "dockSkillOrder", "quickHpEnabled", "quickHpShow", "statScaleEnabled", "statScaleShow", "rpFrameEnabled", "rpFrameShow", "gmGlowShow"] },
  { id: "bar", icon: "fa-grip", keys: ["dockHotbar", "dockBarFollowsMode", "dockSlotNames", "dockIconsOnly", "dockMacros", "hideMacroBar", "dockHotbarYield"] },
  { id: "turns", icon: "fa-bolt", keys: ["actionTracker", "actionAutoSpend", "lowerStunned", "recharges", "fallCards", "confusedCards", "npcHands", "fullHands", "hideDuplicates", "combatMoveLock", "initiativeCards", "openingCards", "nextTurnShow", "sinceTurnShow", "fightSummary", "putAway", "dropMoves", "rangesEnabled", "rangesShow", "rangePreviewEnabled", "rangePreviewShow"] },
  { id: "combater", icon: "fa-chess-knight", keys: ["combaterEnabled", "combaterWindowAside", "verdictsEnabled", "verdictsShow", "planStripEnabled", "planStripShow", "planAddEnabled", "planAddShow", "autoFillEnabled", "autoFillShow", "turnMenuEnabled", "turnMenuShow", "targetIntelEnabled", "targetIntelShow"] },
  { id: "ribbon", icon: "fa-list-ol", keys: ["ribbonEnabled", "ribbonShow", "ribbonStyle", "ribbonPicture", "ribbonOpacity", "ribbonCurrent", "ribbonControls", "encounterInfoEnabled", "encounterInfoShow"] },
  { id: "party", icon: "fa-users", keys: ["partyEnabled", "partyShow", "partyCompact", "partyHideInCombat", "partyBesideDock", "partyChecksEnabled", "partyChecksShow", "partyXpMode", "partyXpOnCombatEnd", "lootEnabled"] },
  { id: "creatures", icon: "fa-id-card", keys: ["creatureCardEnabled", "creatureCardShow", "clickTargets", "targetCardEnabled", "targetCardShow", "healthStatesMenu"] },
  { id: "rolls", icon: "fa-dice-d20", keys: ["incomingEnabled", "incomingShow", "handledCards", "cardsWait", "cardOutlines", "incomingDamage", "damageDying", "dropHeld", "reactionCards", "strikeRerolls", "hitDamage", "pairedStrikes", "flatChecks", "askTarget", "skillResults", "monsterFollowUps", "critSpecialization", "buffSpells", "persistentHelp", "secretRollsMenu", "rollNeededShared", "recallCardStyle", "medicineOddsShared", "medicineOwnDice"] },
  { id: "around", icon: "fa-clock", keys: ["clockEnabled", "clockShow", "clockPlace", "clockPassTime", "clockTreat", "diceEnabled", "diceShow", "openSidebarOnLoad", "lightSidebar"] },
];

/** The groups left open, so saving and coming back shows them as they were. All folded at first: the whole list in view. */
const open = new Set();

export function groupSettings(app, html) {
  const root = html?.querySelector ? html : html?.[0] ?? app?.element;
  const section = root?.querySelector(`[data-category="${MODULE_ID}"]`);
  if (!section || section.querySelector(".docker-settings-group, .docker-settings-none")) return;
  // Nothing here does anything for a player without Docker.
  if (!usesDocker()) {
    const note = document.createElement("p");
    note.className = "hint docker-settings-none";
    note.textContent = game.i18n.localize(`${I18N}.SettingsGmOnly`);
    section.replaceChildren(note);
    return;
  }
  const rowFor = (key) => section.querySelector(`[name="${MODULE_ID}.${key}"], [data-key="${MODULE_ID}.${key}"]`)?.closest(".form-group");
  const groups = [];
  for (const { id, icon, keys } of SETTING_GROUPS) {
    // Players see only their own browser's settings.
    const rows = keys.map(rowFor).filter(Boolean);
    if (!rows.length) continue;
    const group = document.createElement("details");
    group.className = "docker-settings-group";
    group.open = open.has(id);
    const summary = document.createElement("summary");
    summary.innerHTML = `<i class="fa-solid ${icon}" inert></i>`;
    const count = document.createElement("small");
    count.textContent = rows.length;
    summary.append(` ${game.i18n.localize(`${I18N}.SettingsGroup.${id}`)} `, count);
    summary.addEventListener("click", () => (group.open ? open.delete(id) : open.add(id)));
    group.append(summary, ...rows);
    groups.push({ id, group });
  }
  section.prepend(...groups.map(({ group }) => group));

  // Foundry's search hides the rows that don't match: unfold what is left, then fold it back.
  const search = root.querySelector('input[type="search"]');
  const follow = () => {
    for (const { id, group } of groups) group.open = Boolean(search.value.trim()) || open.has(id);
  };
  search?.addEventListener("input", follow);
  if (search?.value) follow();
}
