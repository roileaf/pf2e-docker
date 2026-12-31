// A held creature's turn: who holds it, the Escape check, and what that does. The system rolls Escape against a DC it
// is given and only says what to do: the condition is taken away here. What the turn came to is kept on the actor, so
// the player and the GM see the same.
import { MODULE_ID } from "../constants.js";
import { freed, HOLDS, holdOf, waysOut } from "../domain/escape.js";
import { mapIndex } from "../domain/economy.js";
import { nameHidden } from "./creature.js";
import { budgetFor, isTracking, readRecord } from "./economy-store.js";
import { useBasicAction } from "./use.js";

const FLAG = "escape";
const HOLDER = "heldBy";
const LOOK_BACK = 150;
const NEAR = 15;
const HELPLESS = ["paralyzed", "petrified", "unconscious"];
/** The actors whose Escape is rolled from here right now: its message is not news. */
const rolling = new Set();

const contextOf = (message) => message?.flags?.[game.system.id]?.context;
const uses = (message, slug) => Boolean(contextOf(message)?.options?.includes(`action:${slug}`));
const lastEscape = (actor) => game.messages.contents.findLast((message) => uses(message, "escape") && message.actor === actor) ?? null;
const heroPoints = (actor) => actor.system?.resources?.heroPoints?.value ?? 0;
const athletics = (actor) => actor?.skills?.athletics?.dc?.value ?? null;

/** The condition that holds a creature, or null: { slug, condition }. */
export function holdOn(actor) {
  if (!actor || actor.isDead || HELPLESS.some((slug) => actor.hasCondition?.(slug))) return null;
  const found = holdOf(HOLDS.map((slug) => actor.getCondition?.(slug)).filter(Boolean).map((condition) => ({
    slug: condition.slug,
    by: condition.appliedBy?.type === "condition" ? condition.appliedBy.slug : null,
    condition,
  })));
  return found && { slug: found.slug, condition: found.condition };
}

const known = (actor, dc, token = actor?.token ?? actor?.getActiveTokens?.(true, true)[0]) => ({ actor, dc, name: token?.name ?? actor?.name ?? "", hidden: nameHidden(token) });

/** The effect that brought the condition says whose it is: a spell's DC, or the creature's Athletics. */
function fromEffect(condition) {
  const effect = condition.appliedBy;
  const { origin } = effect?.system?.context ?? {};
  const actor = origin?.actor ? fromUuidSync(origin.actor, { strict: false }) : null;
  if (!actor) return null;
  const item = origin.item ? fromUuidSync(origin.item, { strict: false }) : null;
  const dc = item?.spellcasting?.statistic?.dc?.value ?? athletics(actor);
  return Number.isFinite(dc) ? known(actor, dc) : null;
}

/** The last Grapple that got this creature, from the chat. */
function fromChat(actor) {
  const message = game.messages.contents.slice(-LOOK_BACK).findLast((entry) => uses(entry, "grapple") && freed(contextOf(entry).outcome) && entry.target?.actor === actor);
  const by = message?.actor;
  return by && !by.isDead && Number.isFinite(athletics(by)) ? known(by, athletics(by), message.token) : null;
}

/** Who holds a creature: { name, dc, hidden }, or null when nothing says so. The GM's word counts first. */
export function holderOf(actor, { condition }) {
  const told = actor.flags?.[MODULE_ID]?.[HOLDER];
  if (told?.condition === condition.id) return told;
  return fromEffect(condition) ?? fromChat(actor);
}

/** The GM says who holds it, or only the DC. Lasts as long as the condition. */
export const tellHolder = (actor, { condition }, { name = "", dc, hidden = false }) => actor.setFlag(MODULE_ID, HOLDER, { condition: condition.id, name, dc, hidden });

/** The enemies near enough to be the one, nearest first: [{ name, dc, hidden }]. */
export function candidates(actor) {
  const token = actor.getActiveTokens(true)[0];
  if (!token) return [];
  return canvas.tokens.placeables.filter((other) => other !== token && other.actor && !other.actor.isDead && !other.actor.isAllyOf?.(actor) && Number.isFinite(athletics(other.actor)))
    .map((other) => ({ far: token.distanceTo(other), name: other.name, dc: athletics(other.actor), hidden: nameHidden(other.document) }))
    .filter(({ far }) => far <= NEAR).sort((a, b) => a.far - b.far).slice(0, 3);
}

const BLANK = { total: null, outcome: null, statistic: null, message: null, rerolled: false, blocked: false, from: "", slug: "", gone: [] };
const recordOf = (actor, turn) => {
  const record = actor?.flags?.[MODULE_ID]?.[FLAG];
  return record?.turn === turn ? record : null;
};
const turnNow = () => (game.combat?.started && game.combat.combatant ? `${game.combat.combatant.id}-${game.combat.round}` : null);
const keep = (actor, record) => actor.setFlag(MODULE_ID, FLAG, { ...BLANK, turn: turnNow(), at: Date.now(), ...record });

/** Whoever acts and is held, or just got free: { actor, token, turn, record, hold, holder, left, ways }, or null. */
export function heldNow() {
  const { actor, token } = game.combat?.started ? game.combat.combatant ?? {} : {};
  if (!actor || !token) return null;
  const turn = turnNow();
  const record = recordOf(actor, turn);
  const hold = holdOn(actor);
  if (!hold && !record?.gone.length) return null;
  const free = Boolean(record?.gone.length) && !hold;
  const holder = free ? null : holderOf(actor, hold);
  const tracked = isTracking(actor);
  const spent = tracked ? readRecord(actor) : null;
  return {
    actor, token, turn, record, hold, holder, free,
    map: spent ? mapIndex(spent) : 0,
    left: spent ? spent.spent < budgetFor(actor) : true,
    ways: free ? [] : waysOut(game.pf2e.actions.get("escape")?.preview?.({ actor }) ?? [], { map: spent ? mapIndex(spent) : 0, dc: holder?.dc ?? null }),
  };
}

/** Whether this user may roll it again with a Hero Point. */
export function mayReroll(actor, record) {
  const message = record?.message && game.messages.get(record.message);
  return Boolean(message && !record.rerolled && !freed(record.outcome) && heroPoints(actor) > 0 && (message.isAuthor || game.user.isGM));
}

/** Lets a creature go: takes away what holds it, or the effect that brought it. Returns what to bring back. */
export async function release(actor) {
  const gone = [];
  for (let hold = holdOn(actor); hold && gone.length < HOLDS.length; hold = holdOn(actor)) {
    const { condition, slug } = hold;
    const effect = condition.appliedBy;
    if (effect) {
      const { _id, ...source } = effect.toObject();
      delete source.flags?.[game.system.id]?.itemGrants;
      gone.push({ source });
      await effect.delete();
    } else {
      gone.push({ slug });
      await actor.decreaseCondition(slug, { forceRemove: true });
    }
    if (holdOn(actor)?.condition.id === condition.id) break;
  }
  return gone;
}

/** Brings back what release() took away. */
export async function holdAgain(actor, gone) {
  for (const { slug, source } of [...gone].reverse()) {
    if (slug) await actor.increaseCondition(slug);
    else await actor.createEmbeddedDocuments("Item", [source]);
  }
}

/** Does what a roll says, and notes it for the cards. */
async function settle(actor, { outcome, ...result }) {
  const hold = holdOn(actor);
  if (!hold) return;
  const from = holderOf(actor, hold);
  const base = { ...result, outcome, slug: hold.slug, from: from?.name ?? "", hidden: Boolean(from?.hidden) };
  await keep(actor, { ...base, blocked: outcome === "criticalFailure", gone: freed(outcome) ? await release(actor) : [] });
}

async function rollThen(actor, roll) {
  if (rolling.has(actor.uuid)) return undefined;
  rolling.add(actor.uuid);
  try {
    const result = await roll();
    if (result?.outcome) await settle(actor, result);
    return result;
  } finally {
    rolling.delete(actor.uuid);
  }
}

/** Rolls Escape against whoever holds the creature. Null when the roll window was closed. */
export function escapeWith(actor, statistic, event = null, map = undefined) {
  const hold = holdOn(actor);
  const dc = hold && holderOf(actor, hold)?.dc;
  if (!Number.isFinite(dc)) return useBasicAction(actor, "escape", event, statistic, map);
  return rollThen(actor, async () => {
    const results = await useBasicAction(actor, "escape", event, statistic, map, undefined, { difficultyClass: { value: dc } });
    const { outcome, roll } = results?.[0] ?? {};
    return outcome ? { outcome, total: roll?.total ?? null, statistic, message: lastEscape(actor)?.id ?? null } : results ?? null;
  });
}

/** Rolls it again with a Hero Point; the new result counts. */
export function rerollEscape(actor) {
  const record = recordOf(actor, turnNow());
  const old = game.messages.get(record?.message);
  if (!old) return undefined;
  return rollThen(actor, async () => {
    await game.pf2e.Check.rerollFromMessage(old, { resource: "hero-points" });
    const message = lastEscape(actor);
    if (!message || message === old || !contextOf(message).isReroll) return null;
    return { outcome: contextOf(message).outcome, total: message.rolls[0]?.total ?? null, statistic: record.statistic, message: message.id, rerolled: true };
  });
}

/** Held again, as before. */
export async function undoEscape(actor) {
  const record = recordOf(actor, turnNow());
  if (!record?.gone.length) return;
  await holdAgain(actor, record.gone);
  await actor.unsetFlag(MODULE_ID, FLAG);
}

/** An Escape rolled elsewhere against a DC, on the sheet or from the chat's own reroll: does what it says too. */
export async function noteEscapeRoll(message, userId) {
  const { actor } = message;
  if (userId !== game.user.id || !uses(message, "escape") || !actor?.isOwner || rolling.has(actor.uuid)) return;
  const { outcome, isReroll } = contextOf(message);
  if (!outcome || !turnNow() || game.combat.combatant.actor !== actor || !holdOn(actor)) return;
  await settle(actor, { outcome, total: message.rolls[0]?.total ?? null, statistic: recordOf(actor, turnNow())?.statistic ?? null, message: message.id, rerolled: Boolean(isReroll) });
}
