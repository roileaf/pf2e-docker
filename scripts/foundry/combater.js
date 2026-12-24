// PF2e Combater keeps its own count of the turn (chat cards, movement, standing up, its planned steps).
// When it is active the dock shows and changes that count instead of a second one. Needs Combater's `api.turn`;
// without it the dock counts by itself.
import { setting } from "../settings.js";

const COMBATER_ID = "pf2e-combater";
const NOTHING = Object.freeze({ actions: false, reaction: false, endTurn: false, plan: false, turnMenu: false, autoFill: false });

function turnApi() {
  const module = globalThis.game?.modules?.get?.(COMBATER_ID);
  return module?.active ? module.api?.turn ?? null : null;
}

/** Combater's count for a combatant, or null when it isn't tracking it (or sharing is off). */
export function combaterState(combatant) {
  if (!combatant || !setting("combaterEnabled")) return null;
  try {
    return turnApi()?.state(combatant.id) ?? null;
  } catch (error) {
    console.warn("pf2e-docker | Combater turn state failed", error);
    return null;
  }
}

/**
 * What an action makes as part of itself, from Combater's action catalog (Sudden Charge: { stride: 2, strike: 1 }),
 * or null when Combater isn't active or doesn't know the action.
 */
export function combaterIncludes(slug) {
  if (!slug) return null;
  try {
    return turnApi()?.includes?.(slug) ?? null;
  } catch (error) {
    console.warn("pf2e-docker | Combater includes failed", error);
    return null;
  }
}

/** Whether the dock can stand in for Combater's window: it has the count, the plan and the turn menu. */
export const sharesWithCombater = () => setting("combaterEnabled") && Boolean(turnApi()?.planTools);

/** What Combater's open window shows for a combatant, so the ribbon can leave it out. */
export function combaterShows(combatant) {
  if (!combatant || !setting("hideDuplicates")) return NOTHING;
  try {
    return turnApi()?.shown(combatant.id) ?? NOTHING;
  } catch {
    return NOTHING;
  }
}

/**
 * The dock's record with Combater's count in place of its own. Combater counts strikes; the record's own
 * `attacks` then holds only the attacks Combater can't tell apart (spell attacks, Trip and the like), and only
 * those made while this count ran: going back to a turn starts a new count in the same round.
 */
export function withCombater(record, live) {
  if (!live) return record;
  return {
    ...record,
    spent: live.spent,
    reactionUsed: Boolean(live.reaction?.used || live.reaction?.blocked),
    attacks: live.ownTurn ? ownAttacks(record, live.turnKey) + live.attacks : 0,
    live,
  };
}

/** The attacks the dock itself noted during one of Combater's counts. */
export const ownAttacks = (record, turnKey) => (record?.turnKey === turnKey ? record.attacks ?? 0 : 0);

/**
 * What a finished use still has to report, given Combater's count before and after it. Combater usually saw
 * the chat card already; drawing a weapon or reloading may post nothing it recognizes.
 */
export function unreported(charge, before, after) {
  if (!after) return { actions: 0, attack: false, reaction: false };
  const sameTurn = before.ownTurn && after.ownTurn && before.turnKey === after.turnKey;
  return {
    actions: sameTurn ? Math.max(0, charge.actions - Math.max(0, after.spent - before.spent)) : 0,
    attack: sameTurn && charge.attack && after.attacks <= before.attacks,
    // PF2e Guarder counts a guardian's several reactions itself; taking one here could take two.
    reaction: charge.reaction && Boolean(after.reaction) && !after.reaction.used && !after.reaction.guardian,
  };
}

export const spendInCombater = (combatant, amount) => turnApi()?.spend(combatant.id, amount);

/** Runs `use` with Combater leaving the chat cards it posts uncounted (`api.turn.untracked`, 1.5.0); an older Combater just runs it. */
export function untrackedInCombater(combatant, use) {
  const api = turnApi();
  return typeof api?.untracked === "function" ? api.untracked(combatant.id, use) : use();
}

/**
 * Whether this user may change the reaction. Combater's `canAdjust` is about the actions, so it is false off the
 * creature's own turn, which is when a reaction gets used; the GM may correct that one at any time.
 */
export const mayChangeReaction = (live) => !live || live.canAdjust || Boolean(live.reaction && globalThis.game?.user?.isGM);

/** Combater's words for what keeps an unspent reaction from being used (a condition, no first turn yet); null when nothing does. */
export const reactionBlock = (live) => (live?.reaction?.blocked && !live.reaction.used ? live.reaction.label : null);

export async function setCombaterReaction(combatant, used) {
  try {
    await turnApi()?.setReaction(combatant.id, used);
  } catch (error) {
    ui.notifications.warn(error?.message ?? String(error));
  }
}

// Each part has a world and a client switch, and needs a Combater whose API has the call (1.3.0).
function ask(feature, call, ...args) {
  if (!setting(`${feature}Enabled`) || !setting(`${feature}Show`)) return null;
  try {
    return turnApi()?.[call]?.(...args) ?? null;
  } catch (error) {
    console.warn(`pf2e-docker | Combater ${call} failed`, error);
    return null;
  }
}

/**
 * Whether the GM keeps Combater's suggestions from this player: "Hide Auto-fill from players", unless Auto-fill is
 * still offered for the last action or two. The dock then leaves out its own hints about what to do as well.
 */
export function suggestionsHidden() {
  if (globalThis.game?.user?.isGM) return false;
  try {
    const settings = globalThis.game.settings;
    return settings.get(COMBATER_ID, "hideAutoFillFromPlayers") === true && (settings.get(COMBATER_ID, "playerAutoFillWhen") ?? "always") === "always";
  } catch {
    return false;
  }
}

/** Which of the creature's actions work from where it stands, on its own turn; null otherwise. Takes ~30 ms. */
export const combaterVerdicts = (combatant) => (combatant && globalThis.game?.combat?.combatant?.id === combatant.id && !suggestionsHidden() ? ask("verdicts", "verdicts", combatant.id) : null);

/** The steps planned for the running turn. */
export const combaterPlan = (combatant) => (combatant ? ask("planStrip", "plan", combatant.id) ?? [] : []);
/** What each step offers ({ steps: { id: { click, tools… } }, cycle, why, setup }), or null. Takes ~80 ms. */
export const combaterPlanDetails = async (combatant) => {
  try {
    return combatant ? (await ask("planStrip", "planDetails", combatant.id)) ?? null : null;
  } catch (error) {
    console.warn("pf2e-docker | Combater planDetails failed", error);
    return null;
  }
};
/** A click on a step: its missing choice, run, or undo. */
export const runCombaterStep = (combatant, instanceId, event) => turnApi()?.runStep?.(combatant.id, instanceId, event);
export const useCombaterStepTool = (combatant, instanceId, tool, event) => turnApi()?.stepTool?.(combatant.id, instanceId, tool, event);
export const moveCombaterStep = (combatant, instanceId, otherId) => turnApi()?.moveStep?.(combatant.id, instanceId, otherId);
/** Show a step's target, path or area on the canvas; no id clears it. */
export const previewCombaterStep = (combatant, instanceId = null) => void turnApi()?.previewStep?.(combatant?.id, instanceId)?.catch?.(() => {});
export const openCombaterSetup = (combatant, id) => turnApi()?.planSetup?.(combatant.id, id);

/** Whether dock buttons can go into the plan now. */
export const canPlanFromDock = (combatant) => Boolean(combatant && turnApi()?.addStep && ask("planAdd", "planTools", combatant.id));
/** What a button can plan: [{ id, label, cost, disabled, hint }]. */
export const combaterAddOptions = async (combatant, button) => {
  try {
    return (await turnApi()?.addOptions?.(combatant.id, button)) ?? [];
  } catch (error) {
    console.warn("pf2e-docker | Combater addOptions failed", error);
    return [];
  }
};
export const addCombaterStep = (combatant, optionId) => turnApi()?.addStep?.(combatant.id, optionId);

/** Planning buttons offered now: { autoFill, next, clear, undoClear }, or null. */
export const combaterPlanTools = (combatant) => (combatant ? ask("autoFill", "planTools", combatant.id) : null);
/** The tactic Auto-fill plans by, { label, tooltip }, or null. May take ~30 ms. */
export const combaterTactic = (combatant) => (combatant ? ask("autoFill", "tactic", combatant.id) : null);
export const autoFillCombater = (combatant, options) => turnApi()?.autoFill?.(combatant.id, options);
/** Combater's own "Auto-fill at turn start" (a setting of each user). */
export function plansAtTurnStart() {
  try {
    return Boolean(setting("combaterEnabled") && turnApi() && globalThis.game.settings.get(COMBATER_ID, "autoFillOnTurnStart"));
  } catch {
    return false;
  }
}
/** Whether the running turn has a plan, also while the dock doesn't show plans. */
export const hasCombaterPlan = (combatant) => Boolean(turnApi()?.plan?.(combatant.id)?.length);
export const clearCombaterPlan = (combatant) => turnApi()?.clearPlan?.(combatant.id);
export const undoCombaterClear = (combatant) => turnApi()?.undoClear?.(combatant.id);

/** Delay and Ready: { delay: { enabled, label, hint }, ready: {…} }, or null off this creature's turn. */
export const combaterControls = (combatant) => (combatant ? ask("turnMenu", "controls", combatant.id) : null);
/** Whether the menu beside End turn is where this user delays and readies. It only opens on the creature's own turn. */
export const hasTurnMenu = (moment, controls) => setting("turnMenuEnabled") && setting("turnMenuShow") && Boolean(turnApi()?.controls) && (moment !== "turn" || Boolean(controls));
export const runCombaterControl = (combatant, action, event) => turnApi()?.control?.(combatant.id, action, event);
/** While the creature delays: { label, hint, rejoin: { label, hint } | null }, or null (Combater 3.11). */
export const combaterWaiting = (combatant) => (combatant ? ask("turnMenu", "waiting", combatant.id) : null);
/** Jump in: the delaying creature takes its turn when the current one ends. */
export const rejoinCombater = (combatant) => (combatant ? turnApi()?.rejoin?.(combatant.id) : null);

/** Whether readied actions and prepared Aid are Combater's to keep for this creature: it counts the turn, and can share them (Combater 3.16). */
export const combaterHolds = (combatant) => Boolean(setting("combaterEnabled") && typeof turnApi()?.readied === "function" && combaterState(combatant));
/** What the creature holds in Combater: { label, strike, mapIndex, round, aid: { allyUuid, allyName } | null }, or null. */
export function readiedInCombater(combatant) {
  try {
    return turnApi()?.readied?.(combatant.id) ?? null;
  } catch (error) {
    console.warn("pf2e-docker | Combater readied failed", error);
    return null;
  }
}
/** Uses it as the creature's reaction. Null when it is still held afterwards. */
export const useReadiedInCombater = async (combatant, event) => ((await turnApi()?.useReadied?.(combatant.id, event)) ? true : null);
export const clearInCombater = (combatant) => turnApi()?.clearReadied?.(combatant.id);
/** Tells it about an Aid prepared here. */
export const prepareAidInCombater = async (combatant, ally) => (combaterHolds(combatant) ? turnApi().prepareAid(combatant.id, ally) : false);

/**
 * Combater's Recall Knowledge: its question, one secret roll against every skill, and the GM's ruling, which fills in
 * what the party knows. { blocked, attempts, hint } for this creature, or null when it isn't offered.
 */
export const combaterRecallOffer = (actor, token) => ask("targetIntel", "recallOffer", actor?.uuid, token?.document?.uuid);
/** Runs it. True once it was rolled, false when the question was closed. */
export async function recallWithCombater(actor, token) {
  try {
    return Boolean(await turnApi()?.recall?.(actor.uuid, token.document.uuid));
  } catch (error) {
    console.warn("pf2e-docker | Combater recall failed", error);
    ui.notifications.warn(error?.message ?? String(error));
    return false;
  }
}

/** What this user has learned about a token's creature: { facts: [{ id, label, values }], note }, or null. */
export const combaterIntel = (token) => ask("targetIntel", "intel", token);

/** Whether Combater can open its read-only Intel window for another HUD (Combater 3.10). */
export const combaterShowsIntel = () => typeof turnApi()?.showIntel === "function";
/** Opens Combater's Intel window on what this user has learned about a token's creature. */
export async function showCombaterIntel(token) {
  try {
    return Boolean(await turnApi()?.showIntel?.(token?.document ?? token));
  } catch (error) {
    console.warn("pf2e-docker | Combater intel failed", error);
    return false;
  }
}

/** Whether the GM can open Combater's Intel editor for this creature (Combater 3.14). */
export function combaterEditsIntel(actor) {
  try {
    return Boolean(actor && turnApi()?.canEditIntel?.(actor));
  } catch (error) {
    console.warn("pf2e-docker | Combater intel failed", error);
    return false;
  }
}
/** Opens it: what the party knows about the creature, for the GM to change. */
export async function editCombaterIntel(actor) {
  try {
    return Boolean(await turnApi()?.editIntel?.(actor));
  } catch (error) {
    console.warn("pf2e-docker | Combater intel failed", error);
    return false;
  }
}

/** Run `refresh` when Combater's count or one of its settings changes, or its window opens, closes or shows other parts. */
export function onCombaterChange(refresh) {
  for (const hook of [`${COMBATER_ID}.turnStateChanged`, `${COMBATER_ID}.minimalPartsChanged`, `${COMBATER_ID}.componentsChanged`, "closeCombaterPanel"]) Hooks.on(hook, refresh);
  // Who may plan, what players get and which parts are on all come from its settings.
  const changed = (key) => { if (key?.startsWith(`${COMBATER_ID}.`)) refresh(); };
  Hooks.on("clientSettingChanged", changed);
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, (stored) => changed(stored.key));
  // The window redraws often; only a change in what it shows matters here.
  let last = "";
  Hooks.on("renderCombaterPanel", () => {
    const now = JSON.stringify([globalThis.game?.combat?.combatant?.id, turnApi()?.shown?.(globalThis.game?.combat?.combatant?.id)]);
    if (now === last) return;
    last = now;
    refresh();
  });
  Hooks.on("closeCombaterPanel", () => { last = ""; });
}
