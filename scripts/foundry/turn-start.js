// Combater's "Auto-fill at turn start" runs when its window is open on the creature. With the dock in that window's
// place the window may never open, so the dock asks Combater for the same plan.
import { autoFillCombater, combaterPlanTools, hasCombaterPlan, onCombaterChange, plansAtTurnStart } from "./combater.js";

/** Whether the running turn is this user's to plan. The GM leaves a character to its player at the table. */
function mine({ actor }) {
  if (!actor) return false;
  const { user, users } = globalThis.game;
  if (!user.isGM) return actor.testUserPermission(user, "OWNER");
  return !Array.from(users).some((other) => other.active && !other.isGM && actor.testUserPermission(other, "OWNER"));
}

const turnKey = (combat) => (combat?.started && combat.combatant ? [combat.id, combat.round, combat.turn, combat.combatant.id].join(":") : null);

/** `dockShows()`: whether the dock is on screen. `delay`: the turn's changes, and a Combater window that fills the plan itself, go first. */
export function registerTurnStartFill({ dockShows, delay = 1200 }) {
  let done = null; // the turn that has had its plan, so one you clear stays cleared
  let timer = null;

  const fill = async () => {
    timer = null;
    const combat = globalThis.game.combat;
    const key = turnKey(combat);
    if (!key || key === done || !plansAtTurnStart() || !dockShows()) return;
    const { combatant } = combat;
    if (hasCombaterPlan(combatant)) {
      done = key;
      return;
    }
    if (!mine(combatant) || !combaterPlanTools(combatant)?.autoFill) return;
    done = key;
    try {
      // False: Combater was busy with another request. Its turnStateChanged brings us back.
      if ((await autoFillCombater(combatant)) === false && done === key) done = null;
    } catch (error) {
      console.warn("pf2e-docker | Auto-fill at turn start failed", error);
    }
  };
  const soon = () => {
    if (!plansAtTurnStart() || turnKey(globalThis.game.combat) === done) return;
    clearTimeout(timer);
    timer = setTimeout(fill, delay);
  };

  Hooks.on("updateCombat", soon);
  Hooks.on("renderDock", soon);
  onCombaterChange(soon);
  soon();
}
