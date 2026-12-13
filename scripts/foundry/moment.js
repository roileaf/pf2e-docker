// What is going on around the dock's creature: the moment it is in, the creatures its tabs switch between, and
// what this user may know about its target.
import { DOCK_TYPES } from "../constants.js";
import { healthTone } from "../domain/health.js";
import { bondOf } from "./bond.js";

const MAX_HEADS = 8;

const same = (a, b) => Boolean(a && b) && (a === b || a.uuid === b.uuid);

/** This creature's place in the encounter, started or not. Two tokens of one monster have a place each. */
export function encounterEntry(actor, combat = globalThis.game?.combat) {
  if (!actor || !combat?.combatants) return null;
  return [...combat.combatants].find((c) => (actor.isToken ? c.tokenId === actor.token?.id : c.actorId === actor.id || same(c.actor, actor))) ?? null;
}

/** The place whose turn this creature acts in: its own, else its summoner's or master's. */
export function turnEntry(actor, combat = globalThis.game?.combat) {
  if (!combat) return null;
  return encounterEntry(actor, combat) ?? encounterEntry(bondOf(actor, combat)?.owner, combat);
}

/** "explore", "init" (hasn't rolled initiative), "turn", "wait" (someone else's turn) or "dying". */
export function momentOf(actor, combat = globalThis.game?.combat) {
  if (Number(actor?.system?.attributes?.dying?.value) > 0) return "dying";
  const entry = turnEntry(actor, combat);
  if (!entry) return "explore";
  // Someone else rolls for a creature that acts in their turn.
  if (entry.initiative === null || entry.initiative === undefined) return encounterEntry(actor, combat) ? "init" : "wait";
  return combat.started && combat.combatant?.id === entry.id ? "turn" : "wait";
}

/**
 * Whether this creature's turn comes right after the one under way. The defeated are passed over; so is a hidden
 * creature for a player, who mustn't learn of it here either.
 */
export function upNext(actor, combat = globalThis.game?.combat, user = globalThis.game?.user) {
  const own = combat?.started ? turnEntry(actor, combat) : null;
  if (!own) return false;
  const turns = [...combat.turns];
  const at = turns.findIndex((c) => c.id === combat.combatant?.id);
  const after = turns.map((_c, i) => turns[(at + 1 + i) % turns.length]).filter((c) => c.id !== combat.combatant?.id);
  const next = after.find((c) => !(c.isDefeated ?? c.defeated) && (user?.isGM || c.id === own.id || (!c.hidden && c.visible !== false)));
  return next?.id === own.id;
}

/**
 * The creatures one click away: a player's own on the scene. Empty when there is nothing to switch to, and for the
 * GM, who picks creatures on the map or in the initiative tracker. Many worlds let every player own the whole party,
 * so another player's character (and its familiar) is theirs, not one of yours, unless it is the one on the dock.
 */
export function headsFor(actor, { user = game.user, users = globalThis.game?.users ?? [], combat = game.combat, tokens = canvas?.tokens?.placeables ?? [] } = {}) {
  if (user.isGM) return [];
  const acting = combat?.started ? combat.combatant : null;
  const theirs = [...users].filter((u) => !u.isGM && u.id !== user.id).flatMap((u) => [u.character, u.character?.familiar]).filter(Boolean);
  const mine = (a) => same(a, actor) || !theirs.some((other) => same(other, a));
  const own = tokens.filter((t) => t.actor?.isOwner && DOCK_TYPES.includes(t.actor.type) && mine(t.actor)).map((t) => ({ actor: t.actor, name: t.name }));
  for (const mine of [user.character, user.character?.familiar]) if (mine?.isOwner && !own.some((h) => same(h.actor, mine))) own.push({ actor: mine, name: mine.name });
  const list = own.filter((h, i) => own.findIndex((x) => same(x.actor, h.actor)) === i)
    .sort((a, b) => Number(same(b.actor, user.character)) - Number(same(a.actor, user.character)) || a.name.localeCompare(b.name))
    .map((h) => ({ ...h, now: Boolean(acting) && same(acting.actor, h.actor) }));
  if (list.length < 2) return [];
  return list.slice(0, MAX_HEADS).map(({ actor: a, name, now }) => {
    const hp = a.system?.attributes?.hp ?? {};
    const health = { value: Number(hp.value) || 0, max: Number(hp.max) || 0 };
    return { uuid: a.uuid, name, img: a.img, hp: health.value, ratio: health.max ? health.value / health.max : 0, tone: healthTone(health), on: same(a, actor), now };
  });
}

/**
 * What helps against the target: off-guard is open to all; AC, DCs and the lowest save only when `known`
 * (the GM, or a world that shares them).
 */
export function targetFacts(from, target, { known = false } = {}) {
  const actor = target?.actor;
  if (!actor) return null;
  const marked = Boolean(actor.hasCondition?.("off-guard"));
  let flanked = false;
  try {
    flanked = Boolean(from?.isFlanking?.(target));
  } catch {
    // an unusual token; the system decides when rolling
  }
  const offGuard = marked || flanked;
  if (!known) return { offGuard };
  const ac = Number(actor.system?.attributes?.ac?.value);
  const saves = ["fortitude", "reflex", "will"].filter((slug) => Number.isFinite(actor.saves?.[slug]?.mod));
  const dcs = Object.fromEntries([...saves.map((slug) => [slug, actor.saves[slug].dc?.value]), ["perception", actor.perception?.dc?.value], ...["stealth", "athletics", "deception"].map((slug) => [slug, actor.skills?.[slug]?.dc?.value])]
    .filter(([, dc]) => Number.isFinite(dc)));
  return {
    offGuard,
    // The condition is part of the AC already; flanking is only worked out when rolling, and only in melee.
    ...(Number.isFinite(ac) ? { ac: ac - (flanked && !marked ? 2 : 0), rangedAc: ac } : {}),
    dcs,
    lowSave: saves.length ? saves.reduce((low, slug) => (actor.saves[slug].mod < actor.saves[low].mod ? slug : low)) : null,
  };
}
