// Keeps count of a fight on the GM's own computer, for the card after it (ui/fight-summary.js): who dealt, took and healed
// how much. Damage counts for whoever's roll it was applied from; hit points typed in by hand are only taken.
import { MODULE_ID } from "../constants.js";
import { newTally, noteCheck, noteHp, tallyUp } from "../domain/fight-tally.js";
import { setting } from "../settings.js";
import { nameHidden } from "./creature.js";
import { encounterRating } from "./gm.js";
import { flatOf } from "./flat-check.js";
import { REROLLED, after } from "./incoming.js";
import { contextOf } from "./roll-facts.js";
import { rollBehind } from "./since.js";

const STORE = `${MODULE_ID}.fights`;
const REPORT = `${MODULE_ID}.fightReport`;
const ATTACKS = new Set(["attack-roll", "spell-attack-roll"]);
const CHECKS = new Set([...ATTACKS, "saving-throw", "skill-check", "perception-check"]);

/** By encounter. In the browser's storage: a reload, or closing it between two sessions, loses nothing. */
let tallies = null;
/** The last fight's, as the GM's card has it, until that is closed. */
let report = null;

const load = (key) => {
  try {
    return JSON.parse(localStorage.getItem(`${key}.${game.world.id}`) ?? "null");
  } catch {
    return null;
  }
};
const store = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(`${key}.${game.world.id}`);
    else localStorage.setItem(`${key}.${game.world.id}`, JSON.stringify(value));
  } catch {
    // storage unavailable: it lasts until reload
  }
};
const keep = () => store(STORE, tallies);

const counts = () => Boolean(tallies && game.user.isGM && setting("incomingEnabled") && setting("fightSummary") !== "off");
const isIn = (combat, actor) => [...combat.combatants].some((combatant) => combatant.actor === actor);
const isParty = (actor) => actor?.alliance === "party";
/** The encounter a creature fights in: { combat, tally }, or null. */
function fightOf(actor) {
  if (!counts() || !actor) return null;
  const found = [game.combat, ...game.combats].find((combat) => combat && tallies[combat.id] && isIn(combat, actor));
  return found ? { combat: found, tally: tallies[found.id] } : null;
}

const hpOf = (actor) => actor.system?.attributes?.hp?.value;

/** Starts counting once an encounter is under way, and minds whoever joins it. */
function follow() {
  if (!counts()) return;
  let changed = false;
  for (const combat of game.combats) {
    if (!combat.started) continue;
    if (!tallies[combat.id]) {
      tallies[combat.id] = newTally();
      changed = true;
    }
    const { hp } = tallies[combat.id];
    for (const { actor } of combat.combatants) {
      if (!isParty(actor) || !Number.isFinite(hpOf(actor)) || actor.uuid in hp) continue;
      hp[actor.uuid] = hpOf(actor);
      changed = true;
    }
  }
  if (changed) keep();
}

/** Whom damage counts for: a companion outside the initiative order fights for its master. */
const creditOf = (combat, actor) => (isIn(combat, actor) || !actor.master ? actor : actor.master);

function noteDamage(message) {
  const { appliedDamage } = message.flags[game.system.id];
  const victim = message.actor;
  const fight = fightOf(victim);
  const roll = fight && appliedDamage?.updates ? rollBehind(message) : null;
  if (!roll?.actor) return;
  const amount = appliedDamage.updates.reduce((sum, { value }) => sum + value, 0);
  if (!amount) return;
  const { token } = message;
  fight.tally.hits.push({
    id: message.id, by: creditOf(fight.combat, roll.actor).uuid, amount, foe: victim.alliance !== roll.actor.alliance,
    what: roll.item?.name ?? "", target: token?.name ?? victim.name, known: Boolean(victim.hasPlayerOwner || !nameHidden(token)),
  });
  keep();
}

function noteMessage(message) {
  const context = contextOf(message);
  if (!counts() || !context) return;
  if (context.type === "damage-taken") return noteDamage(message);
  const fight = CHECKS.has(context.type) && isParty(message.actor) ? fightOf(message.actor) : null;
  if (!fight) return;
  noteCheck(fight.tally, { id: message.id, who: message.actor.uuid, kind: context.type, outcome: context.outcome ?? null, attack: ATTACKS.has(context.type), hero: after(context.options, REROLLED) === "hero-points" });
  keep();
}

const isDown = (combatant) => Boolean(combatant.isDefeated || combatant.actor?.isDead);

/** Adds up an encounter that has just ended. */
function finish(combat) {
  const tally = counts() ? tallies[combat.id] : null;
  if (!tally) return;
  delete tallies[combat.id];
  keep();
  const all = [...combat.combatants].filter(({ actor }) => actor);
  const party = new Map(all.filter(({ actor }) => isParty(actor)).map(({ actor, token }) => [actor.uuid, { who: actor.uuid, name: token?.name ?? actor.name, img: actor.img }]));
  const done = tallyUp(tally, [...party.values()], {
    undone: (id) => Boolean(game.messages.get(id)?.flags?.[game.system.id]?.appliedDamage?.isReverted),
    missed: (id) => flatOf(game.messages.get(id))?.state === "failed",
  });
  if (!done) return;
  const foes = all.filter(({ actor }) => actor.alliance === "opposition");
  const down = foes.filter(isDown).length;
  const rating = encounterRating(combat);
  report = { id: combat.id, at: Date.now(), rounds: combat.round, down, won: foes.length > 0 && down === foes.length, rating: rating?.rating ?? null, xp: rating?.xp ?? null, ...done };
  store(REPORT, report);
  Hooks.callAll(`${MODULE_ID}.cards`);
}

/** The GM's report of the last fight, or null. */
export const lastReport = () => (counts() ? report : null);

/** The GM is done with it. */
export function closeReport() {
  report = null;
  store(REPORT, null);
  Hooks.callAll(`${MODULE_ID}.cards`);
}

/** What players are shown: not how hard it was, nor names they don't know. */
export const openReport = ({ rating, xp, best, ...rest }) => ({ ...rest, best: best && { ...best, target: best.known ? best.target : "" } });

/** The report the GM shows everyone, or null. */
export const sharedReport = () => (setting("fightReport")?.id ? setting("fightReport") : null);
export const shareReport = (one) => game.settings.set(MODULE_ID, "fightReport", one ? openReport(one) : {});

export function registerFightTally() {
  Hooks.once("ready", () => {
    if (!game.user.isGM) return;
    const kept = load(STORE) ?? {};
    tallies = Object.fromEntries(Object.entries(kept).filter(([id]) => game.combats.has(id)));
    report = load(REPORT);
    follow();
  });
  for (const hook of ["updateCombat", "createCombatant"]) Hooks.on(hook, follow);
  Hooks.on("createChatMessage", noteMessage);
  Hooks.on("updateActor", (actor, change, options) => {
    if (change.system?.attributes?.hp?.value === undefined || !isParty(actor)) return;
    const fight = fightOf(actor);
    // It can be in an older encounter too, which nothing happens in: that one only has to know where it stands.
    for (const [id, tally] of Object.entries(fight ? tallies : {})) if (id !== fight.combat.id && actor.uuid in tally.hp) tally.hp[actor.uuid] = hpOf(actor);
    if (fight && noteHp(fight.tally, actor.uuid, hpOf(actor), { round: fight.combat.round, undone: Boolean(options?.damageUndo) })) keep();
  });
  Hooks.on("deleteCombat", finish);
}
