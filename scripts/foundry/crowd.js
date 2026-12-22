// Several selected creatures at once: who they are, what the dock shows about them, and what it does to all of them.
import { DOCK_TYPES } from "../constants.js";
import { crowdNames, crowdNumbers, sharedConditions, stepOf } from "../domain/crowd.js";
import { adjustmentKey, allianceKey, nextAdjustment, nextAlliance } from "../domain/sides.js";
import { setting } from "../settings.js";
import { conditionList } from "./actor-data.js";
import { creatureHealth, namesakeNumbers } from "./creature.js";
import { setAdjustment, setAlliance } from "./gm.js";
import { changeCondition, setDead } from "./use.js";

// By name, neutral and normal included (they are null in PF2e).
const allianceOf = (side) => (side === "neutral" ? null : side);
const adjustmentOf = (name) => (name === "normal" ? null : name);
const nextSide = (side, back) => allianceKey(nextAlliance(allianceOf(side), back));
const nextStrength = (name, back) => adjustmentKey(nextAdjustment(adjustmentOf(name), back));

const isDead = (actor) => Boolean(actor.statuses?.has?.("dead"));

/**
 * The selected tokens the dock shows together: two or more creatures this user owns, in the scene's order. One token
 * for each creature, or damage would hit one with two tokens twice. Empty when there is no crowd to show.
 */
export function crowdTokens() {
  const { controlled = [], placeables = [] } = globalThis.canvas?.tokens ?? {};
  if (controlled.length < 2 || !setting("dockGroupView")) return [];
  const seen = new Set();
  const tokens = controlled.filter(({ actor }) => {
    if (!actor?.isOwner || !DOCK_TYPES.includes(actor.type) || seen.has(actor)) return false;
    seen.add(actor);
    return true;
  });
  return tokens.length < 2 ? [] : tokens.sort((a, b) => placeables.indexOf(a) - placeables.indexOf(b));
}

/** A number for each token whose name another creature on the scene has too, by token id. */
function numbersOf(tokens) {
  const named = (list) => list.map((token) => ({ id: token.id, name: token.name }));
  const { combat } = game;
  const byCombatant = combat ? namesakeNumbers(combat, game.user) : new Map();
  const fight = new Map([...byCombatant].map(([id, number]) => [combat.combatants.get(id)?.tokenId, number]));
  return crowdNumbers(named(tokens), named((canvas.tokens.placeables ?? []).filter((token) => token.actor?.isOwner)), fight);
}

/** The tokens' names in order, with their numbers. */
export function crowdLabels(tokens) {
  const numbers = numbersOf(tokens);
  return tokens.map(({ id, name }) => (numbers.has(id) ? `${name} ${numbers.get(id)}` : name));
}

/** Those who have yet to roll initiative. Only the GM can bring someone into the fight; a familiar has no turn. */
const waiting = (tokens) => tokens.filter(({ document, actor }) => {
  const combatant = document.combatant;
  return combatant ? combatant.initiative === null : game.user.isGM && actor.type !== "familiar";
});

/** What the dock shows about the crowd. */
export function crowdData(tokens) {
  const gm = Boolean(game.user?.isGM);
  const actors = tokens.map((token) => token.actor);
  const npcs = actors.filter((actor) => actor.type === "npc");
  const numbers = numbersOf(tokens);
  return {
    gm,
    names: crowdNames(tokens.map((token) => token.name)),
    members: tokens.map((token) => ({
      id: token.id,
      name: token.name,
      number: numbers.get(token.id) ?? null,
      img: token.document.texture?.src,
      fallback: token.actor.img,
      health: creatureHealth(token.actor),
      adjustment: token.actor.type === "npc" ? adjustmentKey(token.actor.system?.attributes?.adjustment) : "normal",
      hidden: Boolean(token.document.hidden),
      dead: isDead(token.actor),
    })),
    conditions: sharedConditions(actors.map(conditionList)),
    side: gm ? stepOf(actors.map((actor) => allianceKey(actor.alliance)), nextSide) : null,
    adjust: gm && npcs.length ? stepOf(npcs.map((actor) => adjustmentKey(actor.system?.attributes?.adjustment)), nextStrength) : null,
    allHidden: tokens.every((token) => token.document.hidden),
    allDead: actors.every(isDead),
    initiative: waiting(tokens).length,
    damage: setting("quickHpEnabled") && setting("quickHpShow"),
  };
}

/** Raises a condition, on everyone or only on those who have it, or lowers it on those who have it. */
export async function crowdCondition(tokens, slug, up, { having = false } = {}) {
  for (const { actor } of tokens) {
    if ((having || !up) && !actor.hasCondition(slug)) continue;
    await changeCondition(actor, slug, up);
  }
}

export async function crowdDead(tokens, dead) {
  for (const { actor } of tokens) await setDead(actor, dead);
}

/** Hides them from the players, or shows them all when every one is hidden already. */
export async function crowdHide(tokens) {
  const hidden = !tokens.every((token) => token.document.hidden);
  await canvas.scene.updateEmbeddedDocuments("Token", tokens.map((token) => ({ _id: token.id, hidden })));
}

export async function crowdSide(tokens, side) {
  for (const { actor } of tokens) await setAlliance(actor, allianceOf(side));
}

/** Weak, normal or elite: only an NPC can be. */
export async function crowdAdjust(tokens, adjustment) {
  for (const { actor } of tokens) if (actor.type === "npc") await setAdjustment(actor, adjustmentOf(adjustment));
}

/** Rolls initiative for those who haven't yet; the GM's join the encounter first, which starts one if there is none. */
export async function crowdInitiative(tokens) {
  const rolling = waiting(tokens);
  const outside = rolling.filter((token) => !token.document.combatant).map((token) => token.document);
  if (outside.length) await outside[0].constructor.createCombatants(outside);
  const ids = rolling.map((token) => token.document.combatant?.id).filter(Boolean);
  if (ids.length) await rolling[0].document.combatant.parent.rollInitiative(ids, { skipDialog: true });
}
