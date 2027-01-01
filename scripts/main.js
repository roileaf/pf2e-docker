import { MODULE_ID } from "./constants.js";
import { registerAutomations } from "./foundry/automations.js";
import { registerSettings, setting, usesDocker } from "./settings.js";
import { Dock, dockActor, registerDock } from "./ui/dock.js";
import { registerHotbarKeys } from "./ui/hotbar.js";
import { registerGroupKeys } from "./ui/groups.js";
import { registerRanges } from "./ui/ranges.js";
import { loadWeaponArt } from "./foundry/weapon-art.js";
import { openSearch } from "./ui/search.js";
import { registerShown, showPointed } from "./ui/show-players.js";
import { nextPanel } from "./ui/keys.js";
import { registerRibbon } from "./ui/ribbon.js";
import { registerParty, registerPartyInlineChecks } from "./ui/party.js";
import { isCardOpen, registerCreatureCard, toggleCardByKey } from "./ui/creature-card.js";
import { registerTargetCard } from "./ui/target-card.js";
import { registerClock, registerDiceTray } from "./ui/clock.js";
import { registerCombaterWindow } from "./ui/combater-window.js";
import { registerTurnStartFill } from "./foundry/turn-start.js";
import { tokenFor, trackLayout } from "./ui/overlay.js";
import { lightSidebar, openSidebar } from "./foundry/sidebar.js";
import { registerHealthStates } from "./ui/health-states.js";
import { registerSecretRolls } from "./ui/secret-rolls.js";
import { registerSecretMode } from "./foundry/secret-rolls.js";
import { registerHeroRerolls } from "./foundry/gm.js";
import { renderRecallCard, rerenderRecallCards } from "./ui/recall-card.js";
import { watchPictures } from "./ui/pictures.js";
import { watchHeroHands } from "./ui/hero-windows.js";
import { loadHeroDeckPages } from "./foundry/hero-actions.js";
import { listenForMedicine, renderMedicineCard } from "./foundry/medicine.js";
import { registerSceneJournalPicker, watchOpenedJournals } from "./ui/journals.js";
import { registerCounter, renderCounterCard } from "./foundry/counter.js";
import { askCounter, attachCounteract } from "./ui/counteract-window.js";
import { registerIncoming } from "./ui/incoming.js";
import { registerLoot } from "./foundry/loot.js";
import { renderAsk } from "./foundry/hazard.js";
import { applyTheme } from "./ui/theme.js";
import { isDockerTip, quickTips } from "./ui/quick-tips.js";
import { registerDropped } from "./foundry/dropped.js";
import { registerTurnLock } from "./foundry/turn-lock.js";
import { registerDelay } from "./foundry/delay.js";
import { groupSettings } from "./ui/settings-groups.js";

// Overlays by the client setting that shows or hides them.
const overlays = {};
let card = null;
let light = null;

Hooks.once("init", () => {
  registerHealthStates();
  registerSecretRolls();
  registerSecretMode();
  registerHeroRerolls();
  registerCounter(askCounter);
  const saves = registerIncoming();
  registerLoot();
  registerDropped();
  registerDelay();
  Hooks.on("renderChatMessageHTML", renderRecallCard);
  Hooks.on("renderChatMessageHTML", renderMedicineCard);
  Hooks.on("renderChatMessageHTML", renderCounterCard);
  Hooks.on("renderChatMessageHTML", attachCounteract);
  Hooks.on("renderChatMessageHTML", renderAsk);
  Hooks.on("renderSettingsConfig", groupSettings);
  registerSettings((key) => {
    if (key === "dockTheme" || key === "dockGlass" || key === "dockGlassSolid") {
      applyTheme();
      return;
    }
    if (key === "lightSidebar") return void light?.set(setting("lightSidebar"));
    if (key === "incomingEnabled" || key === "incomingShow" || key === "handledCards" || key === "incomingDamage" || key === "damageDying" || key === "dropHeld" || key === "putAway" || key === "skillResults" || key === "monsterFollowUps" || key === "critSpecialization" || key === "buffSpells" || key === "persistentHelp" || key === "initiativeCards" || key === "sinceTurnShow" || key === "nextTurnShow" || key === "reactionCards" || key === "strikeRerolls" || key === "flatChecks" || key === "fallCards" || key === "confusedCards" || key === "cardOutlines" || key === "fightSummary" || key === "fightReport" || key === "loot" || key === "break") return void saves.scheduleRefresh();
    if (key === "healthStates") {
      for (const overlay of [...Object.values(overlays), Dock.instance]) overlay?.scheduleRefresh();
      card?.refresh();
      return;
    }
    if (key === "lootEnabled") {
      saves.scheduleRefresh();
      overlays.party?.scheduleRefresh();
      Dock.instance?.scheduleRefresh();
      return;
    }
    // The GM's downtime switch: the clock says so, and every dock brings up its downtime bar.
    if (key === "downtime") {
      overlays.clock?.scheduleRefresh();
      Dock.instance?.scheduleRefresh();
      return;
    }
    if (key === "combaterEnabled" || key === "hideDuplicates" || key === "dockShow" || key === "actionTracker" || key === "creatureCardEnabled" || key === "creatureCardShow") overlays.ribbon?.scheduleRefresh();
    if (key === "hideDuplicates" || key === "dockShow") overlays.party?.scheduleRefresh();
    if (key === "partyBesideDock") return void overlays.party?.pin();
    if (key === "recallCardStyle") return void rerenderRecallCards();
    // The eye is in the frames' strip and in the GM's empty dock.
    if (key === "partyChecksSecret") {
      overlays.party?.scheduleRefresh();
      Dock.instance?.scheduleRefresh();
      return;
    }
    const overlay = { ribbonShow: "ribbon", ribbonStyle: "ribbon", ribbonPicture: "ribbon", ribbonOpacity: "ribbon", ribbonCurrent: "ribbon", ribbonControls: "ribbon", partyShow: "party", clockShow: "clock", clockPlace: "clock", clockPassTime: "clock", clockTreat: "clock", diceShow: "dice", partyChecksEnabled: "party", partyChecksShow: "party", encounterInfoEnabled: "ribbon", encounterInfoShow: "ribbon", partyCompact: "party", partyHideInCombat: "party", partyXpMode: "party", combatMoveLock: "ribbon" }[key];
    if (overlay) {
      overlays[overlay]?.scheduleRefresh();
      // The dock says whose turn it is while the tracker doesn't.
      if (key === "ribbonShow") Dock.instance?.scheduleRefresh();
      return;
    }
    if (key === "hideMacroBar") document.body.classList.toggle("docker-hide-hotbar", Boolean(setting("hideMacroBar")));
    if (key === "hazardEnabled") saves.scheduleRefresh();
    const dock = Dock.instance;
    if (!dock) return;
    if (["dockShow", "dockMacros", "dockPinned", "hideMacroBar", "dockCorner", "hazardEnabled"].includes(key)) dock.follow(setting("dockShow") ? dockActor() : null);
    else dock.scheduleRefresh();
  });
  registerHotbarKeys(() => Dock.instance);
  registerGroupKeys(() => Dock.instance);
  game.keybindings.register(MODULE_ID, "focusDock", {
    name: "PF2E_DOCKER.Keys.FocusDock",
    hint: "PF2E_DOCKER.Keys.FocusDockHint",
    editable: [{ key: "KeyD", modifiers: ["Alt"] }],
    precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
    onDown: () => nextPanel([Dock.instance, overlays.ribbon, overlays.party]),
  });
  game.keybindings.register(MODULE_ID, "showPlayers", {
    name: "PF2E_DOCKER.Keys.ShowPlayers",
    hint: "PF2E_DOCKER.Keys.ShowPlayersHint",
    editable: [{ key: "KeyL", modifiers: ["Alt"] }],
    restricted: true,
    precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
    onDown: () => showPointed(Dock.instance),
  });
  game.keybindings.register(MODULE_ID, "creatureCard", {
    name: "PF2E_DOCKER.Keys.CreatureCard",
    hint: "PF2E_DOCKER.Keys.CreatureCardHint",
    editable: [{ key: "KeyC", modifiers: ["Alt"] }],
    precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
    onDown: () => toggleCardByKey(setting("dockShow") && Dock.instance?.actor && !Dock.instance.showsCrowd ? tokenFor(Dock.instance.actor) : null),
  });
  registerShown(() => (setting("dockShow") ? Dock.instance : null));
  game.keybindings.register(MODULE_ID, "search", {
    name: "PF2E_DOCKER.Keys.Search",
    editable: [{ key: "KeyK", modifiers: ["Control"] }],
    precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
    onDown: () => {
      // What it finds is one creature's: not while the dock shows several.
      if (!Dock.instance?.actor || Dock.instance.showsCrowd || Dock.instance.actor.type === "hazard") return false;
      void openSearch(Dock.instance);
      return true;
    },
  });
});

Hooks.once("ready", () => {
  openSidebar(ui.sidebar, setting("openSidebarOnLoad"));
  light = lightSidebar();
  light.set(setting("lightSidebar"));
  if (game.system.id !== "pf2e" && game.system.id !== "sf2e") return;
  applyTheme();
  trackLayout();
  // Like the browser's own hint, a tooltip goes away once its button is pressed. The middle button pins it.
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 1 && isDockerTip(event.target.closest?.("[data-tooltip]"))) game.tooltip?.deactivate();
  }, { capture: true });
  if (game.tooltip) quickTips(document.body, game.tooltip);
  watchPictures();
  registerPartyInlineChecks();
  if (usesDocker()) registerAutomations();
  if (usesDocker()) watchHeroHands();
  void loadHeroDeckPages();
  watchOpenedJournals();
  listenForMedicine();
  registerSceneJournalPicker();
  registerTurnLock();
  Hooks.on("updateSetting", (doc) => doc.key?.startsWith("pf2e-toolbelt.heroActions.") && void loadHeroDeckPages());
  // Hidden for good, also when the dock is turned off.
  if (setting("hideMacroBar")) document.body.classList.add("docker-hide-hotbar");
  const dockShows = () => setting("dockShow") && Boolean(Dock.instance?.actor);
  if (setting("dockEnabled")) registerCombaterWindow({ dockShows, dockOn: () => setting("dockShow") });
  const dock = setting("dockEnabled") ? registerDock() : null;
  if (dock) {
    registerRanges(dock);
    loadWeaponArt(dock);
    registerTurnStartFill({ dockShows });
  }
  if (setting("ribbonEnabled")) overlays.ribbon = registerRibbon();
  if (setting("partyEnabled")) overlays.party = registerParty();
  if (setting("clockEnabled")) overlays.clock = registerClock();
  if (setting("diceEnabled")) overlays.dice = registerDiceTray();
  const getActor = () => Dock.instance?.actor ?? dockActor();
  let hideTag = null;
  if (setting("targetCardEnabled")) hideTag = registerTargetCard(getActor, { isOpen: isCardOpen, dockShows: () => Boolean(Dock.instance?.actor) && setting("dockShow") });
  card = registerCreatureCard({ getActor, getDock: () => Dock.instance, onOpen: () => hideTag?.() });

  game.modules.get(MODULE_ID).api = Object.freeze({
    dock: () => dock,
    refresh: () => {
      dock?.scheduleRefresh();
      for (const overlay of Object.values(overlays)) overlay.scheduleRefresh();
    },
    overlays: () => ({ ...overlays }),
  });
  console.info(`${MODULE_ID} | Ready`);
});
