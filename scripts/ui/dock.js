import { DOCK_TYPES, I18N, MODULE_ID } from "../constants.js";
import { setSpent } from "../domain/economy.js";
import { actionGlyph } from "../domain/glyphs.js";
import { encounterEntry, headsFor, momentOf, targetFacts, upNext } from "../foundry/moment.js";
import { dockPinned, macrosInDock, setting } from "../settings.js";
import { conditionList, dockData, storyPoints, toggleList, watchSpellEntries } from "../foundry/actor-data.js";
import { withFlatCheck } from "../foundry/flat-check.js";
import { blastDamage, infuse, readBlasts, rollBlast, setBlastType } from "../foundry/blasts.js";
import { bondOf } from "../foundry/bond.js";
import { brewActions, brewFormula, brewVial, clearExpired, toggleSecond } from "../foundry/alchemy.js";
import { hasLinkedMacro } from "../foundry/actionable.js";
import { carryOptions, setCarry, setQuantity, toggleInvested } from "../foundry/gear.js";
import { discardHeroAction, heroActionToChat, useHeroAction } from "../foundry/hero-actions.js";
import { drawFor, openHeroGive, openHeroHand, openHeroTrade } from "./hero-windows.js";
import { loadScaleTables, npcScale } from "../foundry/scale.js";
import { autoFillCombater, clearCombaterPlan, mayChangeReaction, reactionBlock, combaterControls, combaterEditsIntel, editCombaterIntel, hasTurnMenu, combaterPlan, combaterPlanDetails, combaterPlanTools, combaterRecallOffer, combaterTactic, combaterVerdicts, combaterWaiting, rejoinCombater, moveCombaterStep, onCombaterChange, openCombaterSetup, previewCombaterStep, runCombaterControl, runCombaterStep, spendInCombater, undoCombaterClear } from "../foundry/combater.js";
import { blockWaiting, mayEndTurn, openReadied, readiedNow } from "./incoming.js";
import { answerReaction } from "./reactions.js";
import { payableSteps } from "../domain/plan.js";
import { dockShows } from "./next-up.js";
import { delayOffer, delayWaiting, isDelaying, jumpIn, startDelay } from "../foundry/delay.js";
import { coinsOf, give, receivers } from "../foundry/give.js";
import { afflictionChoices, afflictionList, handleAffliction } from "../foundry/afflictions.js";
import { openStepMenu } from "./step-menu.js";
import { joinCommand, onRpChange, rpCommand, rpNow } from "../foundry/rp-frame.js";
import { sinceText, heldIcon } from "./dock-view.js";
import { acAgainst, attackChoices, exploreShown, nextAttack } from "../domain/bar.js";
import { budgetFor, changeReaction, combatantFor, isTracking, paidStunned, readRecord, turnFor, writeRecord } from "../foundry/economy-store.js";
import {
  changeEffect, setRollToggle,
  castSpell, changeCondition, setDead, reloadWeapon, selectAmmo, setHeroPoints, setPreparedExpended, setSpellUses, setShieldHp, setVersatile, toggleExploration, toggleShield, unloadWeapon, useAuxiliary, rollDamage, rollPerception, rollSave, rollSkill, rollStrike, useBasicAction, recallKnowledge, variantChoices, statisticChoices, initiativeChoices, rollInitiativeWith, addTimedCondition, aidWithStrike, CONDITION_DURATIONS, drawIndex, useConsumable, useItemAction, askTargetsWith,
} from "../foundry/use.js";
import { rollersOf } from "../foundry/incoming.js";
import { letGoOf, letGoOfFallen, withTarget } from "./strike-target.js";
import { rollRecoveryAndApply } from "../foundry/recovery.js";
import { escapeWith } from "../foundry/escape.js";
import { startRepair } from "../foundry/repair.js";
import { askIdentify } from "../foundry/identify-ask.js";
import { refocus as getFocusBack } from "../foundry/refocus.js";
import { aidOf, preparing } from "../foundry/held-actions.js";
import { aidCheckMenu, aidMenu, readyButton, readyMenu } from "./held-actions.js";
import { applyGearFilter, attachGearFilter } from "./gear-filter.js";
import { attachPlace, createFold, readFolded, readHideSkillStrip, readShowUntrained, readSkillPick, saveFolded, saveHideSkillStrip, saveShowUntrained, saveSkillPick } from "./dock-place.js";
import { dockHtml, emptyDockHtml, reorderedTabs } from "./dock-view.js";
import { setAdjustment, setAlliance } from "../foundry/gm.js";
import { nextAdjustment, nextAlliance } from "../domain/sides.js";
import { fitTabs, tabsOut } from "./tab-fit.js";
import { attachTabDrag } from "./tab-drag.js";
import { filterSkill, pickedFilter, pickTime } from "../domain/skills.js";
import { DEAD, conditionMenuHtml, conditionRows } from "./condition-menu.js";
import { playsStarfinder, systemId } from "../foundry/system.js";
import { attachDetails } from "./details.js";
import { attachKeyboard } from "./keys.js";
import { toggleCard, toggleCreatureCard } from "./creature-card.js";
import { attachMacros, macroPages, newMacro } from "./macros.js";
import { attachJournals, openLinkPicker, showJournalImage } from "./journals.js";
import { journalTab, openJournal, pinJournal } from "../foundry/journals.js";
import { DRAGGABLE, attachHotbar, intoFight, barMode, barOwner, barPages, barTurn, canUndoBar, dragShortcut, followMode, runSlot, showPage, slotKeysShown, slotsShown, turnPage, undoBar, viewMode, viewedMode } from "./hotbar.js";
import { openDurationInput, openMenu } from "./menu.js";
import { rechargeMenu } from "./recharge.js";
import { receiverRows } from "./give-menu.js";
import { attachPlanAdd } from "./plan-add.js";
import { askForRoomWith } from "../foundry/hands.js";
import { strikeReady } from "../foundry/npc-weapons.js";
import { askForRoom } from "./full-hands.js";
import { onUntrackedClick } from "../foundry/untracked.js";
import { UNTRACKABLE, watchUntrackedKeys } from "./untracked-hint.js";
import { recallMenu } from "./recall-menu.js";
import { openSearch } from "./search.js";
import { conditionShortcut, flipToggle, stepCondition, toggleShortcut } from "./shortcuts.js";
import { attachShown, guide, showHint } from "./show-players.js";
import { counteractAgainst, counteractAnything } from "./counteract-window.js";
import { attachSkills, fitSkills, openSkillMenu, saveSkillLayout, skillLayout } from "./skill-tab.js";
import { decorateVerdicts, verdictIndex } from "./verdicts.js";
import { openHpPopover } from "./hp-popover.js";
import { CLOSES, closeAfter, closing, drawerOf } from "./drawer.js";
import { closeLostHints, layoutChanged, seenBy, seenTargets, tokenFor } from "./overlay.js";
import { Party, dcMenu, dockStripHtml, partyMembers, partyView, stripClick, stripContext } from "./party.js";
import { ringOf } from "../foundry/creature.js";
import { imageMenu } from "./show-image.js";
import { cardOn, hasCard, targetView } from "./target-card.js";
import { halfTyped, refocus, typedField } from "./typing.js";
import { crowdData, crowdTokens } from "../foundry/crowd.js";
import { changeResource } from "../foundry/resources.js";
import { attachCrowd, crowdActions, crowdDockHtml } from "./crowd.js";
import { attachApplyDrop } from "./apply-drop.js";
import { hazardData, showsHazard } from "../foundry/hazard.js";
import { isHazarderChange } from "../foundry/hazarder.js";
import { hazardActions, hazardDockHtml } from "./hazard.js";
import { groupActors, groupChipsNow, groupMenu, selectGroup } from "./groups.js";

const REFRESH_DELAY = 60;
const VERDICT_DELAY = 350;
const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);
const altIndex = (target) => (target.dataset.alt === "" || target.dataset.alt === undefined ? undefined : Number(target.dataset.alt));
const slotTarget = (target) => ({ entryId: target.dataset.entry, kind: target.dataset.kind, rank: Number(target.dataset.rank) });

// A creature picked without selecting its token (off this scene, or the token tool not in use), shown until a token is
// selected.
let picked = null;
export const pickActor = (actor) => { picked = actor ?? null; };

/**
 * Whether a key or click lets go of a picked creature, as it would release a selected token: Escape when not typing
 * and no menu is open, or a left click on the map. Pure.
 */
export const releasesPick = ({ key = null, button = null, typing = false, menu = false, onBoard = false }) =>
  key ? key === "Escape" && !typing && !menu : button === 0 && onBoard;

/**
 * The actor the dock follows: one picked by hand while this user still owns it, else the first controlled token they
 * own, else their assigned character.
 */
export function dockActor() {
  if (picked && (picked.isOwner || game.user?.isGM)) return picked;
  const token = canvas?.tokens?.controlled?.find((entry) => entry.actor?.isOwner && DOCK_TYPES.includes(entry.actor.type));
  if (token) return token.actor;
  const hazard = canvas?.tokens?.controlled?.find((entry) => showsHazard(entry.actor));
  if (hazard) return hazard.actor;
  const character = game.user?.character;
  return character?.isOwner ? character : null;
}

/** Whether the dock stays with nothing in it: when pinned, or for the GM, who can pick from a party. */
export const emptyStays = ({ pinned, gm, party }) => Boolean(pinned) || (Boolean(gm) && party > 0);
const staysEmpty = () => emptyStays({ pinned: dockPinned(), gm: game.user?.isGM, party: game.user?.isGM ? partyMembers().length : 0 });

/** The party for the GM's empty dock: who they are, how hurt, their numbers, whether on this scene. */
function pickableParty() {
  return partyView(partyMembers(), { gm: true }).map((m) => ({
    id: m.id,
    name: m.name,
    img: m.portrait ?? m.img,
    ring: ringOf(m.health),
    hp: m.health?.reveal ? { value: m.health.value, max: m.health.max, tone: m.health.tone } : null,
    away: !m.onScene,
    stats: m.stats,
    conditions: m.conditions,
    // Exploration activities say nothing in a fight.
    activity: game.combat?.started ? "" : m.note,
    // Name and hit points are on show; only being off the scene needs saying.
    hint: m.onScene ? "" : t("Pick.Away"),
  }));
}

/** The first creature this user targets, as far as they may know it; null without a target. */
// While the dock shows the RP strip, RP Frame's own banner steps aside (styles: .docker-rp-docked #rp-frame-banner).
let rpTicker = null;
function rpDocked(element) {
  const shown = Boolean(element?.isConnected && element.querySelector(".docker-rp"));
  document.body.classList.toggle("docker-rp-docked", shown);
  // The GM's turn timer counts the seconds; nothing else on the dock changes that often.
  const timing = Boolean(element?.querySelector(".docker-rp-timer"));
  if (timing && !rpTicker) rpTicker = setInterval(() => {
    const timers = document.querySelectorAll(".docker-rp-timer[data-since]");
    if (!timers.length) { clearInterval(rpTicker); rpTicker = null; return; }
    for (const timer of timers) timer.textContent = sinceText(Number(timer.dataset.since));
  }, 1000);
}

function targetOf(actor) {
  const from = tokenFor(actor);
  const targets = seenTargets(from);
  const view = targets.length ? targetView(targets[0], { user: game.user, from }) : null;
  if (!view) return null;
  const known = Boolean(game.user.isGM) || setting("rollNeededShared");
  // As on the creature card: only for players, and not about the party.
  const offer = view.player ? combaterRecallOffer(actor, targets[0]) : null;
  return { name: view.name ?? game.i18n.localize(`${I18N}.Target.Unknown`), distance: view.distance, more: targets.length - 1, card: cardOn() && hasCard(targets[0].actor), recall: view.player ? { blocked: offer?.blocked ? offer.hint : "" } : null, ...targetFacts(from, targets[0], { known }) };
}

/** Foundry's Dead status for the condition menu: its name and skull, and whether the creature has it. */
function deadStatus(actor) {
  // Foundry 14 keeps the statuses by id; older ones as a list.
  const all = CONFIG.statusEffects ?? {};
  const status = Array.isArray(all) ? all.find((s) => s.id === "dead") : all.dead;
  if (!status) return null;
  return { label: game.i18n.localize(status.name ?? status.label ?? "EFFECT.StatusDead"), img: status.img ?? status.icon ?? "icons/svg/skull.svg", on: Boolean(actor?.statuses?.has?.("dead")) };
}

/** Delay and Ready where Combater doesn't offer them: { delay, ready }, on this creature's own turn. */
function ownTurnMenu(combatant) {
  const delay = delayOffer(combatant);
  return delay && { delay, ready: { enabled: true, label: game.i18n.localize(game.pf2e.actions.get("ready")?.name ?? "Ready"), hint: "" } };
}

export class Dock extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-dock`,
    classes: [MODULE_ID],
    tag: "section",
    window: { frame: false, positioned: false },
    actions: {
      // Not "tab": ApplicationV2 reserves that action name for its own tab groups.
      dockTab: Dock.#tab,
      openStrikes: Dock.#openStrikes,
      tabsMore: Dock.#tabsMore,
      pickMember: Dock.#pickMember,
      ...crowdActions,
      ...hazardActions,
      dcByLevel: function (_event, target) {
        dcMenu(target, (dc) => {
          this.ui.crowdDc = String(dc);
          void this.render();
        });
      },
      pickGroup: (_event, target) => selectGroup(target.dataset.group, { dock: Dock.instance, next: true }),
      collapse: Dock.#collapse,
      macro: (event, target) => runSlot(Dock.instance, { macro: target.dataset.uuid }, event),
      newMacro: () => newMacro(),
      togglesMenu: function (_event, target) {
        this.togglesMenu(target);
      },
      rollToggle: (_event, target) => {
        const d = target.dataset;
        const on = target.closest(".docker-toggle")?.classList.contains("docker-on");
        return setRollToggle(Dock.instance?.actor, { domain: d.domain, option: d.option, itemId: d.item, value: !on });
      },
      untrained: function () {
        // A character's choice is kept; a monster's lasts until reload.
        if (this.actor?.type === "character") saveShowUntrained(this.ui.showUntrained = !this.ui.showUntrained);
        else this.ui.untrained = !this.ui.untrained;
        void this.render();
      },
      allSkills: function () {
        this.ui.allSkills = !this.ui.allSkills;
        void this.render();
      },
      skillGroup: function (_event, target) {
        this.filterSkills(target.dataset.group);
      },
      spellView: function (_event, target) {
        this.ui.spellView = target.dataset.group;
        // Another list: it starts at its top.
        this.paneScroll = null;
        this.lastTab = null;
        void this.render();
      },
      gearPick: function (_event, target) {
        this.gearFilter.pick = this.gearFilter.pick === target.dataset.kind ? null : target.dataset.kind;
        applyGearFilter(this.element, this.gearFilter);
      },
      gearView: function (_event, target) {
        this.showGear(target.dataset.group);
      },
      brew: (_event, target) => brewFormula(Dock.instance?.actor, target.dataset.by, target.dataset.uuid),
      brewVial: (_event, target) => brewVial(Dock.instance?.actor, target.dataset.by),
      brewSecond: function () {
        if (this.actor) toggleSecond(this.actor);
        void this.render();
      },
      brewClear: () => Dock.instance?.actor && clearExpired(Dock.instance.actor),
      skillBy: function (_event, target) {
        this.filterSkills(`by:${target.dataset.skill}`);
      },
      skillStrip: function () {
        saveHideSkillStrip(this.ui.hideSkillStrip = !this.ui.hideSkillStrip);
        const filter = pickedFilter(this.ui.skillPick, this.data);
        // With the skills away, nothing would be left to take their filter off.
        if (this.ui.hideSkillStrip && filterSkill(filter)) this.filterSkills(filter);
        else void this.render();
      },
      skillsReset: () => saveSkillLayout(Dock.instance?.actor, null),
      allBasics: function () {
        this.ui.allBasics = !this.ui.allBasics;
        void this.render();
      },
      strikeMore: function (_event, target) {
        // A strike's place, or "blast:" and its element.
        const index = target.dataset.index.startsWith("blast:") ? target.dataset.index : Number(target.dataset.index);
        this.ui.openStrike = this.ui.openStrike === index ? null : index;
        void this.render();
      },
      barPage: function (_event, target) {
        if (showPage(this.actor, Number(target.dataset.page))) void this.render();
      },
      // Only on the bar, from a drag: see ui/shortcuts.js.
      conditionSlot: (event, target) => stepCondition(Dock.instance?.actor, target.dataset.slug, event.shiftKey),
      toggle: (_event, target) => flipToggle(Dock.instance?.actor, target.dataset),
      undoBar: () => undoBar(Dock.instance?.actor).then(() => Dock.instance?.scheduleRefresh()),
      barMode: (_event, target) => {
        viewMode(Dock.instance?.actor, target.dataset.mode);
        Dock.instance?.scheduleRefresh();
      },
      giveCoins: function (_event, target) {
        this.coinsMenu(target);
      },
      affliction: function (_event, target) {
        this.afflictionMenu(target);
      },
      lookAt: function (_event, target) {
        return this.lookAt(target.dataset.uuid);
      },
      rollInit: (event, target) => {
        const actor = Dock.instance?.actor;
        const combatant = encounterEntry(actor);
        if (!combatant) return undefined;
        if (target.dataset.slug) return rollInitiativeWith(combatant, target.dataset.slug, event);
        openMenu(target, { title: t("Rail.Initiative"), items: initiativeChoices(actor), cls: "docker-menu-grid", onPick: (slug, event) => void rollInitiativeWith(combatant, slug, event) });
        return undefined;
      },
      glyph: Dock.#glyph,
      reaction: Dock.#reaction,
      perception: (event) => rollPerception(Dock.instance?.actor, event),
      save: (event, target) => rollSave(Dock.instance?.actor, target.dataset.slug, event),
      skill: (event, target) => rollSkill(Dock.instance?.actor, target.dataset.slug, event),
      strikeAny: function (event, target) {
        return this.strikeAny(Number(target.dataset.index), event, altIndex(target), target);
      },
      strike: (event, target) => rollStrike(Dock.instance?.actor, Number(target.dataset.index), Number(target.dataset.variant), event, altIndex(target)),
      damage: (event, target) => rollDamage(Dock.instance?.actor, Number(target.dataset.index), Boolean(target.dataset.critical), event, altIndex(target)),
      blastAny: function (event, target) {
        return this.blastAny(target.dataset, event);
      },
      blast: (event, target) => rollBlast(Dock.instance?.actor, target.dataset, Number(target.dataset.variant), event),
      blastDamage: (event, target) => blastDamage(Dock.instance?.actor, target.dataset, Boolean(target.dataset.critical), event),
      blastType: (_event, target) => setBlastType(Dock.instance?.actor, target.dataset.element, target.dataset.value),
      // Unlike other actions it leaves the tab open: what it adds is picked there next.
      infuse: (event, target) => infuse(Dock.instance?.actor, target.dataset.id, event),
      blastToggle: (_event, target) => {
        const d = target.dataset;
        return setRollToggle(Dock.instance?.actor, { domain: d.domain, option: d.option, itemId: d.item, value: true, suboption: d.value });
      },
      auxiliary: (_event, target) => useAuxiliary(Dock.instance?.actor, Number(target.dataset.index), Number(target.dataset.aux), target.dataset.selection || null, target),
      versatile: (_event, target) => setVersatile(Dock.instance?.actor, Number(target.dataset.index), target.dataset.value),
      // Cycle the token's movement action through the movements this creature has.
      movement: async () => {
        const actor = Dock.instance?.actor;
        const token = canvas?.tokens?.controlled?.find((entry) => entry.actor === actor)?.document ?? actor?.getActiveTokens?.(false, true)?.[0];
        const options = (await dockData(actor, {})).movement?.options ?? [];
        if (!token || options.length < 2) return;
        const index = options.findIndex((option) => option.action === token.movementAction);
        await token.update({ movementAction: options[(index + 1) % options.length].action });
      },
      endTurn: function () {
        return this.endTurn(game.combat);
      },
      targetCard: (_event, target) => {
        const [token] = seenTargets(tokenFor(Dock.instance?.actor));
        if (token) toggleCard(token, target);
      },
      targetRecall: async (event, target) => {
        const dock = Dock.instance;
        const [token] = seenTargets(tokenFor(dock?.actor));
        if (!token) return;
        // Only this one stays targeted, so the roll and the GM know who it is about.
        token.setTarget(true, { releaseOthers: true });
        await dock.runAction("basicAction", { slug: "recall-knowledge" }, event, target);
      },
      planStep: (event, target) => withFlatCheck(Dock.instance?.actor, () => runCombaterStep(combatantFor(Dock.instance?.actor), target.dataset.step, event)),
      autoFill: (event) => autoFillCombater(combatantFor(Dock.instance?.actor), { full: event.shiftKey }),
      tactic: () => void openCombaterSetup(combatantFor(Dock.instance?.actor), "tactic"),
      nextPlan: () => autoFillCombater(combatantFor(Dock.instance?.actor), { cycle: 1 }),
      clearPlan: () => clearCombaterPlan(combatantFor(Dock.instance?.actor)),
      undoClear: () => undoCombaterClear(combatantFor(Dock.instance?.actor)),
      jumpIn: () => {
        const combatant = combatantFor(Dock.instance?.actor);
        return isDelaying(combatant) ? jumpIn(combatant) : rejoinCombater(combatant);
      },
      readied: (_event, target) => openReadied(target),
      turnMenu: (_event, target) => {
        const dock = Dock.instance;
        const combatant = combatantFor(dock?.actor);
        const combater = combaterControls(combatant);
        const offers = combater ?? ownTurnMenu(combatant);
        if (!offers) return;
        openMenu(target, {
          title: t("TurnMenu"),
          items: [["delay", "fa-solid fa-hourglass-half"], ["ready", "fa-solid fa-bullseye"]]
            .map(([value, icon]) => ({ value, icon, label: offers[value].label, hint: offers[value].hint, disabled: !offers[value].enabled })),
          onPick: (value, event) => {
            if (combater) void runCombaterControl(combatant, value, event);
            else if (value === "delay") void dock.delay();
            else if (!Dock.#ready(target, dock.actor, event, null)) void useBasicAction(dock.actor, "ready", event);
          },
        });
      },
      // RP Frame: the strip's buttons, and the same from the bar.
      rpJoin: () => rpCommand(joinCommand(rpNow())),
      rpTake: () => rpCommand("take"),
      rpUrgent: () => rpCommand("urgent"),
      rpHold: () => rpCommand("hold"),
      rpFinish: () => rpCommand("finish"),
      rpDelay: () => rpCommand("delay"),
      rpStart: () => rpCommand("start"),
      rpEnd: () => rpCommand("end"),
      rpNext: () => rpCommand("next"),
      rpChoose: (_event, target) => rpCommand("choose", target.dataset.user),
      addCondition: Dock.#addCondition,
      search: () => openSearch(Dock.instance),
      openSheet: () => Dock.instance?.actor?.sheet?.render(true),
      editIntel: () => void editCombaterIntel(Dock.instance?.actor),
      recovery: (event) => rollRecoveryAndApply(Dock.instance?.actor, event),
      cycleAlliance: (event) => {
        const actor = Dock.instance?.actor;
        return actor && setAlliance(actor, nextAlliance(actor.alliance ?? null, event.shiftKey));
      },
      cycleAdjustment: (event) => {
        const actor = Dock.instance?.actor;
        return actor && setAdjustment(actor, nextAdjustment(actor.system?.attributes?.adjustment ?? null, event.shiftKey));
      },
      restNight: () => {
        const actor = Dock.instance?.actor;
        return actor && game.pf2e?.actions?.restForTheNight?.({ actors: [actor] });
      },
      dailies: () => {
        const actor = Dock.instance?.actor;
        // PF2e Dailies registers its API on game.dailies.
        return actor && (game.dailies?.api ?? game.modules.get("pf2e-dailies")?.api)?.openDailiesInterface?.(actor);
      },
      quickHp: (_event, target) => openHpPopover(target, Dock.instance?.actor),
      shieldRaise: () => toggleShield(Dock.instance?.actor),
      repair: (event, target) => void startRepair(Dock.instance?.actor, Dock.instance?.actor?.items.get(target.dataset.id), event),
      identify: (_event, target) => void askIdentify(Dock.instance?.actor, Dock.instance?.actor?.items.get(target.dataset.id)),
      refocus: () => void getFocusBack(Dock.instance?.actor),
      exploration: (_event, target) => toggleExploration(Dock.instance?.actor, target.dataset.id),
      reload: (_event, target) => reloadWeapon(Dock.instance?.actor, Number(target.dataset.index), target.dataset.ammo),
      selectAmmo: (_event, target) => selectAmmo(Dock.instance?.actor, Number(target.dataset.index), target.dataset.ammo),
      // The loaded count only reacts to right-click (unload); a stray left-click does nothing.
      ammoLoaded: () => {},
      counteract: () => Dock.instance?.actor && counteractAnything(Dock.instance.actor),
      counteractAgainst: () => Dock.instance?.actor && counteractAgainst(Dock.instance.actor),
      itemAction: async (event, target) => {
        const actor = Dock.instance?.actor;
        const { id } = target.dataset;
        // Its card is waiting: this is the same as Use there.
        const answered = answerReaction(actor, id, target, event);
        if (answered !== undefined) return answered;
        if (actor?.items.get(id)?.slug === "shield-block" && (await blockWaiting(actor))) return true;
        // Quick Alchemy asks what to make: its view does. A macro of the table's own goes first.
        if (!actor || !brewActions(actor).some((item) => item.id === id) || (await hasLinkedMacro(actor.items.get(id)))) return useItemAction(actor, id, event);
        Dock.instance.showGear("alchemy");
        return null;
      },
      heroAction: (_event, target) => useHeroAction(Dock.instance?.actor, target.dataset.uuid),
      heroDraw: () => drawFor(Dock.instance?.actor),
      heroTrade: () => openHeroTrade(Dock.instance?.actor),
      heroGive: () => openHeroGive([Dock.instance?.actor].filter(Boolean)),
      heroHand: () => openHeroHand(Dock.instance?.actor),
      // The GM's Journals tab: open one (Shift pins it), or link one to the scene.
      journal: (event, target) => (event.shiftKey ? pinJournal(target.dataset.uuid) : openJournal(target.dataset.uuid)),
      journalLink: (_event, target) => openLinkPicker(target),
      // A click opens the picture for you; right-click shows it to the players, among other things.
      journalImage: (_event, target) => showJournalImage({ src: target.dataset.src, title: target.dataset.name, page: target.dataset.page }, false),
      heroDiscard: (_event, target) => {
        const actor = Dock.instance?.actor;
        const items = (Dock.instance?.data?.heroActions?.actions ?? []).map((a) => ({ value: a.uuid, label: a.name, icon: "fa-solid fa-diamond" }));
        openMenu(target, { title: t("HeroActions.DiscardWhich"), items, onPick: (uuid) => void discardHeroAction(actor, uuid) });
      },
      basicAction: (event, target) => {
        const actor = Dock.instance?.actor;
        const { slug, statistic, variant } = target.dataset;
        // A menu first: the drawer closes once something is picked from it.
        const tab = drawerOf(Dock.instance, target);
        if (slug === "recall-knowledge") return recallMenu(target, actor, (used) => void closeAfter(Dock.instance, used, tab)) ? null : recallKnowledge(actor);
        const kinds = variant ? null : variantChoices(slug);
        if (kinds) {
          openMenu(target, {
            title: game.i18n.localize(game.pf2e.actions.get(slug).name),
            items: kinds,
            onPick: (value, pickEvent) => void closeAfter(Dock.instance, useBasicAction(actor, slug, pickEvent, statistic, undefined, value), tab),
          });
          return null;
        }
        // Escape is rolled against whoever holds the creature, when that is known.
        const use = (from, picked) => (slug === "escape" ? escapeWith(actor, picked, from) : useBasicAction(actor, slug, from, picked, undefined, variant));
        if (slug === "ready" && Dock.#ready(target, actor, event, tab)) return null;
        // PF2e's own Delay only posts a card.
        if (slug === "delay" && delayOffer(combatantFor(actor))?.enabled) return closeAfter(Dock.instance, Dock.instance.delay(), tab);
        // Prepared on the turn, rolled when the ally acts.
        if (slug === "aid" && !statistic && Dock.#aid(target, actor, tab)) return null;
        // Actions that roll one of several skills (Aid, Escape…) ask which one first.
        if (!statisticChoices(actor, slug, statistic)) return use(event, statistic);
        Dock.#statisticMenu(target, actor, { slug, statistic, tab, use });
        return null;
      },
      spell: (event, target) => castSpell(Dock.instance?.actor, target.dataset.entry, target.dataset.id, target.dataset.rank, target.dataset.slot, event),
      // Drawing it isn't using it: the tab stays open to cast it next.
      consumable: (_event, target) => (target.dataset.draw ? setCarry(Dock.instance?.actor, target.dataset.id, "held:1", target).then(() => null) : useConsumable(Dock.instance?.actor, target.dataset.id)),
      carry: function (_event, target) {
        this.carryMenu(target);
      },
      invest: (_event, target) => toggleInvested(Dock.instance?.actor, target.dataset.id),
      condition: (event, target) => changeCondition(Dock.instance?.actor, target.dataset.slug, !event.shiftKey),
      // From the search: add, raise, lower or take away a condition, or add it for a set time.
      conditionSet: (_event, target) => {
        const actor = Dock.instance?.actor;
        const { slug, raise, duration, durationLabel } = target.dataset;
        if (!actor || !slug) return undefined;
        if (duration) return addTimedCondition(actor, slug, duration, durationLabel);
        return slug === DEAD ? setDead(actor, raise === "1") : changeCondition(actor, slug, raise === "1");
      },
      effect: (_event, target) => changeEffect(Dock.instance?.actor, target.dataset.id, 1),
      resource: (_event, target) => changeResource(Dock.instance?.actor, target.dataset.slug, -1),
      // Clicking the third point means "three"; clicking the last filled one takes it away.
      heroPoint: (_event, target) => {
        const actor = Dock.instance?.actor;
        const index = Number(target.dataset.index);
        const current = storyPoints(actor)?.value ?? 0;
        return setHeroPoints(actor, current === index + 1 ? index : index + 1);
      },
      spellSlot: (_event, target) => {
        const index = Number(target.dataset.index);
        const current = Number(target.dataset.value);
        return setSpellUses(Dock.instance?.actor, { ...slotTarget(target), value: current === index + 1 ? index : index + 1 });
      },
    },
  };

  static {
    const { actions } = Dock.DEFAULT_OPTIONS;
    for (const name of CLOSES) actions[name] = closing(actions[name]);
    // Ctrl+Shift-click uses it without counting it toward the turn.
    for (const name of UNTRACKABLE) actions[name] = onUntrackedClick(actions[name], () => Dock.instance?.actor);
  }

  static instance = null;

  constructor(options = {}) {
    super(options);
    this.actor = null;
    // Drawers start closed: the bar has what most turns need.
    this.ui = { tab: null, openStrike: null, showUntrained: readShowUntrained(), skillPick: readSkillPick(), hideSkillStrip: readHideSkillStrip() };
    this.gearFilter = { find: "", pick: null };
    this.fold = createFold(readFolded());
    this.watched = new Set();
    this.refreshTimer = null;
    this.verdictTimer = null;
    this.verdictDelay = VERDICT_DELAY;
    this.verdicts = verdictIndex();
    this.planDetails = null;
    this.tactic = null;
    this.previewing = null;
    this.held = null;
  }

  async _renderHTML() {
    const readied = readyButton(readiedNow());
    if (!this.actor) return staysEmpty() ? emptyDockHtml({ macros: macrosInDock() ? { pages: macroPages(game.user) } : null, journals: game.user?.isGM ? journalTab() : null, party: game.user?.isGM ? pickableParty() : [], partyLook: setting("dockParty"), partyStrip: dockStripHtml(), rp: rpNow(), readied, groups: groupChipsNow(this) }, { tab: this.ui.tab, scale: setting("dockScale") }, t) : "";
    const crowd = crowdTokens();
    if (!crowd.length) this.ui.crowdDc = "";
    if (this.showsCrowd) {
      this.watched = new Set(crowd.map((token) => token.actor.uuid));
      this.wantsPlan = false;
      return crowdDockHtml({ crowd: crowdData(crowd), macros: macrosInDock() ? { pages: macroPages(game.user) } : null, journals: game.user?.isGM ? journalTab() : null, rp: rpNow(), readied }, { ...this.ui, scale: setting("dockScale") }, t);
    }
    if (this.actor.type === "hazard") {
      const { actor } = this;
      this.watched = new Set();
      this.wantsPlan = false;
      this.data = { hazard: await hazardData(actor) };
      return hazardDockHtml({ ...this.data, macros: macrosInDock() ? { pages: macroPages(game.user) } : null, journals: journalTab(), rp: rpNow(), readied, groups: groupChipsNow(this) }, { ...this.ui, scale: setting("dockScale") }, t);
    }
    const record = readRecord(this.actor);
    const { actor } = this;
    // Fighting, exploring or downtime brings up that mode's bar, unless the user turns bars by hand.
    if (setting("dockBarFollowsMode")) followMode(actor, barMode(momentOf(actor), setting("downtime")));
    // A fight starts on the combat bar, followed or not; another can be looked at during it.
    intoFight(actor, momentOf(actor) !== "explore");
    const data = await dockData(actor, { record, budget: budgetFor(this.actor), paid: paidStunned(this.actor), trackActions: isTracking(this.actor), hotbar: slotsShown(this.actor), formulas: this.ui.tab === "strikes", brewing: this.ui.tab === "inventory" && this.ui.gearView === "alchemy" });
    data.moment = momentOf(actor);
    data.barView = viewedMode(actor);
    data.skillLayout = skillLayout(actor);
    this.ui.skillsAz = setting("dockSkillOrder") === "az";
    data.tabOrder = setting("dockTabOrder");
    // Closed for good, or it would open by itself after the fight.
    if (this.ui.tab === "exploration" && !exploreShown(data)) this.ui.tab = null;
    data.acting = data.moment === "wait" ? this.#actingName() : null;
    data.upNext = data.moment === "wait" && upNext(actor);
    // Initiative is rolled, but nobody's turn has come yet.
    data.notBegun = data.moment === "wait" && !game.combat?.started;
    data.showsImages = Boolean(game.user?.isGM);
    // A GM's click on a token selects it, so its card is a click away here.
    data.editsIntel = combaterEditsIntel(actor);
    data.trackerShown = setting("ribbonEnabled") && setting("ribbonShow");
    data.target = targetOf(actor);
    data.heads = headsFor(actor);
    data.crowdSize = crowd.length;
    data.groups = groupChipsNow(this);
    data.rp = rpNow();
    data.readied = readied;
    data.initiative = data.moment === "init" ? initiativeChoices(actor) : null;
    data.iconsOnly = setting("dockIconsOnly");
    data.slotNames = setting("dockSlotNames");
    data.slotKeys = slotKeysShown();
    data.macros = macrosInDock() ? { pages: macroPages(game.user) } : null;
    data.journals = game.user?.isGM ? journalTab() : null;
    data.barUndo = Boolean(data.hotbar) && canUndoBar(actor);
    data.pages = data.hotbar ? barPages(actor) : null;
    // Another mode's bar or another page: the slots animate in once drawn. Not when the dock shows someone else.
    const spot = data.pages ? { actor, ...data.pages } : null;
    this.barTurning = this.barSpot?.actor === actor ? barTurn(this.barSpot, spot) : null;
    this.barSpot = spot;
    const turn = turnFor(actor);
    const owner = turn?.kind ? bondOf(actor)?.owner : null;
    data.bond = owner ? { kind: turn.kind, owner: owner.name } : null;
    if (data.economy && turn?.kind === "minion") Object.assign(data.economy, { base: 2, noReaction: true });
    this.watched = new Set([owner?.uuid, ...data.heads.map((h) => h.uuid), ...groupActors().map((a) => a.uuid), ...[...(game.user?.targets ?? [])].map((token) => token.actor?.uuid)]);
    const combatant = combatantFor(this.actor);
    data.plan = combaterPlan(combatant);
    data.planTools = combaterPlanTools(combatant);
    // Planning ahead of its turn, for the actions it will have then.
    data.planAhead = data.planTools?.ownTurn === false ? { total: record.live && !record.live.ownTurn ? record.live.total : null } : null;
    // What was used outside the plan has left fewer actions for it.
    if (!data.planAhead && record.live?.ownTurn) {
      const left = Math.max(0, record.live.total - record.live.spent);
      data.plan = payableSteps(data.plan, left);
      // Nothing left to plan with.
      if (!left && data.planTools) data.planTools = { ...data.planTools, autoFill: false, next: false, clear: data.plan.some(({ status }) => status !== "done") };
    }
    data.planDetails = this.planDetails;
    data.tactic = this.tactic;
    this.wantsPlan = data.plan.length > 0;
    const controls = combaterControls(combatant);
    const ownMenu = controls ? null : ownTurnMenu(combatant);
    data.turnMenu = Boolean(controls ?? ownMenu);
    data.turnMenuHas = Boolean(ownMenu) || hasTurnMenu(data.moment, controls);
    data.waiting = data.moment === "wait" ? combaterWaiting(combatant) ?? delayWaiting(combatant) : null;
    if (data.economy) Object.assign(data.economy, { readOnly: Boolean(record.live && !record.live.canAdjust), reactionReadOnly: !mayChangeReaction(record.live), reactionOff: isDelaying(combatant), reactionBlocked: reactionBlock(record.live) || (isDelaying(combatant) ? t("Delay.NoReaction") : "") });
    data.quickHp = setting("quickHpEnabled") && setting("quickHpShow") && this.actor.isOwner;
    if (setting("statScaleEnabled") && setting("statScaleShow") && (await loadScaleTables())) {
      data.statScale = npcScale(this.actor, data);
      for (const strike of data.strikes) strike.grade = data.statScale?.strikes?.[strike.index] ?? null;
    }
    const busy = Boolean(this.element?.contains(document.activeElement) && document.activeElement.matches("input"));
    const folded = this.fold.now(data.moment, { auto: setting("dockAutoFold"), busy });
    data.afflictions = afflictionList(this.actor);
    if (data.gear) data.gear.givesCoins = receivers(this.actor).length > 0 && coinsOf(this.actor).length > 0;
    this.data = data;
    return dockHtml(data, { ...this.ui, folded, scale: setting("dockScale") }, t);
  }

  /** Delay, where Combater doesn't count the turn. A spell nobody sustained is asked about first, as at a turn's end. */
  async delay() {
    const combatant = combatantFor(this.actor);
    if (!(await mayEndTurn()) || !(await startDelay(combatant))) return null;
    return true;
  }

  async endTurn(combat) {
    if (!combat || !(await mayEndTurn())) return;
    await combat.nextTurn();
  }

  /**
   * The GM's dock goes on to the monster whose turn starts, whoever ended the one before, and a player's to another of
   * their characters; not in the middle of something.
   */
  async followTurn(combat) {
    if (!setting("dockFollowTurn") || !combat?.started || combat !== game.combat) return;
    const busy = this.showsCrowd || document.querySelector(".docker-menu") || canvas.tokens?.preview?.children?.length || this.element?.querySelector("input:focus");
    const next = busy ? null : combat.combatant;
    if (next?.actor && next.actor !== this.actor && (game.user.isGM ? !next.actor.hasPlayerOwner : next.actor.isOwner && rollersOf(next.actor).includes(game.user))) await this.lookAt(next.actor.uuid);
  }

  /** Whether a change to this actor can show here: a monster's bar is kept on the actor its token comes from. */
  concerns(actor) {
    if (!actor) return false;
    // The GM's empty dock shows the party's hit points, numbers and conditions.
    if (!this.actor) return Boolean(game.user?.isGM) && partyMembers().includes(actor);
    return actor === this.actor || actor.uuid === this.actor.uuid || actor === barOwner(this.actor) || this.watched.has(actor.uuid);
  }

  /** Whether it shows several selected creatures together: none of them was picked from there to look at alone. */
  get showsCrowd() {
    return Boolean(this.actor) && !picked && crowdTokens().length > 0;
  }

  /** One of several selected creatures by itself, or with null all of them again. */
  single(actor) {
    pickActor(actor);
    this.follow(actor ?? dockActor());
  }

  /** Whose turn it is, or null while this user may not know. */
  #actingName() {
    const now = game.combat?.started ? game.combat.combatant : null;
    if (!now || (now.hidden && !game.user.isGM)) return null;
    const token = now.token?.object;
    return token ? targetView(token, { user: game.user })?.name ?? null : now.isOwner || game.user.isGM ? now.name : null;
  }

  /** The Inventory tab at what is carried ("items") or at Quick Alchemy ("alchemy"), from its top. */
  showGear(view) {
    Object.assign(this.ui, { tab: "inventory", gearView: view });
    this.paneScroll = null;
    this.lastTab = null;
    void this.render();
  }

  /** Opens a tab, unfolding the dock. */
  openTab(tab) {
    if (this.fold.open()) saveFolded(false);
    this.ui.tab = tab;
    this.scheduleRefresh();
  }

  /** Show another creature from the faces above the dock. */
  async lookAt(uuid) {
    this.show(await fromUuid(uuid));
  }

  /**
   * Show a creature this user owns: select its token, or, when it has none on this scene or selecting fails (another
   * tool in use), keep it in the dock until a token is selected. Its token already selected (with another creature
   * shown) counts as picked again.
   */
  show(actor) {
    if (!actor?.isOwner && !game.user?.isGM) return;
    const token = canvas?.tokens?.placeables?.find((entry) => entry.actor === actor && seenBy(entry));
    if (token && !token.controlled && token.control({ releaseOthers: true })) return;
    // Selected with others: picked from among them.
    pickActor(token?.controlled && !crowdTokens().length ? null : actor);
    this.follow(actor);
  }

  _onRender(context, options) {
    // Empty or filled: the party frames show the GM's strip only while the dock doesn't.
    if (!this.actor !== this.wasEmpty) {
      this.wasEmpty = !this.actor;
      Party.instance?.scheduleRefresh();
    }
    super._onRender?.(context, options);
    this.element.style.setProperty("--docker-scale", String(Number(setting("dockScale")) || 1));
    this.element.classList.toggle("docker-fixed", Boolean(setting("dockLocked")));
    // Nothing was redrawn: measuring and fitting it again would only force layouts.
    if (this.unchangedRender) {
      this.barTurning = null;
      return;
    }
    // The creature card would lie over it.
    if (this.ui.tab && this.ui.tab !== this.tabShown) Hooks.callAll(`${MODULE_ID}.tabOpened`);
    this.tabShown = this.ui.tab;
    this.place?.apply();
    this.restoreScroll();
    rpDocked(this.element);
    if (this.barTurning) this.element.querySelector(".docker-slots")?.classList.add(`docker-turn-${this.barTurning}`);
    this.barTurning = null;
    requestAnimationFrame(() => {
      this.restoreScroll();
      this.wantScroll = 0;
    });
    if (setting("dockCorner") === "left") requestAnimationFrame(() => this.liftAboveHotbar());
    fitSkills(this);
    fitTabs(this.element);
    guide(this);
    layoutChanged();
  }

  /** A box shows what was typed, even when that turned out to change nothing: draw it again. */
  entered() {
    this.shown = null;
  }

  _replaceHTML(result, content) {
    // Most redraws change nothing: those leave the page alone.
    this.unchangedRender = true;
    if (this.drawn === this.actor && result === this.shown?.html && content === this.shown.content) {
      this.waiting = false;
      return;
    }
    const field = typedField(content);
    const caret = field?.selectionStart ?? null;
    if (this.drawn !== this.actor) this.gearFilter = { find: "", pick: null };
    // A number half typed isn't lost to a redraw: that waits until it is entered, unless the dock shows something else.
    this.waiting = halfTyped(field) && this.drawn === this.actor && this.lastTab === this.ui.tab;
    if (this.waiting) return;
    this.unchangedRender = false;
    this.drawn = this.actor;
    this.shown = { html: result, content };
    this.hidePlanAdd?.();
    this.watchScroll(content);
    const pane = content.querySelector(".docker-pane");
    // Where the user scrolled this tab to: what the pane says now may be clamped by a redraw that was briefly shorter.
    const scroll = this.paneScroll?.tab === this.ui.tab ? this.paneScroll.top : (pane?.scrollTop ?? 0);
    // The scrolling that the redraw itself causes isn't the user's.
    this.settling = true;
    clearTimeout(this.settled);
    this.settled = setTimeout(() => { this.settling = false; }, 100);
    const held = this.keys?.held();
    content.innerHTML = result;
    dockShows(this.data?.moment && content.querySelector(".docker-status") ? this.actor?.uuid ?? null : null);
    closeLostHints(() => this.hideDetails?.ifGone());
    for (const element of content.querySelectorAll(DRAGGABLE)) element.draggable = true;
    if (this.verdicts.size) decorateVerdicts(content, this.actor, this.verdicts, t);
    // The hovered step may be gone or no longer under the pointer.
    if (this.previewing && content.querySelector(".docker-plan-step:hover")?.dataset.step !== this.previewing) this.previewStep(null);
    const next = content.querySelector(".docker-pane");
    // Put back again once the drawer has its saved size: until then the browser may cut the scroll short.
    this.wantScroll = next && scroll && this.lastTab === this.ui.tab ? scroll : 0;
    if (this.wantScroll) next.scrollTop = scroll;
    this.keys?.mark();
    this.keys?.restore(held);
    applyGearFilter(content, this.gearFilter);
    refocus(content, field, caret);
    this.lastTab = this.ui.tab;
  }

  /** The scroll a redraw wanted, put back after layout; then it is the user's again. */
  restoreScroll() {
    const pane = this.element?.querySelector?.(".docker-pane");
    if (pane && this.wantScroll && pane.scrollTop !== this.wantScroll) pane.scrollTop = this.wantScroll;
  }

  /** Remembers how far the user scrolled the tab, once per element. */
  watchScroll(content) {
    if (!content.addEventListener || this.scrollWatched === content) return;
    this.scrollWatched = content;
    content.addEventListener("scroll", (event) => {
      if (this.settling || !event.target?.matches?.(".docker-pane")) return;
      this.paneScroll = { tab: this.ui.tab, top: event.target.scrollTop };
    }, { capture: true, passive: true });
  }

  /** Filter the Skills tab, or show everything again when that filter is on. */
  filterSkills(filter) {
    const now = pickedFilter(this.ui.skillPick, this.data);
    saveSkillPick(this.ui.skillPick = { ...this.ui.skillPick, [pickTime(this.data)]: filter === now ? null : filter });
    this.ui.allSkills = false;
    void this.render();
  }

  /** The sheet's checkboxes as a menu; it reopens after each tick so several can be set in a row. */
  togglesMenu(anchor) {
    const actor = this.actor;
    if (!actor) return;
    const items = toggleList(actor).flatMap((x) => {
      const key = [x.domain, x.option, x.itemId].join("|");
      if (!x.suboptions.length) return [{ value: `${key}|`, label: x.label, icon: `fa-${x.checked ? "solid fa-square-check" : "regular fa-square"}`, disabled: !x.enabled }];
      return x.suboptions.map((s) => ({ value: `${key}|${s.value}`, label: `${x.label}: ${s.label}`, icon: `fa-${x.checked && s.selected ? "solid fa-square-check" : "regular fa-square"}`, disabled: !x.enabled }));
    });
    openMenu(anchor, {
      title: t("Toggles"),
      items,
      cls: "docker-toggle-menu",
      onDrag: (value, event) => {
        const [domain, option, itemId, sub] = value.split("|");
        dragShortcut(this, event, toggleShortcut({ domain, option, itemId }, items.find((item) => item.value === value)?.label ?? option, sub));
      },
      onPick: async (value) => {
        const [domain, option, item, sub] = value.split("|");
        await flipToggle(actor, { domain, option, item, sub });
        setTimeout(() => {
          const fresh = this.element?.querySelector(".docker-toggles-btn");
          if (fresh) this.togglesMenu(fresh);
        }, 200);
      },
    });
  }

  /** Where to put an item: in hand, on, away, in one of the containers, or on the ground. */
  /** A hero action's right-click: use it, show it to the table, or give it up. */
  heroMenu(target) {
    const { actor } = this;
    const uuid = target.dataset.uuid;
    if (!actor || !uuid) return;
    const usable = this.data?.heroActions?.usable;
    openMenu(target, {
      title: target.querySelector(".docker-card-name b")?.textContent ?? t("HeroActions.Title"),
      items: [
        { value: "use", label: t("HeroActions.Use"), icon: "fa-solid fa-diamond", disabled: !usable },
        { value: "chat", label: t("HeroActions.Chat"), icon: "fa-solid fa-comment" },
        { value: "discard", label: t("HeroActions.Discard"), icon: "fa-solid fa-trash" },
      ],
      onPick: (value) => {
        if (value === "use") void useHeroAction(actor, uuid);
        else if (value === "chat") void heroActionToChat(actor, uuid);
        else if (value === "discard") void discardHeroAction(actor, uuid);
      },
    });
  }

  carryMenu(target) {
    const { actor } = this;
    const item = actor?.items.get(target.dataset.id);
    if (!item) return;
    const icons = { wear: "shirt", carry: "suitcase", stow: "box", dropped: "grip-lines", implanted: "plug", attached: "paperclip" };
    const fighting = isTracking(actor);
    const others = receivers(actor);
    openMenu(target, {
      title: item.name,
      items: [...carryOptions(actor, item).map(({ value, current, cost, name }) => {
        const kind = value.split(":")[0];
        return {
          value, icon: `fa-solid fa-${current ? "check" : kind === "held" ? heldIcon(Number(value.slice(5))) : icons[kind]}`, disabled: current, glyph: fighting && !current ? actionGlyph(cost) : "",
          label: t(`Gear.To.${kind === "held" ? `held${value.slice(5)}` : kind}`).replace("{name}", name ?? ""),
        };
      }), ...(others.length ? [{ value: "give", icon: "fa-solid fa-gift", label: t("Gear.Give") }] : [])],
      cls: "docker-carry-menu",
      onPick: (value) => (value === "give" ? this.giveMenu(target, item) : void setCarry(actor, item.id, value, target)),
    });
  }

  /** To whom: the system then asks how many, and the other player whether they take it. */
  giveMenu(target, item) {
    const { actor } = this;
    const others = receivers(actor);
    openMenu(target, {
      title: t("Gear.GiveTitle").replace("{name}", item.name),
      cls: "docker-ask-menu",
      body: () => receiverRows(others, t),
      onPick: (value) => void give(actor, item, others.find(({ actor: other }) => other.uuid === value).actor),
    });
  }

  coinsMenu(target) {
    openMenu(target, {
      title: t("Gear.GiveCoins"),
      items: coinsOf(this.actor).map((item) => ({ value: item.id, img: item.img, label: item.name, note: `×${item.quantity}` })),
      cls: "docker-carry-menu",
      onPick: (value) => this.giveMenu(target, this.actor.items.get(value)),
    });
  }

  /** One affliction, as PF2e Afflictioner has it. */
  afflictionMenu(target) {
    const { actor } = this;
    const entry = afflictionList(actor).find(({ id }) => id === target.dataset.id);
    if (!entry) return;
    const icons = { save: "dice-d20", treat: "briefcase-medical", manage: "biohazard" };
    openMenu(target, {
      title: entry.name ?? t("Affliction.Unnamed"),
      note: [entry.does, entry.treated ? t("Affliction.Treated") : ""].filter(Boolean).join(" · "),
      items: afflictionChoices(actor, entry.id).map((value) => ({ value, icon: `fa-solid fa-${icons[value]}`, label: t(`Affliction.${value}`) })),
      onPick: (value) => void handleAffliction(actor, entry.id, value),
    });
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.lifetime = new AbortController();
    // The dock grows or shrinks (zoom, the window): the tabs' names may fit again, or no longer. Only a change of width.
    let width = 0;
    const watch = new ResizeObserver(([entry]) => {
      const now = Math.round(entry.contentRect.width);
      if (now === width) return;
      width = now;
      fitTabs(this.element);
    });
    watch.observe(this.element);
    this.lifetime.signal.addEventListener("abort", () => watch.disconnect());
    this.place = attachPlace(this.element, { onChange: layoutChanged, onScale: (scale) => void game.settings.set(MODULE_ID, "dockScale", scale), locked: () => Boolean(setting("dockLocked")), onLock: (on) => void game.settings.set(MODULE_ID, "dockLocked", on), signal: this.lifetime.signal });
    this.hideDetails = attachDetails(this.element, () => this.actor, (target) => showHint(this, target));
    this.keys = attachKeyboard(this.element);
    attachTabDrag(this.element, { onDrop: (shown) => void game.settings.set(MODULE_ID, "dockTabOrder", reorderedTabs(setting("dockTabOrder"), shown)), signal: this.lifetime.signal });
    this.keys.mark();
    attachGearFilter(this.element, () => this.gearFilter, this.lifetime.signal);
    attachHotbar(this);
    attachMacros(this);
    attachJournals(this);
    attachSkills(this);
    attachShown(this);
    attachCrowd(this, toggleCreatureCard);
    attachApplyDrop(this);
    this.element.addEventListener("focusout", () => {
      if (this.waiting) this.scheduleRefresh();
    });
    this.element.addEventListener("change", (event) => {
      // Entered: the next redraw may replace it.
      if (event.target.matches?.("input")) event.target.defaultValue = event.target.value;
      this.entered();
      if (event.target.matches?.(".docker-shield-hp")) void setShieldHp(this.actor, event.target.value);
      else if (event.target.matches?.(".docker-qty-input")) void setQuantity(this.actor, event.target.dataset.id, event.target.value);
      else if (event.target.matches?.(".docker-toggle-sub")) {
        const d = event.target.dataset;
        void setRollToggle(this.actor, { domain: d.domain, option: d.option, itemId: d.item, value: true, suboption: event.target.value });
      }
    });
    // The GM's party strip, in the empty dock.
    this.element.addEventListener("click", stripClick);
    this.element.addEventListener("contextmenu", stripContext);
    // A group chip: rename, save the selection into it, or forget it.
    this.element.addEventListener("contextmenu", (event) => {
      const chip = event.target.closest?.('[data-action="pickGroup"]');
      if (!chip) return;
      event.preventDefault();
      event.stopPropagation();
      groupMenu(chip, chip.dataset.group);
    });
    // A party member in the GM's empty dock: their card, as from the tracker.
    this.element.addEventListener("contextmenu", (event) => {
      const member = event.target.closest?.('[data-action="pickMember"]');
      const actor = member && game.actors?.get(member.dataset.actor);
      if (!actor) return;
      event.preventDefault();
      event.stopPropagation();
      toggleCreatureCard({ token: tokenFor(actor), actor }, member);
    });
    // The GM takes someone out of the RP queue.
    this.element.addEventListener("contextmenu", (event) => {
      const chip = event.target.closest?.('[data-action="rpChoose"]');
      if (!chip) return;
      event.preventDefault();
      event.stopPropagation();
      void rpCommand("remove", chip.dataset.user);
    });
    // Enter commits a number (shield HP, a quantity) without the dock grabbing other keys.
    this.element.addEventListener("keydown", (event) => {
      // The strip's DC box keeps its keys (Foundry would read digits as hotbar keys).
      if (event.target.matches?.(".docker-pc-dc")) event.stopPropagation();
      if (event.target.matches?.(".docker-shield-hp, .docker-qty-input") && event.key === "Enter") event.target.blur();
    });
    this.attachPlan();
    watchUntrackedKeys(() => this.element, () => isTracking(this.actor));
    this.hidePlanAdd = attachPlanAdd(this.element, { actor: () => this.actor, combatant: () => combatantFor(this.actor), t });
    // Right-click lowers a condition or refunds an action, the way Foundry's own HUDs use right-click.
    this.element.addEventListener("contextmenu", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target || !this.actor) return;
      const kind = target.dataset.action;
      if (kind === "condition") changeCondition(this.actor, target.dataset.slug, false);
      else if (kind === "effect") void changeEffect(this.actor, target.dataset.id, -1);
      else if (kind === "basicAction" && target.closest(".docker-skills")) openSkillMenu(this, target);
      else if (kind === "heroAction") this.heroMenu(target);
      else if (kind === "itemAction") {
        const recharge = rechargeMenu(this.actor, target.dataset.id);
        if (!recharge) return;
        openMenu(target, { title: this.actor.items.get(target.dataset.id).name, note: recharge.note, cls: "docker-line-menu", items: recharge.items, onPick: recharge.pick });
      } else if (kind === "consumable" || kind === "carry") this.carryMenu(target);
      else if (kind === "openSheet" && imageMenu(target, this.actor)) this.hideDetails?.();
      else if (kind === "ammoLoaded") void unloadWeapon(this.actor, Number(target.dataset.index));
      else if (kind === "barPage" && turnPage(this.actor, -1)) void this.render();
      else if (kind === "nextPlan") void autoFillCombater(combatantFor(this.actor), { cycle: -1 });
      else if (kind === "planStep") void this.stepMenu(target);
      else if (kind === "autoFill") void this.planMenu(target);
      else if (kind === "glyph") void this.#adjustSpent(-1);
      else if (kind === "reaction") void changeReaction(this.actor, false);
      else if (kind === "spell" && target.dataset.prepared) {
        void setPreparedExpended(this.actor, {
          entryId: target.dataset.entry, rank: Number(target.dataset.group), slot: Number(target.dataset.slot), expended: !target.dataset.expended,
        });
      } else if (kind === "spellSlot") void setSpellUses(this.actor, { ...slotTarget(target), value: Number(target.dataset.value) - 1 });
      else if (kind === "resource") void changeResource(this.actor, target.dataset.slug, 1);
      else if (kind === "heroPoint") void setHeroPoints(this.actor, (storyPoints(this.actor)?.value ?? 0) - 1);
      else return;
      event.preventDefault();
    });
  }

  /** Hovering a step shows it on the canvas; dragging one onto another swaps them. */
  attachPlan() {
    const root = this.element;
    const stepAt = (event) => event.target.closest?.(".docker-plan-step");
    root.addEventListener("pointerover", (event) => {
      const id = stepAt(event)?.dataset.step ?? null;
      if (id !== this.previewing) this.previewStep(id);
    });
    root.addEventListener("pointerleave", () => this.previewStep(null));
    let dragged = null;
    root.addEventListener("dragstart", (event) => {
      dragged = stepAt(event)?.dataset.step ?? null;
      if (!dragged) return;
      event.dataTransfer.setData("text/plain", "");
      event.dataTransfer.effectAllowed = "move";
      this.previewStep(null);
    });
    root.addEventListener("dragover", (event) => {
      if (dragged && stepAt(event)) event.preventDefault();
    });
    root.addEventListener("drop", (event) => {
      const other = dragged && stepAt(event)?.dataset.step;
      if (!other || other === dragged) return;
      event.preventDefault();
      void moveCombaterStep(combatantFor(this.actor), dragged, other);
    });
    root.addEventListener("dragend", () => { dragged = null; });
  }

  previewStep(id) {
    // While its menu is open a step stays on the map, whatever the pointer is over.
    if (this.held || (!id && !this.previewing)) return;
    this.previewing = id;
    previewCombaterStep(combatantFor(this.actor), id);
  }

  /** Right-click a step: everything Combater offers for it. */
  async stepMenu(target) {
    const id = target.dataset.step;
    const anchor = () => (target.isConnected ? target : this.element.querySelector(`.docker-plan-step[data-step="${CSS.escape(id)}"]`) ?? this.element);
    await openStepMenu(this, anchor, id, t);
  }

  get combatant() {
    return combatantFor(this.actor);
  }

  hold(id) {
    this.held = null;
    this.previewStep(id);
    this.held = id;
  }

  /** Right-click Auto-fill: why this plan, and Combater's plan setup. */
  async planMenu(target) {
    const combatant = combatantFor(this.actor);
    const details = await combaterPlanDetails(combatant);
    if (!details) return;
    const icons = { intent: "fa-bullseye", loadout: "fa-shirt", horizon: "fa-battery-half", clock: "fa-hourglass-half", intel: "fa-brain", tactic: "fa-chess-knight" };
    openMenu(target.isConnected ? target : this.element, {
      title: t("Plan.Setup"),
      note: details.why.length ? `${t("Plan.Why")} ${details.why.join(" · ")}` : "",
      items: [
        ...details.setup.map((entry) => ({ value: entry.id, icon: `fa-solid ${icons[entry.id] ?? "fa-sliders"}`, label: entry.label || t(`Plan.SetupItem.${entry.id}`), hint: entry.tooltip })),
        { value: "window", icon: "fa-solid fa-up-right-and-down-left-from-center", label: t("Plan.Window") },
      ],
      onPick: (id) => void openCombaterSetup(combatant, id),
    });
  }

  /** Ready: Combater's own window when it counts the turn, else what to ready, which ends the turn. False: neither can. */
  static #ready(anchor, actor, event, tab) {
    const combatant = combatantFor(actor);
    const offer = combaterControls(combatant)?.ready;
    if (offer?.enabled) {
      void closeAfter(Dock.instance, runCombaterControl(combatant, "ready", event), tab);
      return true;
    }
    const turn = offer ? null : preparing(actor);
    if (!turn) return false;
    // Kept from now: `game.combat` can be empty for a moment after a combatant changes, while the tracker draws again.
    const { combat } = turn;
    readyMenu(anchor, turn, {
      done: async (used) => {
        void closeAfter(Dock.instance, used, tab);
        if (await used) await Dock.instance?.endTurn(combat);
      },
    });
    return true;
  }

  /** Aid: whom to help on the turn, and the check once it is prepared. False: only the check, as outside a fight. */
  static #aid(anchor, actor, tab) {
    const done = (used) => void closeAfter(Dock.instance, used, tab);
    const turn = preparing(actor);
    if (turn) return aidMenu(anchor, turn, { done, other: () => Dock.#statisticMenu(anchor, actor, { slug: "aid", tab }) });
    const combatant = game.combat?.started ? combatantFor(actor) : null;
    if (!combatant?.isOwner || aidOf(combatant)?.step !== "ready") return false;
    aidCheckMenu(anchor, combatant, done);
    return true;
  }

  /** Which skill to roll an action with. Aid can also be a Strike (the attack roll against the Aid DC). */
  static #statisticMenu(anchor, actor, { slug, statistic, tab, use = (event, picked) => useBasicAction(actor, slug, event, picked) }) {
    let choices = statisticChoices(actor, slug, statistic);
    if (slug === "aid") {
      const strikes = (actor.system?.actions ?? []).map((s, i) => ({ s, i })).filter(({ s }) => s?.type === "strike" && s?.variants?.length && strikeReady(s));
      choices = [...choices, ...strikes.map(({ s, i }) => ({ value: `strike:${i}`, label: `${s.label} ${s.totalModifier >= 0 ? "+" : ""}${s.totalModifier}`, icon: "fa-solid fa-sword", cls: "docker-aid-strike" }))];
    }
    openMenu(anchor, {
      title: game.i18n.localize(game.pf2e.actions.get(slug)?.name ?? slug),
      items: choices.map(({ value, label, icon, cls }) => ({ value, label, icon, cls })),
      cls: "docker-menu-grid",
      onPick: (value, event) => void closeAfter(Dock.instance, value.startsWith("strike:") ? aidWithStrike(actor, Number(value.slice(7)), event) : use(event, value), tab),
    });
  }

  /**
   * Replay a dock control from a hotbar slot or the search box, as if its button were clicked. Menus it opens
   * go to `anchor`, or to the dock's search button.
   */
  runAction(action, dataset = {}, event = new PointerEvent("click"), anchor = null) {
    const entry = this.options.actions?.[action];
    const handler = typeof entry === "function" ? entry : entry?.handler;
    if (!handler || !this.actor) return false;
    const target = document.createElement("button");
    for (const [key, value] of Object.entries(dataset ?? {})) target.dataset[key] = value;
    // The stand-in button isn't on the page, so it has no place of its own.
    const place = anchor ?? this.element?.querySelector(".docker-search-open") ?? this.element;
    if (place) target.getBoundingClientRect = () => place.getBoundingClientRect();
    return handler.call(this, event, target) ?? true;
  }

  /** A strike from the bar: get the weapon in hand if it isn't ready, else roll the turn's next attack. */
  strikeAny(index, event, alt = undefined, anchor = null) {
    const actor = this.actor;
    const strike = actor?.system?.actions?.[index];
    if (!strike) return undefined;
    const draw = drawIndex(strike);
    if (draw >= 0) return useAuxiliary(actor, index, draw, null, anchor);
    if (!strikeReady(strike)) return void ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: strike.label }));
    const { variants } = (alt === undefined ? strike : strike.altUsages?.[alt]) ?? {};
    return rollStrike(actor, index, nextAttack(variants, isTracking(actor) ? readRecord(actor)?.attacks : 0), event, alt);
  }

  /** A blast from the bar: channel the elements first if need be, else roll the turn's next attack. */
  blastAny({ element, melee }, event) {
    const { actor } = this;
    const blast = readBlasts(actor).find((b) => b.element === element);
    if (blast && !blast.ready && blast.channel) return useItemAction(actor, blast.channel.id, event);
    if (!blast?.ready) return void ui.notifications.warn(game.i18n.format(`${I18N}.Warn.SlotGone`, { name: blast?.label ?? element }));
    const { variants } = blast.ways.find((way) => way.ranged === !melee);
    return rollBlast(actor, { element, melee }, nextAttack(variants, isTracking(actor) ? readRecord(actor)?.attacks : 0), event);
  }

  /** The attacks of a blast from near and afar, as menu items: the slot's own way first, then where to pick the rest. */
  blastItems({ element, melee }) {
    const { actor } = this;
    const blast = readBlasts(actor).find((b) => b.element === element);
    if (!blast?.ready) return [];
    const attacks = isTracking(actor) ? readRecord(actor)?.attacks ?? 0 : null;
    const ways = [...blast.ways].sort((a, b) => Number(b.ranged === !melee) - Number(a.ranged === !melee));
    return [...ways.flatMap((way) => [
      { head: `${way.label}${way.reach ? `, ${way.reach} ${t("Range.Unit")}` : ""}`, kind: way.ranged ? "ranged" : "melee" },
      ...attackChoices(way.variants, { ac: acAgainst(targetOf(actor), way.ranged), attacks: way.ranged === !melee ? attacks : null }, t).map((item) => ({ ...item, value: `${way.ranged ? "" : 1}|${item.value}` })),
    ]), { value: "choices", label: t("Slot.BlastChoices"), icon: "fa-solid fa-sliders" }];
  }

  /** The Strikes tab with this blast's choices unfolded. */
  openBlast(element) {
    this.ui.tab = "strikes";
    this.ui.openStrike = `blast:${element}`;
    void this.render();
  }

  /** The attacks of a strike in hand, as menu items, to roll another than the next one. */
  attackItems(index, alt = undefined) {
    const actor = this.actor;
    const strike = actor?.system?.actions?.[index];
    if (!strike || !strikeReady(strike)) return [];
    const usage = alt === undefined ? strike : strike.altUsages?.[alt];
    // Area Fire has one way to go: no attacks to choose between.
    if (usage?.type && usage.type !== "strike") return [];
    const variants = [...(usage?.variants ?? [])];
    return attackChoices(variants, { ac: acAgainst(targetOf(actor), usage?.item?.isRanged), attacks: isTracking(actor) ? readRecord(actor)?.attacks ?? 0 : null }, t);
  }

  /** Bring the keyboard into the dock. */
  focusKeys() {
    return Boolean(this.rendered && this.keys?.enter());
  }

  /** The + chip: every condition with what the creature has now; it stays open while you change them. */
  /** The conditions as the menu lists them: each with its name and whether, and how much, the creature has it. */
  conditionRows(current = this.actor ? conditionList(this.actor) : [], dead = undefined) {
    const status = deadStatus(this.actor);
    if (status && dead !== undefined) status.on = dead;
    const types = CONFIG.PF2E?.conditionTypes ?? {};
    const names = Object.fromEntries(Object.entries(types).map(([slug, label]) => [slug, game.i18n.localize(label)]));
    return conditionRows(names, current, { starfinder: playsStarfinder(), dead: status });
  }

  static #addCondition(_event, target) {
    const actor = this.actor;
    this.conditionsMenu(target, {
      rows: () => this.conditionRows(),
      change: (slug, up) => actor && (slug === DEAD ? setDead(actor, up) : changeCondition(actor, slug, up)),
      timed: (slug, duration, label) => addTimedCondition(actor, slug, duration, label),
      onDrag: (slug, name, event) => dragShortcut(this, event, conditionShortcut(slug, name)),
    });
  }

  /**
   * The condition menu, for one creature or several. `rows`: what to list, asked again after each change;
   * `change(slug, up)`; `timed(slug, duration, label)`; `onDrag(slug, name, event)`: dragged out onto the bar.
   */
  conditionsMenu(target, { rows, change, timed, onDrag = null }) {
    const types = CONFIG.PF2E?.conditionTypes ?? {};
    const names = Object.fromEntries(Object.entries(types).map(([slug, label]) => [slug, game.i18n.localize(label)]));
    const slugOf = (value) => value.slice(value.indexOf(":") + 1);
    // Right-click a condition: add it for a set time (1 round … 1 day).
    const unitLabel = (n, unit) => t(`Duration.Unit.${unit}${n === 1 ? "" : "Plural"}`);
    const forTime = (slug) => {
      const title = `${game.i18n.localize(types[slug] ?? slug)}: ${t("ForHowLong")}`;
      openMenu(target, {
        title,
        items: [...CONDITION_DURATIONS.map(({ value, key }) => ({ value, label: t(`Duration.${key}`) })), { value: "custom", label: t("Duration.Custom"), icon: "fa-solid fa-pen" }],
        cls: "docker-menu-grid",
        onPick: (duration) => {
          if (duration !== "custom") return void timed(slug, duration, t(`Duration.${CONDITION_DURATIONS.find((d) => d.value === duration)?.key}`));
          openDurationInput(target, {
            title,
            applyLabel: t("Duration.Apply"),
            units: ["rounds", "minutes", "hours", "days"].map((unit) => ({ value: unit, label: unitLabel(2, unit) })),
            onApply: (n, unit) => void timed(slug, `${n}:${unit}`, `${n} ${unitLabel(n, unit)}`),
          });
        },
      });
    };
    openMenu(target, {
      title: t("AddConditionHint"),
      cls: "docker-menu-grid docker-cond-menu",
      body: () => conditionMenuHtml(rows(), t, systemId()),
      // Adding persistent damage opens the system's own window.
      stays: (value) => value !== "raise:persistent-damage",
      onPick: (value) => change(slugOf(value), value.startsWith("raise:")),
      onContext: (value) => slugOf(value) !== DEAD && forTime(slugOf(value)),
      onDrag: onDrag && ((value, event) => slugOf(value) !== DEAD && onDrag(slugOf(value), names[slugOf(value)], event)),
    });
  }

  /**
   * Without the Macros tab Foundry's macro bar stays, and the dock sits just above it instead of covering it. In the
   * bottom-left corner it is the players list (and what other modules put with it) that moves up, above the dock.
   */
  liftAboveHotbar() {
    const open = Boolean(this.actor) || staysEmpty();
    const corner = setting("dockCorner") === "left";
    document.body.classList.toggle("docker-dock-left", corner);
    const bar = document.getElementById("hotbar");
    const shown = open && !corner && !macrosInDock() && bar && getComputedStyle(bar).display !== "none";
    const lift = shown ? Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top)) : 0;
    document.body.style.setProperty("--docker-lift", `${lift}px`);
    // The faces, tabs and the dock; an open drawer may cover the list for a while.
    const box = open && corner && this.rendered ? (this.element?.querySelector(".docker-faces, .docker-heads") ?? this.element?.querySelector(".docker-dock"))?.getBoundingClientRect() : null;
    document.body.style.setProperty("--docker-corner-lift", box?.height ? `${Math.round(window.innerHeight - box.top + 8)}px` : "0px");
    layoutChanged();
  }

  /** A party member from the empty dock: their token selected and in view, or, off this scene, them in the dock. */
  static #pickMember(_event, target) {
    const actor = game.actors?.get(target.dataset.actor);
    if (!actor) return;
    const token = tokenFor(actor);
    this.show(actor);
    if (token) void canvas.animatePan?.({ x: token.center.x, y: token.center.y });
  }

  /** Follow a new actor, or hide when there is none. */
  follow(actor) {
    const changed = actor !== this.actor;
    this.actor = actor;
    if (changed) {
      this.verdicts = verdictIndex();
      this.hold(null);
      this.planDetails = null;
      this.tactic = null;
      this.ui.openStrike = null;
    }
    if (actor) this.verdictsSoon();
    const open = Boolean(actor) || staysEmpty();
    document.body.classList.toggle("docker-hide-hotbar", (open && macrosInDock()) || Boolean(setting("hideMacroBar")));
    requestAnimationFrame(() => this.liftAboveHotbar());
    if (!open) {
      if (this.rendered) void this.close({ animate: false });
      return;
    }
    if (changed || !this.rendered) void this.render({ force: true });
    else this.scheduleRefresh();
  }

  /** Ask Combater again once things settle; a slow battlefield is asked less often. */
  verdictsSoon() {
    clearTimeout(this.verdictTimer);
    this.verdictTimer = setTimeout(async () => {
      const { actor } = this;
      if (!this.rendered || !actor) return;
      const start = performance.now();
      const next = verdictIndex(combaterVerdicts(combatantFor(actor)));
      if (next.size || this.verdicts.size) {
        this.verdicts = next;
        decorateVerdicts(this.element, actor, next, t);
      }
      const tactic = combaterTactic(combatantFor(actor));
      if (JSON.stringify(tactic) !== JSON.stringify(this.tactic)) {
        this.tactic = tactic;
        void this.render();
      }
      let spent = performance.now() - start;
      if (this.wantsPlan) {
        // In a frame of its own.
        await new Promise((resolve) => { setTimeout(resolve, 30); });
        const from = performance.now();
        const details = await combaterPlanDetails(combatantFor(actor));
        spent += performance.now() - from;
        if (actor !== this.actor || !this.rendered) return;
        const same = JSON.stringify(details) === JSON.stringify(this.planDetails);
        this.planDetails = details;
        if (!same) void this.render();
      } else this.planDetails = null;
      this.verdictDelay = Math.min(3000, Math.max(VERDICT_DELAY, spent * 5));
    }, this.verdictDelay);
  }

  scheduleRefresh() {
    this.verdictsSoon();
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      // The empty dock too: its party and RP strip change without a creature in it.
      if (this.rendered && (this.actor || staysEmpty())) void this.render();
    }, REFRESH_DELAY);
  }

  _onClose(options) {
    super._onClose(options);
    this.lifetime?.abort();
    this.stripWatch?.disconnect();
    this.unchangedRender = false;
    document.body.classList.remove("docker-rp-docked");
    dockShows(null);
    clearTimeout(this.refreshTimer);
    clearTimeout(this.verdictTimer);
    this.hold(null);
    this.hidePlanAdd?.();
    this.hideDetails?.();
    layoutChanged();
  }

  static #tab(_event, target) {
    const { tab } = target.dataset;
    this.ui.tab = this.ui.tab === tab ? null : tab;
    void this.render();
  }

  /** The tabs that didn't fit, in a menu; picking one opens it, and it takes a place on the strip. */
  static #tabsMore(_event, target) {
    openMenu(target, {
      title: target.textContent.trim(),
      items: tabsOut(this.element).map(({ key, label, disabled }) => ({ value: key, label, disabled, cls: `docker-k-${key}` })),
      onPick: (key) => {
        this.ui.tab = key;
        void this.render();
      },
    });
  }

  static #openStrikes() {
    this.openTab("strikes");
  }

  static #collapse() {
    if (this.fold.toggle()) saveFolded(this.fold.folded);
    void this.render();
  }

  /** Left-click a glyph to spend an action, right-click to give one back. */
  static async #glyph() {
    await this.#adjustSpent(1);
  }

  static async #reaction() {
    if (this.actor) await changeReaction(this.actor, true);
  }

  async #adjustSpent(delta) {
    if (!this.actor) return;
    const record = readRecord(this.actor);
    const next = setSpent(record, record.spent + delta, budgetFor(this.actor));
    if (record.live) {
      if (record.live.canAdjust && next.spent !== record.spent) await spendInCombater(turnFor(this.actor).combatant, next.spent - record.spent);
      return;
    }
    await writeRecord(this.actor, next);
  }

}

export function registerDock() {
  const dock = new Dock();
  Dock.instance = dock;
  watchSpellEntries();
  const refreshFor = (actor) => {
    if (dock.concerns(actor)) dock.scheduleRefresh();
  };
  const update = () => follow();
  const follow = () => dock.follow(setting("dockShow") ? dockActor() : null);

  // Selecting a token ends a pick; so does the picked creature going away.
  Hooks.on("controlToken", (_token, controlled) => {
    if (controlled) pickActor(null);
    setTimeout(update, 0);
    // The group chips say which group is selected.
    dock.scheduleRefresh();
  });
  // Escape or a click on the map lets go of a picked creature, as it releases a selected token: back to the party.
  const release = (detail) => {
    if (!picked || !releasesPick(detail)) return;
    pickActor(null);
    update();
  };
  document.addEventListener("keydown", (event) => release({
    key: event.key,
    typing: Boolean(event.target?.closest?.("input, textarea, select, [contenteditable]")),
    menu: Boolean(document.querySelector(".docker-menu")),
  }));
  document.addEventListener("pointerdown", (event) => release({ button: event.button, onBoard: event.target?.id === "board" }), { capture: true });
  Hooks.on("deleteActor", (actor) => {
    if (actor !== picked) return;
    pickActor(null);
    update();
  });
  Hooks.on("updateActor", (actor) => refreshFor(actor));
  // Battle Medicine and Treat Wounds say who is immune to them: an immunity coming or going on someone else.
  const immunity = (item) => item.type === "effect" && (item.name === "Treat Wounds" || item.name?.startsWith?.("Battle Medicine by "));
  for (const hook of ["createItem", "deleteItem"]) Hooks.on(hook, (item) => {
    if (immunity(item) && !dock.concerns(item.parent)) dock.scheduleRefresh();
  });
  Hooks.on("updateUser", (user, change) => {
    if (user === game.user && change.flags?.[MODULE_ID]) dock.scheduleRefresh();
  });
  Hooks.on(`${MODULE_ID}.recordChanged`, (actor) => refreshFor(actor));
  // PF2e Toolbelt's Hero Actions turned on or off, or their trading.
  Hooks.on("updateSetting", (doc) => {
    if (doc.key?.startsWith("pf2e-toolbelt.heroActions.")) dock.scheduleRefresh();
  });
  onCombaterChange(() => dock.scheduleRefresh());
  // From the card of a player who is next.
  Hooks.on(`${MODULE_ID}.openActions`, (actor) => {
    dock.show(actor);
    dock.openTab("strikes");
  });
  onRpChange(() => dock.scheduleRefresh());
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, (item) => refreshFor(item.parent));
  // Foundry's own statuses, Dead among them: only the view of several creatures shows it.
  for (const hook of ["createActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, (effect) => dock.showsCrowd && refreshFor(effect.parent));
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant"]) Hooks.on(hook, () => dock.scheduleRefresh());
  askTargetsWith(withTarget);
  askForRoomWith(askForRoom);
  // Only the blow that fells it: a corpse targeted later stays so.
  Hooks.on("updateActor", (actor, change) => change.system?.attributes?.hp?.value === 0 && letGoOfFallen(actor));
  Hooks.on("updateCombatant", (combatant, change) => change.defeated && letGoOfFallen(combatant.actor));
  Hooks.on("combatTurnChange", (combat, prior) => {
    letGoOf(combat, prior);
    void dock.followTurn(combat);
  });
  Hooks.on("canvasReady", update);
  // The sidebar opened or closed: a wide drawer has less or more room.
  Hooks.on(`${MODULE_ID}.layout`, () => dock.rendered && dock.place?.apply());
  Hooks.on("updateToken", (token, change) => {
    if ("movementAction" in change) refreshFor(token.actor);
    // PF2e Afflictioner keeps an unlinked creature's afflictions on its token.
    if (change.flags?.["pf2e-afflictioner"]) refreshFor(token.actor);
    if (token.actor?.type === "hazard" && (isHazarderChange(change) || change.flags?.[MODULE_ID] || "hidden" in change || "name" in change)) refreshFor(token.actor);
    if (("hidden" in change || "name" in change) && dock.showsCrowd) refreshFor(token.actor);
    // Anyone moving changes who is in reach.
    if (!["x", "y", "elevation", "hidden"].some((key) => key in change)) return;
    dock.verdictsSoon();
    // Distance and flanking are right once the token has arrived.
    if (game.user.targets.size) void Promise.resolve(token.object?.movementAnimationPromise).finally(() => dock.scheduleRefresh());
  });
  Hooks.on("targetToken", (user) => {
    if (user === game.user) dock.scheduleRefresh();
  });
  // PF2e Hazarder counts a hazard's actions on its turn card.
  Hooks.on("updateChatMessage", (_message, change) => {
    if (dock.actor?.type === "hazard" && isHazarderChange(change)) dock.scheduleRefresh();
  });
  // Time passing shortens effects.
  for (const hook of ["createToken", "deleteToken", "updateWorldTime"]) Hooks.on(hook, () => dock.scheduleRefresh());
  follow();
  return dock;
}
