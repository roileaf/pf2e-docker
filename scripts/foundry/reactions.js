// The reactions a trigger just gave someone, for the cards above the dock (ui/reactions.js). PF2e Combater knows dozens
// of them and asks in the chat: with it, these are its prompts, used and skipped through it. Without it, only Reactive
// Strike is watched for, on every computer by itself; what became of one is kept on its combatant, so all agree.
import { I18N, MODULE_ID } from "../constants.js";
import { leavesReach, maybeStep, provokes, reachBetween } from "../domain/provoke.js";
import { setting } from "../settings.js";
import { combaterPrompts, combaterRuns, skipCombaterPrompt, useCombaterPrompt } from "./combater.js";
import { nameHidden } from "./creature.js";
import { isTracking, readRecord } from "./economy-store.js";
import { withFlatCheck } from "./flat-check.js";
import { strikeReady } from "./npc-weapons.js";
import { contextOf, tokenAt } from "./roll-facts.js";
import { pay } from "./use.js";

const FLAG = "reaction";
const REACTIVE = new Set(["reactive-strike", "attack-of-opportunity"]);
// What keeps a creature from reacting.
const CANNOT = ["confused", "dying", "paralyzed", "petrified", "stunned", "unconscious"];
// Moves nobody walks: a shove, a teleport.
const NOT_WALKED = new Set(["displace", "blink"]);
const say = (key, data) => game.i18n.format(`${I18N}.Reaction.${key}`, data ?? {});

/** The turn under way: what was provoked in it can be answered in it. */
const turnOf = (combat) => `${combat.id}:${combat.round}:${combat.combatant?.id}`;
/** By the reactor's combatant: { id, turn, at, source, item, kind, step }. A creature has one waiting at most: the latest. */
const waiting = new Map();

/** Whether Docker watches by itself: PF2e Combater does it better, and PF2e Reaction has reminders of its own. */
const watches = () => Boolean(setting("incomingEnabled") && setting("reactionCards") && game.combat?.started && !combaterRuns() && !game.modules.get("pf2e-reaction")?.active);

const slugOf = (item) => item.slug ?? game.pf2e.system?.sluggify?.(item.name) ?? "";
const reactiveOf = (actor) => [...(actor.itemTypes?.action ?? []), ...(actor.itemTypes?.feat ?? [])].find((item) => REACTIVE.has(slugOf(item))) ?? null;
const spentOf = (actor) => isTracking(actor) && Boolean(readRecord(actor).reactionUsed);
const reachOf = (actor, weapon) => actor.getReach?.({ action: "attack", ...(weapon ? { weapon } : {}) }) ?? 5;
const gridOf = (token) => ({ size: token.parent?.grid?.size || 100, distance: token.parent?.grid?.distance || 5 });
const placeOf = ({ x, y, width, height, elevation }) => ({ x, y, width, height, elevation });

/** The melee Strikes at hand, best first: [{ id, label, bonus }]. */
function strikesFor(actor, gets) {
  return (actor.system?.actions ?? []).flatMap((strike, at) => (strike?.type === "strike" && strike.item?.isMelee && strikeReady(strike) && strike.visible !== false && strike.canAttack !== false && strike.variants?.length && gets(reachOf(actor, strike.item))
    ? [{ id: String(at), label: strike.label, bonus: strike.totalModifier ?? null }] : [])).sort((a, b) => (b.bonus ?? 0) - (a.bonus ?? 0));
}

/** Notes what `source` did for everyone who can answer it. `gets(reactor, feet)`: whether that reach gets to it. */
function provoked({ combat, source, item, kind, step = false, id, gets }) {
  const { actor: mover } = source;
  let any = false;
  for (const combatant of combat.combatants) {
    const { actor, token } = combatant;
    if (!actor || !token || token === source || token.parent !== source.parent || combatant.isDefeated || actor.isDead) continue;
    if (!mover?.alliance || !actor.alliance || actor.alliance === mover.alliance) continue;
    if (!reactiveOf(actor) || spentOf(actor) || CANNOT.some((slug) => actor.hasCondition?.(slug))) continue;
    // Its player mustn't learn from the card what they can't see.
    if (!game.user.isGM && (source.hidden || source.object?.visible === false)) continue;
    if (["undetected", "unnoticed"].some((slug) => mover.hasCondition?.(slug))) continue;
    const strikes = strikesFor(actor, (feet) => gets(token, feet));
    if (!strikes.length) continue;
    const before = waiting.get(combatant.id);
    // The legs of one drag; a spell and the attack that is part of it.
    if (before && before.turn === turnOf(combat) && (before.id === `${id}:${combatant.id}` || (item && kind === "ranged" && before.item === item))) continue;
    waiting.set(combatant.id, { id: `${id}:${combatant.id}`, turn: turnOf(combat), at: Date.now(), source: source.uuid, item, kind, step, strikes });
    any = true;
  }
  return any;
}

/** A token moved. Only on its own turn: at other times it is nearly always moved by someone else. */
export function noteMove(token, movement, operation) {
  if (!watches() || !movement || operation?.isUndo || movement.method === "undo") return false;
  const { combat } = game;
  if (combat.combatant?.tokenId !== token.id || combat.combatant.token?.parent !== token.parent) return false;
  const passed = movement.passed?.waypoints ?? [];
  if (passed.some(({ action }) => NOT_WALKED.has(action))) return false;
  const path = [movement.origin, ...passed, movement.destination].filter((at) => Number.isFinite(at?.x) && Number.isFinite(at?.y)).map(({ x, y }) => ({ x, y })).filter((at, i, all) => !i || at.x !== all[i - 1].x || at.y !== all[i - 1].y);
  if (path.length < 2) return false;
  const grid = gridOf(token);
  const mover = placeOf(token);
  return provoked({ combat, source: token, item: null, kind: "move", step: maybeStep(path, grid.size), id: `move-${movement.chain?.[0] ?? movement.id}`, gets: (reactor, feet) => leavesReach(mover, path, placeOf(reactor), feet, grid) });
}

/** A ranged attack, a spell or another manipulate action, from the chat. */
export function noteProvoking(message) {
  if (!watches() || (message.isContentVisible === false && !game.user.isGM)) return false;
  const source = message.token ?? tokenAt(contextOf(message)?.origin?.token);
  if (!source?.actor) return false;
  const flags = message.flags?.[game.system.id] ?? {};
  let item = null;
  try {
    ({ item } = message);
  } catch {
    // It has been deleted since.
  }
  const kind = provokes({
    type: flags.context?.type ?? null, options: flags.context?.options, reroll: Boolean(flags.context?.isReroll), item: item?.type ?? null,
    traits: [...(item?.system?.traits?.value ?? []), ...(flags.context?.traits ?? []).map((trait) => trait?.name ?? trait)],
  });
  if (!kind) return false;
  const grid = gridOf(source);
  return provoked({ combat: game.combat, source, item: item?.uuid ?? null, kind, id: `chat-${message.id}`, gets: (reactor, feet) => reachBetween(placeOf(source), placeOf(reactor), grid) <= feet });
}

const answerOf = (combatant) => combatant.flags?.[MODULE_ID]?.[FLAG] ?? null;
const readName = (token) => (game.user.isGM || !nameHidden(token) ? token.name : say("Someone"));

/** Docker's own, as combaterPrompts() has them. */
function ownPrompts() {
  const { combat } = game;
  if (!watches()) return [];
  return [...waiting].flatMap(([combatantId, one]) => {
    const combatant = combat.combatants.get(combatantId);
    const source = tokenAt(one.source);
    if (!combatant?.actor || !combatant.token || !source || one.turn !== turnOf(combat)) return [];
    const { actor } = combatant;
    const answer = answerOf(combatant);
    const state = answer?.id === one.id ? answer.state : spentOf(actor) || CANNOT.some((slug) => actor.hasCondition?.(slug)) ? "expired" : "pending";
    const item = reactiveOf(actor);
    if (!item) return [];
    return [{
      id: one.id, combatantId, state, at: one.at, usedName: item.name, asked: null, own: true,
      sentence: say(`Does.${one.kind}`, { name: readName(source) }),
      options: [{ reactionId: item.id, name: item.name, certain: true, note: one.step ? say("MaybeStep") : "", trigger: "", target: readName(source), targetTokenId: source.id, strikes: one.strikes }],
    }];
  });
}

/** Every prompt of the turn under way: [{ id, combatant, actor, token, name, state, sentence, options, at, asked, own }]. */
export function reactionPrompts() {
  const { combat } = game;
  if (!combat?.started || !setting("reactionCards")) return [];
  return (combaterRuns() ? combaterPrompts() : ownPrompts()).flatMap((prompt) => {
    const combatant = combat.combatants.get(prompt.combatantId);
    return combatant?.actor && combatant.token ? [{ ...prompt, combatant, actor: combatant.actor, token: combatant.token }] : [];
  });
}

/** The prompt that waits for this creature's reaction `id`, shown on a card or not: { prompt, option }, or null. */
export function waitingFor(actor, id) {
  const { combat } = game;
  if (!combat?.started) return null;
  for (const prompt of (combaterRuns() ? combaterPrompts() : ownPrompts()).toReversed()) {
    const combatant = combat.combatants.get(prompt.combatantId);
    const option = prompt.state === "pending" && combatant?.actor?.uuid === actor?.uuid ? prompt.options.find(({ reactionId }) => reactionId === id) : null;
    if (option) return { prompt: { ...prompt, combatant, actor: combatant.actor, token: combatant.token }, option };
  }
  return null;
}

/** Uses it. A Strike takes no multiple attack penalty, and doesn't add to it. Null when nothing came of it. */
export async function useReaction(prompt, { reactionId, strikeId = null }, event = null) {
  if (!prompt.own) return withFlatCheck(prompt.actor, () => useCombaterPrompt(prompt, { reactionId, strikeId, event }));
  const { actor, combatant } = prompt;
  const [option] = prompt.options;
  const strike = actor.system.actions[Number(strikeId ?? option.strikes[0].id)];
  const target = canvas.tokens?.get(option.targetTokenId) ?? null;
  const rolled = strike && (await pay(actor, { type: "reaction" }, { label: option.name }, () => withFlatCheck(actor, () => strike.variants[0].roll({ event, ...(target ? { target } : {}) }))));
  if (!rolled) return null;
  await combatant.setFlag(MODULE_ID, FLAG, { id: prompt.id, state: "used" });
  return true;
}

/** Lets it pass. Nothing is spent. */
export const skipReaction = (prompt) => (prompt.own ? prompt.combatant.setFlag(MODULE_ID, FLAG, { id: prompt.id, state: "skipped" }) : skipCombaterPrompt(prompt));
